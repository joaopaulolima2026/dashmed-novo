import { extractValorEstimadoFromNotes } from '@/lib/agenda-notes'
import { supabase } from '@/lib/supabase'
import { deleteFinanceTransaction } from '@/services/finance-service'
import type { AgendaDashboardData, MedicalAppointment, MedicalMeeting } from '@/types/agenda'

interface AgendaStoreShape extends AgendaDashboardData {}

const STORAGE_PREFIX = 'dashmed:agenda'

function storageKey(workspaceId: string) {
  return `${STORAGE_PREFIX}:${workspaceId}`
}

function num(v: unknown): number {
  if (typeof v === 'number' && Number.isFinite(v)) return v
  if (typeof v === 'string') {
    const n = Number.parseFloat(v)
    return Number.isFinite(n) ? n : 0
  }
  return 0
}

/** Normaliza linhas da agenda (Supabase/local legado). */
export function normalizeMedicalAppointment(row: MedicalAppointment): MedicalAppointment {
  const depositRaw = row.deposit_option
  const fromNotes = extractValorEstimadoFromNotes(row.notes)
  return {
    ...row,
    title: row.title?.trim() ? row.title.trim() : 'Consulta',
    internal_notes: row.internal_notes ?? null,
    estimated_amount: Math.max(num(row.estimated_amount), fromNotes),
    deposit_amount: num(row.deposit_amount),
    deposit_option: depositRaw === 'paid' ? 'paid' : 'none',
    is_first_visit: Boolean(row.is_first_visit),
    arrival_finance_transaction_id: row.arrival_finance_transaction_id ?? null,
    attended_at: row.attended_at ?? null,
    discount_amount: Math.max(0, num(row.discount_amount)),
    duration_minutes: Number(row.duration_minutes) > 0 ? Number(row.duration_minutes) : 30,
  }
}

/** Colunas adicionadas em migrações posteriores — DB antigo falha se enviarmos no PATCH/INSERT. */
const EXTENDED_APPOINTMENT_DB_FIELDS = [
  'title',
  'internal_notes',
  'estimated_amount',
  'deposit_amount',
  'deposit_option',
  'is_first_visit',
  'arrival_finance_transaction_id',
  'attended_at',
  'discount_amount',
] as const satisfies ReadonlyArray<keyof MedicalAppointment>

function omitExtendedAppointmentFields(patch: Partial<MedicalAppointment>): Partial<MedicalAppointment> {
  const copy = { ...patch } as Record<string, unknown>
  for (const k of EXTENDED_APPOINTMENT_DB_FIELDS) {
    delete copy[k]
  }
  return copy as Partial<MedicalAppointment>
}

function isMissingAppointmentSchemaColumnsError(error: { message?: string; code?: string } | null): boolean {
  if (!error) return false
  const msg = (error.message ?? '').toLowerCase()
  const code = String(error.code ?? '')
  return (
    code === '42703' ||
    code === 'PGRST204' ||
    msg.includes('schema cache') ||
    msg.includes('does not exist') ||
    msg.includes('não existe') ||
    msg.includes('nao existe') ||
    (msg.includes('column') && (msg.includes('could not find') || msg.includes('not find'))) ||
    (msg.includes('coluna') && (msg.includes('não existe') || msg.includes('nao existe')))
  )
}

function createSeed(workspaceId: string): AgendaStoreShape {
  const now = new Date()
  const iso = now.toISOString()
  return {
    appointments: [
      {
        id: crypto.randomUUID(),
        workspace_id: workspaceId,
        patient_name: 'Ana Clara',
        doctor_name: 'Dr. Rafael',
        appointment_type: 'consulta',
        status: 'agendada',
        payment_status: 'pendente',
        starts_at: new Date(now.setHours(9, 0, 0, 0)).toISOString(),
        duration_minutes: 60,
        notes: 'Tel: (11) 98888-7777\nPrimeira avaliação.',
        title: 'Consulta',
        internal_notes: null,
        estimated_amount: 0,
        deposit_amount: 0,
        deposit_option: 'none',
        is_first_visit: true,
        arrival_finance_transaction_id: null,
        attended_at: null,
        discount_amount: 0,
        created_by: null,
        created_at: iso,
        updated_at: iso,
      },
    ],
    meetings: [],
  }
}

function readLocal(workspaceId: string): AgendaStoreShape {
  const raw = localStorage.getItem(storageKey(workspaceId))
  if (!raw) return createSeed(workspaceId)
  try {
    return JSON.parse(raw) as AgendaStoreShape
  } catch {
    return createSeed(workspaceId)
  }
}

function writeLocal(workspaceId: string, payload: AgendaStoreShape) {
  localStorage.setItem(storageKey(workspaceId), JSON.stringify(payload))
}

