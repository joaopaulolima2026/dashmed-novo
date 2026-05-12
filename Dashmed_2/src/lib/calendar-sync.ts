/**
 * Sincronização Google Calendar ↔ medical_appointments.
 *
 * Estratégia (MVP):
 *  - Pull: para cada evento do Google no intervalo, upsert em medical_appointments
 *    casado por google_event_id. Eventos cancelados no Google são removidos localmente.
 *  - Push: para cada appointment local sem google_event_id, cria evento no Google
 *    e grava o id de volta. Edições locais ainda não são empurradas (próxima fase).
 *
 * Cuidados:
 *  - Não duplica patient_name: o título do Google vira `patient_name`.
 *  - Mantém appointment_type / status / payment_status com defaults razoáveis.
 *  - Sem resolução de conflito profunda — quem editou por último ganha pull.
 */

import { supabase } from '@/lib/supabase'
import {
  createGoogleEvent,
  listGoogleEvents,
  type GoogleEvent,
} from '@/lib/google-calendar'

interface SyncOptions {
  workspaceId: string
  accessToken: string
  calendarId?: string
  /** Janela: por padrão 30 dias atrás → 90 dias à frente. */
  daysBack?: number
  daysForward?: number
}

export interface SyncReport {
  pulled: number
  created: number
  removed: number
  pushed: number
  errors: string[]
}

interface MedicalAppointmentLite {
  id: string
  workspace_id: string
  patient_name: string
  doctor_name: string
  appointment_type: string
  status: string
  payment_status: string
  starts_at: string
  duration_minutes: number
  notes: string | null
  google_event_id: string | null
  google_calendar_id: string | null
}

function googleEventStartIso(ev: GoogleEvent): string | null {
  if (ev.start.dateTime) return new Date(ev.start.dateTime).toISOString()
  if (ev.start.date) return new Date(`${ev.start.date}T00:00:00`).toISOString()
  return null
}

function googleEventDurationMinutes(ev: GoogleEvent): number {
  const start = ev.start.dateTime ?? ev.start.date
  const end = ev.end.dateTime ?? ev.end.date
  if (!start || !end) return 60
  const a = new Date(start).getTime()
  const b = new Date(end).getTime()
  if (Number.isNaN(a) || Number.isNaN(b) || b <= a) return 60
  return Math.round((b - a) / 60000)
}

export async function syncFromGoogle(opts: SyncOptions): Promise<SyncReport> {
  const calendarId = opts.calendarId ?? 'primary'
  const daysBack = opts.daysBack ?? 30
  const daysForward = opts.daysForward ?? 90

  const now = Date.now()
  const timeMin = new Date(now - daysBack * 86400000).toISOString()
  const timeMax = new Date(now + daysForward * 86400000).toISOString()

  const report: SyncReport = { pulled: 0, created: 0, removed: 0, pushed: 0, errors: [] }

  // ── PULL ───────────────────────────────────────────────────────────────────
  let pageToken: string | undefined
  const seenGoogleIds = new Set<string>()

  do {
    const res = await listGoogleEvents(opts.accessToken, calendarId, {
      timeMin,
      timeMax,
      pageToken,
    })
    if (!res.ok) {
      report.errors.push(`listGoogleEvents: ${res.error}`)
      break
    }
    pageToken = res.data.nextPageToken

    for (const ev of res.data.items) {
      report.pulled++
      seenGoogleIds.add(ev.id)
      const startIso = googleEventStartIso(ev)
      if (!startIso) continue

      // Evento cancelado no Google → apaga local
      if (ev.status === 'cancelled') {
        const { error: delErr } = await supabase
          .from('medical_appointments')
          .delete()
          .eq('workspace_id', opts.workspaceId)
          .eq('google_event_id', ev.id)
        if (delErr) report.errors.push(`delete ${ev.id}: ${delErr.message}`)
        else report.removed++
        continue
      }

      const duration = googleEventDurationMinutes(ev)
      const summary = ev.summary?.trim() || '(Sem título)'

      // Tem appointment local? Atualiza. Senão, cria.
      const { data: existing } = await supabase
        .from('medical_appointments')
        .select('id')
        .eq('workspace_id', opts.workspaceId)
        .eq('google_event_id', ev.id)
        .maybeSingle()

      if (existing) {
        const { error: upErr } = await supabase
          .from('medical_appointments')
          .update({
            patient_name: summary,
            starts_at: startIso,
            duration_minutes: duration,
            notes: ev.description ?? null,
            google_calendar_id: calendarId,
            last_synced_at: new Date().toISOString(),
          })
          .eq('id', (existing as { id: string }).id)
        if (upErr) report.errors.push(`update ${ev.id}: ${upErr.message}`)
      } else {
        const { error: insErr } = await supabase
          .from('medical_appointments')
          .insert({
            workspace_id: opts.workspaceId,
            patient_name: summary,
            doctor_name: '—',
            appointment_type: 'consulta',
            status: 'agendada',
            payment_status: 'pendente',
            starts_at: startIso,
            duration_minutes: duration,
            notes: ev.description ?? null,
            google_event_id: ev.id,
            google_calendar_id: calendarId,
            last_synced_at: new Date().toISOString(),
          })
        if (insErr) report.errors.push(`insert ${ev.id}: ${insErr.message}`)
        else report.created++
      }
    }
  } while (pageToken)

  // ── PUSH ───────────────────────────────────────────────────────────────────
  // Appointments locais sem google_event_id e dentro da janela.
  const { data: pushable, error: queryErr } = await supabase
    .from('medical_appointments')
    .select(
      'id, workspace_id, patient_name, doctor_name, appointment_type, status, payment_status, starts_at, duration_minutes, notes, google_event_id, google_calendar_id'
    )
    .eq('workspace_id', opts.workspaceId)
    .is('google_event_id', null)
    .gte('starts_at', timeMin)
    .lte('starts_at', timeMax)

  if (queryErr) {
    report.errors.push(`query pushable: ${queryErr.message}`)
    return report
  }

  for (const apt of (pushable ?? []) as MedicalAppointmentLite[]) {
    const startISO = new Date(apt.starts_at).toISOString()
    const endISO = new Date(
      new Date(apt.starts_at).getTime() + apt.duration_minutes * 60_000
    ).toISOString()

    const description =
      [
        apt.doctor_name ? `Profissional: ${apt.doctor_name}` : '',
        apt.appointment_type ? `Tipo: ${apt.appointment_type}` : '',
        apt.notes ?? '',
      ]
        .filter(Boolean)
        .join('\n') || undefined

    const created = await createGoogleEvent(opts.accessToken, calendarId, {
      summary: apt.patient_name,
      description,
      startISO,
      endISO,
    })
    if (!created.ok) {
      report.errors.push(`push ${apt.id}: ${created.error}`)
      continue
    }

    const { error: upErr } = await supabase
      .from('medical_appointments')
      .update({
        google_event_id: created.data.id,
        google_calendar_id: calendarId,
        last_synced_at: new Date().toISOString(),
      })
      .eq('id', apt.id)
    if (upErr) report.errors.push(`update push ${apt.id}: ${upErr.message}`)
    else report.pushed++
  }

  return report
}
