// Webhook Evolution API → grava em public.whatsapp_messages.
// Front escuta via Realtime (postgres_changes).
// Auto-reply: quando ai_enabled=true em whatsapp_chat_ai_state, chama OpenAI e
// devolve resposta via Evolution sendText. Echo retorna pelo próprio webhook.
//
// Deploy:
//   supabase functions deploy evolution-webhook --no-verify-jwt
//   supabase secrets set EVOLUTION_WEBHOOK_TOKEN=<token>
//   supabase secrets set EVOLUTION_API_URL=https://<evolution-host>
//   supabase secrets set EVOLUTION_API_KEY=<apikey>
//   supabase secrets set OPENAI_API_KEY=<key>

import { createClient } from 'jsr:@supabase/supabase-js@2'

interface EvolutionWebhookEnvelope {
  event?: string
  instance?: string
  data?: Record<string, unknown>
}

interface MessageKey {
  id?: string
  remoteJid?: string
  fromMe?: boolean | string | number
}

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? ''
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
const WEBHOOK_TOKEN = Deno.env.get('EVOLUTION_WEBHOOK_TOKEN') ?? ''
const EVOLUTION_API_URL = (Deno.env.get('EVOLUTION_API_URL') ?? '').replace(/\/$/, '')
const EVOLUTION_API_KEY = Deno.env.get('EVOLUTION_API_KEY') ?? ''
const OPENAI_API_KEY = Deno.env.get('OPENAI_API_KEY') ?? ''

const sb = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
})

function asRecord(v: unknown): Record<string, unknown> | null {
  return v !== null && typeof v === 'object' && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : null
}

function coerceBool(v: unknown): boolean {
  if (v === true || v === 'true' || v === 1 || v === '1') return true
  return false
}

function coerceTs(v: unknown): number {
  if (typeof v === 'number') return v
  if (typeof v === 'string') return Number.parseInt(v, 10) || Math.floor(Date.now() / 1000)
  return Math.floor(Date.now() / 1000)
}

function extractBody(message: Record<string, unknown> | null | undefined): string {
  if (!message) return ''
  if (typeof message.conversation === 'string') return message.conversation
  const ext = asRecord(message.extendedTextMessage)
  if (typeof ext?.text === 'string') return ext.text
  const img = asRecord(message.imageMessage)
  if (img) return typeof img.caption === 'string' && img.caption ? img.caption : '[Imagem]'
  const vid = asRecord(message.videoMessage)
  if (vid) return typeof vid.caption === 'string' && vid.caption ? vid.caption : '[Vídeo]'
  const doc = asRecord(message.documentMessage)
  if (doc) {
    const t = typeof doc.title === 'string' ? doc.title : (typeof doc.fileName === 'string' ? doc.fileName : '')
    return t || '[Documento]'
  }
  if (message.audioMessage) return '🎤 Áudio'
  if (message.stickerMessage) return '🎭 Sticker'
  return ''
}

async function resolveWorkspace(instanceName: string): Promise<string | null> {
  const { data, error } = await sb
    .from('whatsapp_instances')
    .select('workspace_id')
    .eq('instance_name', instanceName)
    .maybeSingle()
  if (error || !data) return null
  return data.workspace_id as string
}

interface PersistedRow {
  body: string
  fromMe: boolean
  remoteJid: string
}