/** Só memoriza sucesso: falhas transitórias (rede/RLS) não ficam presas em modo offline. */
let backendReady: boolean | null = null

async function hasBackend() {
  if (backendReady === true) return true
  const { error } = await supabase.from('medical_appointments').select('id').limit(1)
  if (!error) {
    backendReady = true
    return true
  }
  return false
}

export async function getAgendaDashboard(workspaceId: string): Promise<AgendaDashboardData> {
  if (!(await hasBackend())) {
    const local = readLocal(workspaceId)
    return {
      appointments: local.appointments.map((a) => normalizeMedicalAppointment(a as MedicalAppointment)),
      meetings: local.meetings,
    }
  }

  const [appointmentsRes, meetingsRes] = await Promise.all([
    supabase
      .from('medical_appointments')
      .select('*')
      .eq('workspace_id', workspaceId)
      .order('starts_at', { ascending: true }),
    supabase
      .from('medical_meetings')
      .select('*')
      .eq('workspace_id', workspaceId)
      .order('starts_at', { ascending: true }),
  ])

  if (appointmentsRes.error || meetingsRes.error) {
    throw new Error('Erro ao carregar agenda médica.')
  }

  return {
    appointments: ((appointmentsRes.data ?? []) as MedicalAppointment[]).map(normalizeMedicalAppointment),
    meetings: (meetingsRes.data ?? []) as MedicalMeeting[],
  }
}

async function getGoogleIntegration(workspaceId: string) {
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return null
  const { data } = await supabase
    .from('calendar_integrations')
    .select('access_token, google_calendar_id')
    .eq('workspace_id', workspaceId)
    .eq('user_id', user.id)
    .eq('provider', 'google')
    .maybeSingle()
  return data as { access_token: string; google_calendar_id: string } | null
}

function buildEventInput(apt: {
  patient_name: string
  doctor_name: string
  appointment_type: string
  starts_at: string
  duration_minutes: number
  notes: string | null
  title?: string | null
}) {
  const startISO = new Date(apt.starts_at).toISOString()
  const endISO = new Date(new Date(apt.starts_at).getTime() + apt.duration_minutes * 60_000).toISOString()
  const description =
    [
      apt.doctor_name ? `Profissional: ${apt.doctor_name}` : '',
      apt.appointment_type ? `Tipo: ${apt.appointment_type}` : '',
      apt.notes ?? '',
    ]
      .filter(Boolean)
      .join('\n') || undefined
  const summary = apt.title?.trim() || apt.patient_name
  return { summary, description, startISO, endISO }
}

export async function createAppointment(
  input: Omit<MedicalAppointment, 'id' | 'created_at' | 'updated_at'>
) {
  if (!(await hasBackend())) {
    const store = readLocal(input.workspace_id)
    const now = new Date().toISOString()
    store.appointments.unshift(
      normalizeMedicalAppointment({
        ...input,
        id: crypto.randomUUID(),
        created_at: now,
        updated_at: now,
      } as MedicalAppointment)
    )
    writeLocal(input.workspace_id, store)
    return
  }
  let insertPayload: Omit<MedicalAppointment, 'id' | 'created_at' | 'updated_at'> = { ...input }
  let { data: created, error } = await supabase
    .from('medical_appointments')
    .insert(insertPayload)
    .select('id')
    .single()

  if (error && isMissingAppointmentSchemaColumnsError(error)) {
    insertPayload = omitExtendedAppointmentFields(input) as Omit<
      MedicalAppointment,
      'id' | 'created_at' | 'updated_at'
    >
    ;({ data: created, error } = await supabase
      .from('medical_appointments')
      .insert(insertPayload)
      .select('id')
      .single())
  }

  if (error || !created) throw new Error(error?.message ?? 'Erro ao criar consulta.')

  try {
    const integ = await getGoogleIntegration(input.workspace_id)
    if (integ) {
      const { createGoogleEvent } = await import('@/lib/google-calendar')
      const res = await createGoogleEvent(
        integ.access_token,
        integ.google_calendar_id,
        buildEventInput(input)
      )
      if (res.ok) {
        await supabase
          .from('medical_appointments')
          .update({
            google_event_id: res.data.id,
            google_calendar_id: integ.google_calendar_id,
            last_synced_at: new Date().toISOString(),
          })
          .eq('id', (created as { id: string }).id)
          .eq('workspace_id', input.workspace_id)
      }
    }
  } catch {
    /* sync silencioso — não quebra criação local */
  }
}

