// Cron worker: varre medical_appointments e envia lembretes 24h/2h via Evolution.
// Invocado por pg_cron a cada 15 minutos.
//
// Idempotente: cada appointment tem reminder_24h_sent_at e reminder_2h_sent_at;
// só envia quando NULL e starts_at cai na janela.
//
// Janelas (folga pra cobrir gaps de cron):
//   24h → starts_at em [now+22h, now+25h]
//   2h  → starts_at em [now+1h, now+2h30m]
//
// Identifica o paciente extraindo "Telefone: <digits>" das notes
// (escrito pela tool agendar_consulta no evolution-webhook).
//
// Deploy:
//   supabase functions deploy appointment-reminders --no-verify-jwt

import { createClient } from 'jsr:@supabase/supabase-js@2'

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? ''
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
const EVOLUTION_API_URL = (Deno.env.get('EVOLUTION_API_URL') ?? '').replace(/\/$/, '')
const EVOLUTION_API_KEY = Deno.env.get('EVOLUTION_API_KEY') ?? ''
const REMINDERS_TOKEN = Deno.env.get('REMINDERS_CRON_TOKEN') ?? ''

const sb = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
})

interface ReminderRow {
  id: string
  workspace_id: string
  patient_name: string
  starts_at: string
  duration_minutes: number
  appointment_type: string
  notes: string | null
}

function extractPhoneFromNotes(notes: string | null): string | null {
  if (!notes) return null
  const m = notes.match(/Telefone:\s*(\d{8,20})/i)
  return m?.[1] ?? null
}

async function getInstanceForWorkspace(workspaceId: string): Promise<string | null> {
  const { data } = await sb
    .from('whatsapp_instances')
    .select('instance_name')
    .eq('workspace_id', workspaceId)
    .maybeSingle()
  return (data?.instance_name as string | undefined) ?? null
}

async function sendEvolutionText(
  instanceName: string,
  phone: string,
  text: string
): Promise<boolean> {
  if (!EVOLUTION_API_URL || !EVOLUTION_API_KEY) return false
  try {
    const url = `${EVOLUTION_API_URL}/message/sendText/${encodeURIComponent(instanceName)}`
    const res = await fetch(url, {
      method: 'POST',
      headers: { apikey: EVOLUTION_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ number: phone, text }),
    })
    return res.ok
  } catch {
    return false
  }
}

function formatBR(iso: string): string {
  return new Date(iso).toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function buildMessage(kind: '24h' | '2h', row: ReminderRow): string {
  const when = formatBR(row.starts_at)
  if (kind === '24h') {
    return `Olá, ${row.patient_name}! 👋\n\nLembrete: você tem uma consulta amanhã (${when}).\n\nQualquer alteração, é só me avisar.`
  }
  return `Oi, ${row.patient_name}! Sua consulta é hoje às ${when.split(' ')[1]}. Te espero! 😊`
}

async function processWindow(kind: '24h' | '2h'): Promise<{ sent: number; skipped: number }> {
  const now = Date.now()
  const lower = kind === '24h' ? now + 22 * 3600_000 : now + 1 * 3600_000
  const upper = kind === '24h' ? now + 25 * 3600_000 : now + 2.5 * 3600_000
  const sentColumn = kind === '24h' ? 'reminder_24h_sent_at' : 'reminder_2h_sent_at'

  const { data, error } = await sb
    .from('medical_appointments')
    .select('id, workspace_id, patient_name, starts_at, duration_minutes, appointment_type, notes')
    .eq('status', 'agendada')
    .is(sentColumn, null)
    .gte('starts_at', new Date(lower).toISOString())
    .lte('starts_at', new Date(upper).toISOString())
    .limit(100)
  if (error) {
    console.error(`[reminders ${kind}] query error:`, error.message)
    return { sent: 0, skipped: 0 }
  }
  const rows = (data ?? []) as ReminderRow[]
  let sent = 0
  let skipped = 0
  for (const row of rows) {
    const phone = extractPhoneFromNotes(row.notes)
    if (!phone) {
      skipped++
      continue
    }
    const instance = await getInstanceForWorkspace(row.workspace_id)
    if (!instance) {
      skipped++
      continue
    }
    const ok = await sendEvolutionText(instance, phone, buildMessage(kind, row))
    if (!ok) {
      skipped++
      continue
    }
    await sb
      .from('medical_appointments')
      .update({ [sentColumn]: new Date().toISOString() })
      .eq('id', row.id)
    sent++
  }
  return { sent, skipped }
}

Deno.serve(async (req) => {
  if (req.method === 'GET') return new Response('ok', { status: 200 })
  if (req.method !== 'POST') return new Response('method not allowed', { status: 405 })

  /* Token é a única defesa — função roda sem JWT pra pg_cron poder invocar. */
  if (REMINDERS_TOKEN) {
    const tok = req.headers.get('x-cron-token') ?? ''
    if (tok !== REMINDERS_TOKEN) return new Response('forbidden', { status: 403 })
  }

  const r24 = await processWindow('24h')
  const r2 = await processWindow('2h')

  return new Response(
    JSON.stringify({ reminders_24h: r24, reminders_2h: r2 }),
    { headers: { 'Content-Type': 'application/json' }, status: 200 }
  )
})