async function persistMessage(
  workspaceId: string,
  instanceName: string,
  raw: Record<string, unknown>
): Promise<PersistedRow | null> {
  const key = asRecord(raw.key) as MessageKey | null
  const waId = typeof key?.id === 'string' ? key.id : ''
  const remoteJid = typeof key?.remoteJid === 'string' ? key.remoteJid : ''
  if (!waId || !remoteJid) return null

  const fromMe = coerceBool(key?.fromMe)
  const messageObj = asRecord(raw.message)
  const body = extractBody(messageObj)
  const ts = coerceTs(raw.messageTimestamp)
  const messageType = typeof raw.messageType === 'string' ? raw.messageType : null
  const pushName = typeof raw.pushName === 'string' ? raw.pushName : null
  const status = typeof raw.status === 'string' ? raw.status : null

  const row = {
    workspace_id: workspaceId,
    instance_name: instanceName,
    remote_jid: remoteJid,
    wa_message_id: waId,
    from_me: fromMe,
    message_type: messageType,
    body,
    raw_message: messageObj ?? null,
    push_name: pushName,
    status,
    message_timestamp: ts,
  }

  const { error } = await sb
    .from('whatsapp_messages')
    .upsert(row, { onConflict: 'instance_name,wa_message_id,from_me' })
  if (error) {
    console.error('[evolution-webhook] upsert error:', error.message, { remoteJid, waId })
    return null
  }
  return { body, fromMe, remoteJid }
}

// ─── Auto-reply IA ──────────────────────────────────────────────────────────

interface AssistantSettings {
  enabled: boolean
  model: string
  system_prompt: string
  clinic_info: Record<string, unknown> | null
  temperature: number
  voice_style: string | null
  clinic_focus: string | null
  commercial_posture: string | null
}

async function loadAssistantSettings(workspaceId: string): Promise<AssistantSettings | null> {
  const { data, error } = await sb
    .from('ai_assistant_settings')
    .select(
      'enabled, model, system_prompt, clinic_info, temperature, voice_style, clinic_focus, commercial_posture'
    )
    .eq('workspace_id', workspaceId)
    .maybeSingle()
  if (error || !data) return null
  return data as AssistantSettings
}

async function isChatAiEnabled(workspaceId: string, remoteJid: string): Promise<boolean> {
  /* Match exato apenas. JIDs irmãos (BR vs @lid vs PN corrompido) são gravados pelo
   * front-end como linhas separadas no toggle, então a busca exata cobre todos os casos
   * sem risco de falso-positivo entre contatos diferentes. */
  const { data } = await sb
    .from('whatsapp_chat_ai_state')
    .select('ai_enabled')
    .eq('workspace_id', workspaceId)
    .eq('remote_jid', remoteJid)
    .maybeSingle()
  return Boolean(data?.ai_enabled)
}

interface RecentMsgRow {
  body: string | null
  from_me: boolean
  message_timestamp: number
}

async function loadRecentHistory(
  workspaceId: string,
  remoteJid: string,
  limit = 20
): Promise<RecentMsgRow[]> {
  const { data, error } = await sb
    .from('whatsapp_messages')
    .select('body, from_me, message_timestamp')
    .eq('workspace_id', workspaceId)
    .eq('remote_jid', remoteJid)
    .order('message_timestamp', { ascending: false })
    .limit(limit)
  if (error || !data) return []
  return (data as RecentMsgRow[]).reverse()
}

/** Fallback caso a coluna `ai_global_settings.behavior_rules` esteja vazia. */
const FALLBACK_BEHAVIOR_RULES = `Regras de comportamento (obrigatórias):
- Responda de forma curta e direta — no máximo 2 parágrafos pequenos por mensagem.
- Use linguagem simples, sem termos técnicos ou difíceis.
- Seja educado, simpático e objetivo.
- Nunca dê diagnóstico médico, prescrição ou recomendação clínica.`

function buildSystemPrompt(settings: AssistantSettings, behaviorRules: string): string {
  const rules = behaviorRules.trim() || FALLBACK_BEHAVIOR_RULES

  /* Campos estruturados têm prioridade. Cada bloco vira uma seção rotulada
   * — o LLM segue melhor instruções rotuladas que prosa solta. */
  const voice = settings.voice_style?.trim() ?? ''
  const focus = settings.clinic_focus?.trim() ?? ''
  const posture = settings.commercial_posture?.trim() ?? ''
  const hasStructured = voice || focus || posture

  let identity = ''
  if (hasStructured) {
    const parts: string[] = []
    if (voice) parts.push(`Voz e tom:\n${voice}`)
    if (focus) parts.push(`Foco da clínica:\n${focus}`)
    if (posture) parts.push(`Postura comercial:\n${posture}`)
    identity = parts.join('\n\n')
  } else {
    /* Fallback: configs legadas que ainda usam o textarea único. */
    identity = settings.system_prompt?.trim() ?? ''
  }

  const info = settings.clinic_info
  const infoLines: string[] = []
  if (info && typeof info === 'object') {
    for (const [k, v] of Object.entries(info)) {
      if (v === null || v === undefined || v === '') continue
      infoLines.push(`${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`)
    }
  }
  const clinicBlock = infoLines.length > 0 ? `\n\nDados da clínica:\n${infoLines.join('\n')}` : ''
  return `${rules}\n\n${identity}${clinicBlock}`.trim()
}