export async function updateAppointment(workspaceId: string, id: string, patch: Partial<MedicalAppointment>) {
  if (!(await hasBackend())) {
    const store = readLocal(workspaceId)
    store.appointments = store.appointments.map((item) =>
      item.id === id ? normalizeMedicalAppointment({ ...(item as MedicalAppointment), ...patch } as MedicalAppointment) : item
    )
    writeLocal(workspaceId, store)
    return
  }

  let body: Partial<MedicalAppointment> = { ...patch }
  let { data: updatedRow, error } = await supabase
    .from('medical_appointments')
    .update(body)
    .eq('id', id)
    .eq('workspace_id', workspaceId)
    .select('id')
    .maybeSingle()

  if (error && isMissingAppointmentSchemaColumnsError(error)) {
    const stripped = omitExtendedAppointmentFields(patch)
    if (Object.keys(stripped).length > 0) {
      ;({ data: updatedRow, error } = await supabase
        .from('medical_appointments')
        .update(stripped)
        .eq('id', id)
        .eq('workspace_id', workspaceId)
        .select('id')
        .maybeSingle())
    }
  }

  if (error) throw new Error(error.message || 'Erro ao atualizar consulta.')
  if (!updatedRow) {
    throw new Error('Consulta não encontrada ou sem permissão para salvar. Verifique o workspace.')
  }

  try {
    const { data: row } = await supabase
      .from('medical_appointments')
      .select(
        'patient_name, doctor_name, appointment_type, starts_at, duration_minutes, notes, google_event_id, google_calendar_id'
      )
      .eq('id', id)
      .eq('workspace_id', workspaceId)
      .maybeSingle()
    if (!row) return
    const r = row as {
      patient_name: string
      doctor_name: string
      appointment_type: string
      starts_at: string
      duration_minutes: number
      notes: string | null
      google_event_id: string | null
      google_calendar_id: string | null
    }
    if (!r.google_event_id) return
    const integ = await getGoogleIntegration(workspaceId)
    if (!integ) return
    const { updateGoogleEvent } = await import('@/lib/google-calendar')
    const ev = buildEventInput({ ...r, title: null })
    await updateGoogleEvent(
      integ.access_token,
      r.google_calendar_id ?? integ.google_calendar_id,
      r.google_event_id,
      { summary: ev.summary, description: ev.description, startISO: ev.startISO, endISO: ev.endISO }
    )
    await supabase
      .from('medical_appointments')
      .update({ last_synced_at: new Date().toISOString() })
      .eq('id', id)
      .eq('workspace_id', workspaceId)
  } catch {
    /* sync silencioso */
  }
}

export async function getAppointment(workspaceId: string, id: string): Promise<MedicalAppointment | null> {
  if (!(await hasBackend())) {
    const row = readLocal(workspaceId).appointments.find((a) => a.id === id)
    return row ? normalizeMedicalAppointment(row as MedicalAppointment) : null
  }
  const { data, error } = await supabase
    .from('medical_appointments')
    .select('*')
    .eq('workspace_id', workspaceId)
    .eq('id', id)
    .maybeSingle()
  if (error || !data) return null
  return normalizeMedicalAppointment(data as MedicalAppointment)
}

export async function deleteAppointment(workspaceId: string, id: string) {
  if (!(await hasBackend())) {
    const store = readLocal(workspaceId)
    const apt = store.appointments.find((item) => item.id === id)
    const txId = (apt as MedicalAppointment | undefined)?.arrival_finance_transaction_id
    if (txId) {
      try {
        await deleteFinanceTransaction(workspaceId, txId)
      } catch {
        /* transação já removida ou indisponível offline */
      }
    }
    store.appointments = store.appointments.filter((item) => item.id !== id)
    writeLocal(workspaceId, store)
    return
  }

  const { data: existing } = await supabase
    .from('medical_appointments')
    .select('google_event_id, google_calendar_id, arrival_finance_transaction_id')
    .eq('id', id)
    .maybeSingle()

  const googleEventId = (existing as { google_event_id?: string | null } | null)?.google_event_id
  const googleCalendarId =
    (existing as { google_calendar_id?: string | null } | null)?.google_calendar_id ?? 'primary'

  if (googleEventId) {
    const { data: integ } = await supabase
      .from('calendar_integrations')
      .select('access_token')
      .eq('workspace_id', workspaceId)
      .eq('provider', 'google')
      .maybeSingle()
    const token = (integ as { access_token?: string } | null)?.access_token
    if (token) {
      const { deleteGoogleEvent } = await import('@/lib/google-calendar')
      await deleteGoogleEvent(token, googleCalendarId, googleEventId).catch(() => null)
    }
  }

  const arrivalTxId = (existing as { arrival_finance_transaction_id?: string | null } | null)
    ?.arrival_finance_transaction_id
  if (arrivalTxId) {
    await deleteFinanceTransaction(workspaceId, arrivalTxId)
  }

  const { error } = await supabase.from('medical_appointments').delete().eq('id', id).eq('workspace_id', workspaceId)
  if (error) throw new Error('Erro ao excluir consulta.')
}

function buildMeetingEventInput(m: {
  title: string
  participants: string[]
  starts_at: string
  duration_minutes: number
  description: string | null
}) {
  const startISO = new Date(m.starts_at).toISOString()
  const endISO = new Date(new Date(m.starts_at).getTime() + m.duration_minutes * 60_000).toISOString()
  const description =
    [
      m.participants.length > 0 ? `Participantes: ${m.participants.join(', ')}` : '',
      m.description ?? '',
    ]
      .filter(Boolean)
      .join('\n') || undefined
  return { summary: m.title, description, startISO, endISO }
}

export async function createMeeting(input: Omit<MedicalMeeting, 'id' | 'created_at' | 'updated_at'>) {
  if (!(await hasBackend())) {
    const store = readLocal(input.workspace_id)
    const now = new Date().toISOString()
    store.meetings.unshift({ ...input, id: crypto.randomUUID(), created_at: now, updated_at: now })
    writeLocal(input.workspace_id, store)
    return
  }
  const { data: created, error } = await supabase
    .from('medical_meetings')
    .insert(input)
    .select('id')
    .single()
  if (error || !created) throw new Error('Erro ao criar reunião.')

  try {
    const integ = await getGoogleIntegration(input.workspace_id)
    if (integ) {
      const { createGoogleEvent } = await import('@/lib/google-calendar')
      const res = await createGoogleEvent(
        integ.access_token,
        integ.google_calendar_id,
        buildMeetingEventInput(input)
      )
      if (res.ok) {
        await supabase
          .from('medical_meetings')
          .update({
            google_event_id: res.data.id,
            google_calendar_id: integ.google_calendar_id,
            last_synced_at: new Date().toISOString(),
          })
          .eq('id', (created as { id: string }).id)
      }
    }
  } catch {
    /* sync silencioso */
  }
}

export async function updateMeeting(workspaceId: string, id: string, patch: Partial<MedicalMeeting>) {
  if (!(await hasBackend())) {
    const store = readLocal(workspaceId)
    store.meetings = store.meetings.map((m) => (m.id === id ? { ...m, ...patch } : m))
    writeLocal(workspaceId, store)
    return
  }
  const { error } = await supabase.from('medical_meetings').update(patch).eq('id', id)
  if (error) throw new Error('Erro ao atualizar reunião.')

  try {
    const { data: row } = await supabase
      .from('medical_meetings')
      .select('title, participants, starts_at, duration_minutes, description, google_event_id, google_calendar_id')
      .eq('id', id)
      .maybeSingle()
    if (!row) return
    const r = row as {
      title: string
      participants: string[]
      starts_at: string
      duration_minutes: number
      description: string | null
      google_event_id: string | null
      google_calendar_id: string | null
    }
    if (!r.google_event_id) return
    const integ = await getGoogleIntegration(workspaceId)
    if (!integ) return
    const { updateGoogleEvent } = await import('@/lib/google-calendar')
    const ev = buildMeetingEventInput(r)
    await updateGoogleEvent(
      integ.access_token,
      r.google_calendar_id ?? integ.google_calendar_id,
      r.google_event_id,
      ev
    )
    await supabase
      .from('medical_meetings')
      .update({ last_synced_at: new Date().toISOString() })
      .eq('id', id)
  } catch {
    /* sync silencioso */
  }
}

export async function deleteMeeting(workspaceId: string, id: string) {
  if (!(await hasBackend())) {
    const store = readLocal(workspaceId)
    store.meetings = store.meetings.filter((m) => m.id !== id)
    writeLocal(workspaceId, store)
    return
  }

  const { data: existing } = await supabase
    .from('medical_meetings')
    .select('google_event_id, google_calendar_id')
    .eq('id', id)
    .maybeSingle()

  const googleEventId = (existing as { google_event_id?: string | null } | null)?.google_event_id
  const googleCalendarId =
    (existing as { google_calendar_id?: string | null } | null)?.google_calendar_id ?? 'primary'

  if (googleEventId) {
    const integ = await getGoogleIntegration(workspaceId)
    if (integ) {
      const { deleteGoogleEvent } = await import('@/lib/google-calendar')
      await deleteGoogleEvent(integ.access_token, googleCalendarId, googleEventId).catch(() => null)
    }
  }

  const { error } = await supabase.from('medical_meetings').delete().eq('id', id)
  if (error) throw new Error('Erro ao excluir reunião.')
}