interface OpenAiToolCall {
  id: string
  type: 'function'
  function: { name: string; arguments: string }
}

interface OpenAiMessage {
  role: 'system' | 'user' | 'assistant' | 'tool'
  content: string | null
  tool_calls?: OpenAiToolCall[]
  tool_call_id?: string
  name?: string
}

interface OpenAiCompletion {
  message: {
    role: 'assistant'
    content: string | null
    tool_calls?: OpenAiToolCall[]
  }
}

async function callOpenAi(
  model: string,
  temperature: number,
  messages: OpenAiMessage[],
  tools?: unknown[]
): Promise<OpenAiCompletion> {
  const body: Record<string, unknown> = { model, temperature, messages }
  if (tools && tools.length > 0) {
    body.tools = tools
    body.tool_choice = 'auto'
  }
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${OPENAI_API_KEY}`,
    },
    body: JSON.stringify(body),
  })
  if (!res.ok) {
    const txt = await res.text().catch(() => '')
    throw new Error(`OpenAI ${res.status}: ${txt.slice(0, 200)}`)
  }
  const json = (await res.json()) as {
    choices?: Array<OpenAiCompletion>
  }
  const choice = json.choices?.[0]
  if (!choice?.message) throw new Error('OpenAI retornou resposta vazia.')
  return choice
}

function evolutionSendDestination(remoteJid: string): string {
  if (remoteJid.endsWith('@g.us')) return remoteJid.slice(0, -'@g.us'.length)
  if (remoteJid.endsWith('@lid') || remoteJid.endsWith('@c.us')) return remoteJid
  return remoteJid.replace(/@s\.whatsapp\.net$/, '')
}

/**
 * Envia presença "composing" pra mostrar "digitando..." no WhatsApp do contato
 * enquanto a IA processa. Não bloqueia o fluxo principal — falhas são silenciadas
 * (presence é cosmético, não pode atrapalhar a resposta).
 */
async function sendEvolutionPresence(
  instanceName: string,
  remoteJid: string,
  presence: 'composing' | 'paused' | 'available',
  delay = 4000
): Promise<void> {
  try {
    const url = `${EVOLUTION_API_URL}/chat/sendPresence/${encodeURIComponent(instanceName)}`
    await fetch(url, {
      method: 'POST',
      headers: { apikey: EVOLUTION_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        number: evolutionSendDestination(remoteJid),
        presence,
        delay,
      }),
    })
  } catch {
    /* silencioso — presença é decorativa */
  }
}

async function sendEvolutionText(
  instanceName: string,
  remoteJid: string,
  text: string
): Promise<string | null> {
  const url = `${EVOLUTION_API_URL}/message/sendText/${encodeURIComponent(instanceName)}`
  const res = await fetch(url, {
    method: 'POST',
    headers: { apikey: EVOLUTION_API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ number: evolutionSendDestination(remoteJid), text }),
  })
  if (!res.ok) {
    const txt = await res.text().catch(() => '')
    throw new Error(`Evolution sendText ${res.status}: ${txt.slice(0, 200)}`)
  }
  const json = (await res.json().catch(() => null)) as
    | { key?: { id?: string } }
    | null
  const id = json?.key?.id
  return typeof id === 'string' && id.length > 0 ? id : null
}

/**
 * A Evolution pode demorar 20+s para emitir o webhook de echo do próprio sendText.
 * Para o front receber a resposta da IA via Realtime imediatamente, gravamos direto.
 * Quando o echo chegar depois, vira UPDATE silencioso (não dispara Realtime INSERT).
 */
async function persistOutboundEcho(
  workspaceId: string,
  instanceName: string,
  remoteJid: string,
  body: string,
  waMessageId: string
): Promise<void> {
  const { error } = await sb.from('whatsapp_messages').upsert(
    {
      workspace_id: workspaceId,
      instance_name: instanceName,
      remote_jid: remoteJid,
      wa_message_id: waMessageId,
      from_me: true,
      message_type: 'conversation',
      body,
      raw_message: { conversation: body },
      push_name: null,
      status: 'PENDING',
      message_timestamp: Math.floor(Date.now() / 1000),
      is_ai_reply: true /* origem: tool autoReplyIfEnabled */,
    },
    { onConflict: 'instance_name,wa_message_id,from_me' }
  )
  if (error) console.error('[evolution-webhook] outbound echo upsert error:', error.message)
}

// ─── Tools de agendamento (function-calling) ────────────────────────────────

const APPOINTMENT_TOOLS = [
  {
    type: 'function',
    function: {
      name: 'consultar_horarios_disponiveis',
      description:
        'Lista horários livres em uma data específica (ou intervalo). Use quando o paciente perguntar horários ou quiser marcar. Considera horário de funcionamento (Seg–Sex 08:00–18:00) e consultas já agendadas.',
      parameters: {
        type: 'object',
        properties: {
          data: {
            type: 'string',
            description: 'Data alvo no formato YYYY-MM-DD (ex.: 2026-05-12). Use a data referente a "amanhã", "sexta", etc.',
          },
          duracao_minutos: {
            type: 'integer',
            description: 'Duração da consulta em minutos. Padrão: 30.',
          },
        },
        required: ['data'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'agendar_consulta',
      description:
        'Cria uma consulta após confirmar com o paciente nome completo, data/hora e tipo. NUNCA agende sem confirmar antes.',
      parameters: {
        type: 'object',
        properties: {
          nome_paciente: { type: 'string', description: 'Nome completo do paciente.' },
          data_hora_iso: {
            type: 'string',
            description: 'ISO 8601 com timezone -03:00 (ex.: 2026-05-12T14:30:00-03:00).',
          },
          duracao_minutos: { type: 'integer', description: 'Padrão: 30.' },
          tipo: {
            type: 'string',
            enum: ['consulta', 'retorno', 'exame', 'avaliacao'],
            description: 'Tipo de consulta.',
          },
          observacoes: { type: 'string', description: 'Notas opcionais (queixa, encaminhamento, etc.).' },
        },
        required: ['nome_paciente', 'data_hora_iso', 'tipo'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'listar_consultas_paciente',
      description: 'Lista as próximas consultas agendadas para o paciente atual (telefone do contato).',
      parameters: { type: 'object', properties: {} },
    },
  },
  {
    type: 'function',
    function: {
      name: 'cancelar_consulta',
      description: 'Cancela uma consulta. Use o ID retornado por listar_consultas_paciente.',
      parameters: {
        type: 'object',
        properties: {
          consulta_id: { type: 'string', description: 'UUID da consulta.' },
        },
        required: ['consulta_id'],
      },
    },
  },
] as const

const DEFAULT_DOCTOR = 'Dr. Rafael'
const WORK_START_HOUR = 8 /* 08:00 */
const WORK_END_HOUR = 18 /* 18:00 */
const DEFAULT_SLOT_MIN = 30

function phoneFromJid(jid: string): string {
  return jid.replace(/@s\.whatsapp\.net$/, '').replace(/@c\.us$/, '').replace(/@lid$/, '').replace(/[^\d]/g, '')
}

/** Itera o dia em slots de 30 min, descarta os que conflitam com appointments existentes. */
function buildDaySlots(
  dateYmd: string,
  durationMin: number,
  busy: { startsAt: number; endsAt: number }[]
): string[] {
  const out: string[] = []
  /* dateYmd no fuso BRT: ancora em -03:00 explicitamente. */
  const [y, m, d] = dateYmd.split('-').map((n) => Number.parseInt(n, 10))
  if (!y || !m || !d) return out
  const dayStart = new Date(`${dateYmd}T${String(WORK_START_HOUR).padStart(2, '0')}:00:00-03:00`).getTime()
  const dayEnd = new Date(`${dateYmd}T${String(WORK_END_HOUR).padStart(2, '0')}:00:00-03:00`).getTime()
  if (Number.isNaN(dayStart) || Number.isNaN(dayEnd)) return out
  /* Domingo (0) está fora do horário de funcionamento padrão. */
  const dow = new Date(dayStart).getUTCDay()
  /* getUTCDay() em -03:00 às 08:00 BRT = 11:00 UTC, mesma data. Domingo na BR = 0. */
  if (dow === 0) return out
  const stepMs = DEFAULT_SLOT_MIN * 60_000
  const durMs = durationMin * 60_000
  for (let t = dayStart; t + durMs <= dayEnd; t += stepMs) {
    const conflict = busy.some((b) => !(t + durMs <= b.startsAt || t >= b.endsAt))
    if (conflict) continue
    /* Não sugere horários no passado. */
    if (t < Date.now()) continue
    out.push(new Date(t).toISOString())
  }
  return out
}

async function toolFindSlots(workspaceId: string, args: { data: string; duracao_minutos?: number }): Promise<string> {
  const dateYmd = (args.data ?? '').slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateYmd)) {
    return JSON.stringify({ erro: 'Data inválida. Use YYYY-MM-DD.' })
  }
  const dur = Math.max(15, Math.min(240, args.duracao_minutos ?? DEFAULT_SLOT_MIN))
  const dayStart = new Date(`${dateYmd}T00:00:00-03:00`).toISOString()
  const dayEnd = new Date(`${dateYmd}T23:59:59-03:00`).toISOString()
  const { data, error } = await sb
    .from('medical_appointments')
    .select('starts_at, duration_minutes, status')
    .eq('workspace_id', workspaceId)
    .neq('status', 'cancelada')
    .gte('starts_at', dayStart)
    .lte('starts_at', dayEnd)
  if (error) return JSON.stringify({ erro: 'Falha ao consultar agenda.' })
  const busy = (data ?? []).map((r) => {
    const s = new Date(r.starts_at as string).getTime()
    return { startsAt: s, endsAt: s + (r.duration_minutes as number) * 60_000 }
  })
  const slots = buildDaySlots(dateYmd, dur, busy)
  if (slots.length === 0) {
    return JSON.stringify({ data: dateYmd, horarios: [], mensagem: 'Sem horários livres nesse dia.' })
  }
  return JSON.stringify({
    data: dateYmd,
    duracao_minutos: dur,
    horarios: slots.slice(0, 12) /* limita ruído */,
  })
}

async function toolBookAppointment(
  workspaceId: string,
  contactPhone: string,
  args: {
    nome_paciente: string
    data_hora_iso: string
    duracao_minutos?: number
    tipo: 'consulta' | 'retorno' | 'exame' | 'avaliacao'
    observacoes?: string
  }
): Promise<string> {
  const startsAt = new Date(args.data_hora_iso)
  if (Number.isNaN(startsAt.getTime())) {
    return JSON.stringify({ erro: 'data_hora_iso inválida.' })
  }
  if (startsAt.getTime() < Date.now() - 60_000) {
    return JSON.stringify({ erro: 'Horário no passado.' })
  }
  const dur = Math.max(15, Math.min(240, args.duracao_minutos ?? DEFAULT_SLOT_MIN))
  /* Verifica conflito antes de inserir. */
  const wStart = new Date(startsAt.getTime() - 4 * 60 * 60_000).toISOString()
  const wEnd = new Date(startsAt.getTime() + 4 * 60 * 60_000).toISOString()
  const { data: existing } = await sb
    .from('medical_appointments')
    .select('starts_at, duration_minutes')
    .eq('workspace_id', workspaceId)
    .neq('status', 'cancelada')
    .gte('starts_at', wStart)
    .lte('starts_at', wEnd)
  const newStart = startsAt.getTime()
  const newEnd = newStart + dur * 60_000
  const conflict = (existing ?? []).some((r) => {
    const s = new Date(r.starts_at as string).getTime()
    const e = s + (r.duration_minutes as number) * 60_000
    return !(newEnd <= s || newStart >= e)
  })
  if (conflict) {
    return JSON.stringify({ erro: 'Horário ocupado. Sugira outro.' })
  }
  const notes = [args.observacoes?.trim(), `Telefone: ${contactPhone}`].filter(Boolean).join('\n')
  const { data: inserted, error } = await sb
    .from('medical_appointments')
    .insert({
      workspace_id: workspaceId,
      patient_name: args.nome_paciente.trim(),
      doctor_name: DEFAULT_DOCTOR,
      appointment_type: args.tipo,
      status: 'agendada',
      payment_status: 'pendente',
      starts_at: startsAt.toISOString(),
      duration_minutes: dur,
      notes: notes || null,
      created_via: 'ai_whatsapp',
    })
    .select('id, starts_at')
    .maybeSingle()
  if (error || !inserted) {
    console.error('[tool] book error:', error?.message)
    return JSON.stringify({ erro: 'Falha ao gravar consulta.' })
  }
  return JSON.stringify({
    sucesso: true,
    consulta_id: inserted.id,
    confirmacao: `Consulta agendada para ${new Date(inserted.starts_at as string).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })}`,
  })
}

async function toolListPatientAppointments(workspaceId: string, contactPhone: string): Promise<string> {
  const nowIso = new Date().toISOString()
  const { data } = await sb
    .from('medical_appointments')
    .select('id, patient_name, starts_at, duration_minutes, appointment_type, status')
    .eq('workspace_id', workspaceId)
    .ilike('notes', `%${contactPhone}%`)
    .neq('status', 'cancelada')
    .gte('starts_at', nowIso)
    .order('starts_at', { ascending: true })
    .limit(10)
  const list = (data ?? []).map((r) => ({
    id: r.id,
    paciente: r.patient_name,
    quando: new Date(r.starts_at as string).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }),
    duracao_minutos: r.duration_minutes,
    tipo: r.appointment_type,
    status: r.status,
  }))
  return JSON.stringify({ consultas: list })
}

async function toolCancelAppointment(
  workspaceId: string,
  contactPhone: string,
  args: { consulta_id: string }
): Promise<string> {
  const { data: row } = await sb
    .from('medical_appointments')
    .select('id, notes, status, workspace_id')
    .eq('id', args.consulta_id)
    .eq('workspace_id', workspaceId)
    .maybeSingle()
  if (!row) return JSON.stringify({ erro: 'Consulta não encontrada.' })
  /* Garante que o paciente atual é dono dessa consulta (telefone nas notes). */
  if (!String(row.notes ?? '').includes(contactPhone)) {
    return JSON.stringify({ erro: 'Você não tem permissão para cancelar essa consulta.' })
  }
  const { error } = await sb
    .from('medical_appointments')
    .update({ status: 'cancelada' })
    .eq('id', args.consulta_id)
  if (error) return JSON.stringify({ erro: 'Falha ao cancelar.' })
  return JSON.stringify({ sucesso: true })
}

async function executeAppointmentTool(
  workspaceId: string,
  contactPhone: string,
  name: string,
  rawArgs: string
): Promise<string> {
  let args: Record<string, unknown> = {}
  try {
    args = rawArgs ? (JSON.parse(rawArgs) as Record<string, unknown>) : {}
  } catch {
    return JSON.stringify({ erro: 'Argumentos inválidos.' })
  }
  switch (name) {
    case 'consultar_horarios_disponiveis':
      return await toolFindSlots(workspaceId, args as { data: string; duracao_minutos?: number })
    case 'agendar_consulta':
      return await toolBookAppointment(
        workspaceId,
        contactPhone,
        args as Parameters<typeof toolBookAppointment>[2]
      )
    case 'listar_consultas_paciente':
      return await toolListPatientAppointments(workspaceId, contactPhone)
    case 'cancelar_consulta':
      return await toolCancelAppointment(workspaceId, contactPhone, args as { consulta_id: string })
    default:
      return JSON.stringify({ erro: 'Ferramenta desconhecida.' })
  }
}

async function dbg(step: string, info: Record<string, unknown>): Promise<void> {
  try {
    await sb.from('webhook_debug_log').insert({ step, info })
  } catch {
    /* silencioso — debug não pode quebrar o fluxo */
  }
}

async function autoReplyIfEnabled(
  workspaceId: string,
  instanceName: string,
  persisted: PersistedRow
): Promise<void> {
  await dbg('auto_reply_start', { workspaceId, remoteJid: persisted.remoteJid, fromMe: persisted.fromMe, body: persisted.body?.slice(0, 60) })
  if (persisted.fromMe) return /* só responde a mensagens recebidas */
  if (!OPENAI_API_KEY || !EVOLUTION_API_URL || !EVOLUTION_API_KEY) {
    await dbg('gate_secrets_missing', {
      hasOpenAi: !!OPENAI_API_KEY,
      hasEvoUrl: !!EVOLUTION_API_URL,
      hasEvoKey: !!EVOLUTION_API_KEY,
    })
    return
  }

  /* Gate global do workspace: super-admin precisa ter ativado a IA paga. */
  const { data: ws } = await sb
    .from('workspaces')
    .select('ai_enabled')
    .eq('id', workspaceId)
    .maybeSingle()
  if (!ws?.ai_enabled) {
    await dbg('gate_workspace_off', { workspaceId, ws })
    return
  }

  /* Gate global da plataforma + modelo/temperatura/regras centralizados. Customer não toca. */
  const { data: globalRow } = await sb
    .from('ai_global_settings')
    .select('enabled, model, temperature, behavior_rules')
    .eq('id', 'global')
    .maybeSingle()
  if (!globalRow?.enabled) {
    await dbg('gate_global_off', { globalRow })
    return
  }
  const globalModel = (globalRow.model as string) || 'gpt-4o'
  const globalTemperature = Number(globalRow.temperature) || 0.5
  const globalBehaviorRules = ((globalRow.behavior_rules as string | null) ?? '').trim()

  const enabled = await isChatAiEnabled(workspaceId, persisted.remoteJid)
  if (!enabled) {
    await dbg('gate_chat_off', { workspaceId, remoteJid: persisted.remoteJid })
    return
  }

  const settings = await loadAssistantSettings(workspaceId)
  if (!settings) {
    await dbg('gate_no_settings', { workspaceId })
    return
  }
  await dbg('gates_passed', { model: globalModel, temperature: globalTemperature })

  void sendEvolutionPresence(instanceName, persisted.remoteJid, 'composing', 6000)

  const contactPhone = phoneFromJid(persisted.remoteJid)
  const nowIso = new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })

  try {
    const history = await loadRecentHistory(workspaceId, persisted.remoteJid, 20)
    const baseSystem = buildSystemPrompt(settings, globalBehaviorRules)
    const schedulingContext = `\n\nContexto de agendamento:\n- Data/hora atual: ${nowIso} (America/Sao_Paulo).\n- Telefone do paciente atual: ${contactPhone}.\n- Funcionamento: Seg–Sex 08:00–18:00.\n- Para marcar/consultar/cancelar consultas use as ferramentas (tools). Não invente horários — sempre consulte antes.`
    const systemPrompt = `${baseSystem}${schedulingContext}`

    const messages: OpenAiMessage[] = [{ role: 'system', content: systemPrompt }]
    for (const m of history) {
      const c = (m.body ?? '').trim()
      if (!c) continue
      messages.push({ role: m.from_me ? 'assistant' : 'user', content: c })
    }
    if (messages.length === 1 || messages[messages.length - 1]?.role !== 'user') {
      messages.push({ role: 'user', content: persisted.body || '(mensagem sem texto)' })
    }

    const MAX_TOOL_ITERATIONS = 4
    let finalText = ''
    for (let i = 0; i < MAX_TOOL_ITERATIONS; i++) {
      const completion = await callOpenAi(globalModel, globalTemperature, messages, APPOINTMENT_TOOLS as unknown as unknown[])
      const msg = completion.message
      messages.push({
        role: 'assistant',
        content: msg.content ?? null,
        tool_calls: msg.tool_calls,
      })
      if (msg.tool_calls && msg.tool_calls.length > 0) {
        void sendEvolutionPresence(instanceName, persisted.remoteJid, 'composing', 4000)
        for (const tc of msg.tool_calls) {
          const result = await executeAppointmentTool(
            workspaceId,
            contactPhone,
            tc.function.name,
            tc.function.arguments ?? '{}'
          )
          messages.push({
            role: 'tool',
            tool_call_id: tc.id,
            name: tc.function.name,
            content: result,
          })
        }
        continue
      }
      finalText = (msg.content ?? '').trim()
      break
    }

    if (!finalText) {
      finalText = 'Desculpe, tive um problema agora. Pode repetir?'
    }
    void sendEvolutionPresence(instanceName, persisted.remoteJid, 'composing', 1500)
    const sentId = await sendEvolutionText(instanceName, persisted.remoteJid, finalText)
    if (sentId) {
      await persistOutboundEcho(workspaceId, instanceName, persisted.remoteJid, finalText, sentId)
    }
    await dbg('reply_sent', { sentId, length: finalText.length })
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    console.error('[evolution-webhook] auto-reply error:', msg)
    await dbg('auto_reply_error', { error: msg })
  }
}

// ─── HTTP entry ─────────────────────────────────────────────────────────────

Deno.serve(async (req) => {
  if (req.method === 'GET') return new Response('ok', { status: 200 })
  if (req.method !== 'POST') return new Response('method not allowed', { status: 405 })

  if (WEBHOOK_TOKEN) {
    const tok = req.headers.get('x-webhook-token') ?? ''
    if (tok !== WEBHOOK_TOKEN) return new Response('forbidden', { status: 403 })
  }

  let payload: EvolutionWebhookEnvelope
  try {
    payload = await req.json()
  } catch {
    return new Response('invalid json', { status: 400 })
  }

  const event = (payload.event ?? '').toLowerCase()
  const instance = payload.instance ?? ''
  if (!instance) return new Response('missing instance', { status: 400 })

  const isMessageEvent =
    event === 'messages.upsert' ||
    event === 'messages_upsert' ||
    event === 'messages.update' ||
    event === 'messages_update'
  if (!isMessageEvent) return new Response('ignored', { status: 200 })

  const workspaceId = await resolveWorkspace(instance)
  if (!workspaceId) {
    console.warn('[evolution-webhook] instance not mapped:', instance)
    return new Response('instance not mapped', { status: 200 })
  }

  const data = payload.data
  const messages: Record<string, unknown>[] = Array.isArray(data)
    ? (data as Record<string, unknown>[])
    : data && typeof data === 'object'
      ? [data as Record<string, unknown>]
      : []

  const persisted = await Promise.all(
    messages.map((m) => persistMessage(workspaceId, instance, m))
  )

  /* Auto-reply em background — não bloqueia resposta ao webhook. */
  for (const row of persisted) {
    if (!row) continue
    // @ts-expect-error EdgeRuntime é global no runtime do Supabase
    if (typeof EdgeRuntime !== 'undefined' && EdgeRuntime?.waitUntil) {
      // @ts-expect-error idem
      EdgeRuntime.waitUntil(autoReplyIfEnabled(workspaceId, instance, row))
    } else {
      void autoReplyIfEnabled(workspaceId, instance, row)
    }
  }

  return new Response('ok', { status: 200 })
})
