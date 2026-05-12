import { addMinutes, format, parseISO } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import {
  CalendarDays,
  CalendarClock,
  CheckCircle2,
  Banknote,
  Loader2,
  Pencil,
  Phone,
  Stethoscope,
  Trash2,
  User,
  UserCheck,
  UserX,
  Users,
  Video,
  XCircle,
} from 'lucide-react'
import { useMemo } from 'react'

import { Button } from '@/components/ui/button'
import { formatBRL } from '@/lib/brl'
import {
  appendNoteLinePreserveTel,
  extractTelFromNotes,
  extractValorEstimadoFromNotes,
  stripTelFromNotes,
} from '@/lib/agenda-notes'
import { cn } from '@/lib/utils'
import type { AppointmentType, MedicalAppointment, MedicalMeeting } from '@/types/agenda'

const TYPE_LABELS: Record<AppointmentType, string> = {
  consulta: 'Consulta',
  retorno: 'Retorno',
  exame: 'Exame',
  avaliacao: 'Avaliação',
}

function consultationTypeLabel(item: MedicalAppointment): string {
  const base = TYPE_LABELS[item.appointment_type]
  if (item.appointment_type === 'consulta' && item.is_first_visit) {
    return `${base} (Primeira Consulta)`
  }
  const obs = stripTelFromNotes(item.notes ?? '').toLowerCase()
  if (obs.includes('primeira')) return `${base} (Primeira Consulta)`
  return base
}

function weekdayChip(dateIso: string): string {
  const d = parseISO(dateIso)
  const full = format(d, 'EEEE', { locale: ptBR })
  const word = full.split('-')[0]?.trim() ?? full
  return word.toUpperCase()
}

function StatusBadge({ status }: { status: MedicalAppointment['status'] }) {
  if (status === 'concluida') {
    return (
      <span className="shrink-0 rounded-full border border-emerald-500/70 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
        Concluído
      </span>
    )
  }
  if (status === 'cancelada') {
    return (
      <span className="shrink-0 rounded-full border border-rose-500/70 bg-rose-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-rose-700 dark:text-rose-300">
        Cancelado
      </span>
    )
  }
  return (
    <span className="shrink-0 rounded-full border border-sky-500/65 bg-sky-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-sky-700 dark:text-sky-300">
      Agendado
    </span>
  )
}

type TimelineEntry =
  | { kind: 'appointment'; item: MedicalAppointment }
  | { kind: 'meeting'; item: MedicalMeeting }

export function DayAppointmentsPanel({
  appointments,
  meetings,
  date,
  loading,
  compareceuProcessingId,
  onEdit,
  onCancel,
  onDelete,
  onDeleteMeeting,
  onPatchAppointment,
  onRecordPatientArrival,
}: {
  appointments: MedicalAppointment[]
  meetings: MedicalMeeting[]
  date: Date
  loading: boolean
  compareceuProcessingId?: string | null
  onEdit: (item: MedicalAppointment) => void
  onCancel: (id: string) => void
  onDelete: (id: string) => void
  onDeleteMeeting: (id: string) => void
  onPatchAppointment: (id: string, patch: Partial<MedicalAppointment>) => void
  onRecordPatientArrival: (item: MedicalAppointment) => void | Promise<void>
}) {
  const sorted = useMemo(() => {
    const rows: TimelineEntry[] = [
      ...appointments.map((item) => ({ kind: 'appointment' as const, item })),
      ...meetings.map((item) => ({ kind: 'meeting' as const, item })),
    ]
    rows.sort((a, b) => parseISO(a.item.starts_at).getTime() - parseISO(b.item.starts_at).getTime())
    return rows
  }, [appointments, meetings])

  const totalCount = appointments.length + meetings.length

  return (
    <section className="rounded-xl border border-slate-800/90 bg-[#0c1018]/98 p-3 shadow-inner ring-1 ring-white/[0.03] backdrop-blur-sm dark:bg-[#0c1018]/98 md:p-4">
      <div className="mb-3 flex items-center justify-between gap-2 md:mb-3.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-600/25 text-blue-400 ring-1 ring-blue-500/35">
            <CalendarDays className="h-4 w-4 text-white" />
          </div>
          <div className="min-w-0">
            <h3 className="text-base font-semibold tracking-tight text-white md:text-[1.05rem]">Consultas do Dia</h3>
            <p className="text-[11px] capitalize leading-tight text-slate-400 md:text-xs">
              {format(date, "EEEE, d 'de' MMMM yyyy", { locale: ptBR })}
            </p>
          </div>
        </div>
        <span
          className="flex h-8 min-w-8 shrink-0 items-center justify-center rounded-full bg-blue-600 px-2 text-xs font-bold tabular-nums text-white shadow-[0_0_16px_rgba(37,99,235,0.35)]"
          aria-label={`Total: ${totalCount}`}
        >
          {totalCount}
        </span>
      </div>

      {loading ? (
        <div className="space-y-2">
          <div className="h-20 animate-pulse rounded-lg bg-slate-800/50" />
          <div className="h-20 animate-pulse rounded-lg bg-slate-800/35" />
        </div>
      ) : sorted.length === 0 ? (
        <div className="flex min-h-40 flex-col items-center justify-center rounded-lg border border-dashed border-slate-700/80 bg-[#121214]/80 py-8 text-center">
          <CalendarClock className="h-7 w-7 text-slate-500" />
          <p className="mt-2 text-xs text-slate-400">Nenhum compromisso nesta data.</p>
        </div>
      ) : (
        <ul className="space-y-2">
          {sorted.map((entry) =>
            entry.kind === 'meeting' ? (
              <MeetingRow key={entry.item.id} item={entry.item} onDeleteMeeting={onDeleteMeeting} />
            ) : (
              <AppointmentRow
                key={entry.item.id}
                item={entry.item}
                compareceuProcessingId={compareceuProcessingId}
                onEdit={onEdit}
                onCancel={onCancel}
                onDelete={onDelete}
                onPatchAppointment={onPatchAppointment}
                onRecordPatientArrival={onRecordPatientArrival}
              />
            )
          )}
        </ul>
      )}
    </section>
  )
}

function MeetingRow({
  item,
  onDeleteMeeting,
}: {
  item: MedicalMeeting
  onDeleteMeeting: (id: string) => void
}) {
  const start = parseISO(item.starts_at)
  const end = addMinutes(start, item.duration_minutes)
  const participants = item.participants?.length ? item.participants.join(', ') : 'Sem participantes'

  return (
    <li>
      <article className="flex overflow-hidden rounded-lg border border-violet-500/30 bg-[#121214] shadow-sm ring-1 ring-white/[0.02]">
        <div className="flex w-[72px] shrink-0 flex-col items-center justify-center border-l-[4px] border-violet-400 bg-violet-950/50 px-1 py-2 text-center sm:w-[78px]">
          <span className="text-sm font-bold tabular-nums text-violet-200">{format(start, 'HH:mm')}</span>
          <span className="text-[9px] font-medium uppercase tracking-wide text-violet-300/80">até</span>
          <span className="text-[11px] font-semibold tabular-nums text-violet-200">{format(end, 'HH:mm')}</span>
          <span className="mt-1 max-w-full truncate px-0.5 text-[8px] font-bold uppercase tracking-wider text-violet-300/90">
            {weekdayChip(item.starts_at)}
          </span>
        </div>

        <div className="min-w-0 flex-1 px-2.5 py-2 sm:px-3">
          <div className="flex items-start justify-between gap-2 border-b border-slate-800/90 pb-2">
            <h4 className="text-sm font-bold leading-snug text-white">{item.title}</h4>
            <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full border border-violet-500/50 bg-violet-500/10 px-1.5 py-0.5 text-[9px] font-semibold text-violet-200">
              <Video className="h-3 w-3" />
              Reunião
            </span>
          </div>
          <p className="mt-1.5 line-clamp-2 text-[11px] text-slate-400">
            <Users className="mr-1 inline h-3 w-3 text-violet-400" aria-hidden />
            {participants}
          </p>
          {item.description ? (
            <p className="mt-1 line-clamp-2 text-[10px] text-slate-500">{item.description}</p>
          ) : null}
          <div className="mt-2 flex justify-end border-t border-slate-800/90 pt-2">
            <Button
              size="sm"
              variant="ghost"
              className="h-7 px-2 text-[11px] text-rose-400 hover:bg-rose-500/10 hover:text-rose-300"
              onClick={() => {
                if (!window.confirm(`Excluir a reunião "${item.title}"?`)) return
                void onDeleteMeeting(item.id)
              }}
            >
              <Trash2 className="mr-1 h-3 w-3" />
              Excluir
            </Button>
          </div>
        </div>
      </article>
    </li>
  )
}

function AppointmentRow({
  item,
  compareceuProcessingId,
  onEdit,
  onCancel,
  onDelete,
  onPatchAppointment,
  onRecordPatientArrival,
}: {
  item: MedicalAppointment
  compareceuProcessingId?: string | null
  onEdit: (item: MedicalAppointment) => void
  onCancel: (id: string) => void
  onDelete: (id: string) => void
  onPatchAppointment: (id: string, patch: Partial<MedicalAppointment>) => void
  onRecordPatientArrival: (item: MedicalAppointment) => void | Promise<void>
}) {
  const start = parseISO(item.starts_at)
  const end = addMinutes(start, item.duration_minutes)
  const tel = extractTelFromNotes(item.notes)
  const phoneDisplay = tel || 'Sem telefone'
  const locked = item.status === 'cancelada' || item.status === 'concluida'
  const valorConsulta = Math.max(
    0,
    Number(item.estimated_amount) || 0,
    extractValorEstimadoFromNotes(item.notes)
  )
  const compareceuBusy = compareceuProcessingId === item.id

  return (
    <li>
      <article className="flex overflow-hidden rounded-lg border border-slate-800/85 bg-[#121214] shadow-sm ring-1 ring-white/[0.03] transition hover:border-slate-700/90">
        {/* Faixa de horário — modelo mint / teal */}
        <div className="flex w-[72px] shrink-0 flex-col items-center justify-center border-l-[4px] border-emerald-400 bg-emerald-950/95 px-1 py-2 text-center sm:w-[80px]">
          <span className="text-base font-bold tabular-nums leading-none text-emerald-300 sm:text-lg">
            {format(start, 'HH:mm')}
          </span>
          <span className="mt-0.5 text-[9px] font-medium uppercase tracking-wide text-emerald-400/85">
            até {format(end, 'HH:mm')}
          </span>
          <span className="mt-1 max-w-full truncate px-0.5 text-[8px] font-bold uppercase tracking-wider text-emerald-400/95">
            {weekdayChip(item.starts_at)}
          </span>
        </div>

        <div className="min-w-0 flex-1 px-2.5 py-2 sm:px-3 sm:py-2.5">
          <div className="flex items-start justify-between gap-2 border-b border-slate-800/90 pb-2">
            <h4 className="text-sm font-bold capitalize leading-tight text-white sm:text-[0.95rem]">{item.patient_name}</h4>
            <StatusBadge status={item.status} />
          </div>

          <div className="mt-2 space-y-1 text-[11px] leading-snug">
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
              <User className="h-3 w-3 shrink-0 text-sky-400" aria-hidden />
              <span className="font-medium text-sky-300">{item.doctor_name}</span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-slate-300">
              <Stethoscope className="h-3 w-3 shrink-0 text-slate-400" aria-hidden />
              <span>{consultationTypeLabel(item)}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Phone className="h-3 w-3 shrink-0 text-slate-400" aria-hidden />
              <span className={cn(!tel && 'text-slate-500')}>{phoneDisplay}</span>
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <Banknote className="h-3 w-3 shrink-0 text-emerald-400/90" aria-hidden />
              {valorConsulta > 0 ? (
                <>
                  <span className="font-semibold tabular-nums text-emerald-300">{formatBRL(valorConsulta)}</span>
                  {item.arrival_finance_transaction_id ? (
                    <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-emerald-400">
                      Receita lançada
                    </span>
                  ) : (
                    <span className="text-[10px] text-slate-500">Compareceu → lança receita automática</span>
                  )}
                </>
              ) : (
                <span className="text-[10px] text-slate-500">
                  Sem valor cadastrado — edite a consulta para lançar no financeiro ao comparecer
                </span>
              )}
            </div>
          </div>

          {/* Atalhos — modelo com pills */}
          <div className="mt-2 flex flex-wrap items-center gap-1 border-t border-slate-800/90 pt-2">
            <button
              type="button"
              disabled={locked || compareceuBusy}
              className={cn(
                'inline-flex items-center gap-0.5 rounded-full px-2 py-1 text-[10px] font-semibold transition',
                locked || compareceuBusy
                  ? 'cursor-not-allowed opacity-35'
                  : 'bg-emerald-600 text-white shadow-sm hover:bg-emerald-500'
              )}
              onClick={() => {
                void onRecordPatientArrival(item)
              }}
            >
              {compareceuBusy ? (
                <Loader2 className="h-3 w-3 shrink-0 animate-spin" aria-hidden />
              ) : (
                <UserCheck className="h-3 w-3 shrink-0" />
              )}
              Compareceu
            </button>
            <button
              type="button"
              disabled={locked}
              className={cn(
                'inline-flex items-center gap-0.5 rounded-full border border-rose-500/65 px-2 py-1 text-[10px] font-semibold text-rose-400 transition',
                locked ? 'cursor-not-allowed opacity-35' : 'hover:bg-rose-500/10'
              )}
              onClick={() => {
                if (!window.confirm('Marcar falta (paciente não compareceu)? A consulta será cancelada.')) return
                const line = `Falta — ${format(new Date(), 'dd/MM/yyyy HH:mm')}`
                void onPatchAppointment(item.id, {
                  status: 'cancelada',
                  notes: appendNoteLinePreserveTel(item.notes, line),
                })
              }}
            >
              <UserX className="h-3 w-3 shrink-0" />
              Falta
            </button>
            <button
              type="button"
              disabled={item.status === 'concluida' || item.status === 'cancelada'}
              className={cn(
                'inline-flex items-center gap-0.5 rounded-full border border-slate-500/70 px-2 py-1 text-[10px] font-semibold text-slate-200 transition',
                item.status === 'concluida' || item.status === 'cancelada'
                  ? 'cursor-not-allowed opacity-35'
                  : 'hover:bg-slate-800'
              )}
              onClick={() => void onPatchAppointment(item.id, { status: 'concluida' })}
            >
              <CheckCircle2 className="h-3 w-3 shrink-0" />
              Concluído
            </button>
          </div>

          {/* Ações secundárias — compactas */}
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
            <button
              type="button"
              disabled={item.status === 'cancelada'}
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-medium text-slate-200 transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-35"
              onClick={() => {
                if (!window.confirm('Marcar esta consulta como cancelada?')) return
                void onCancel(item.id)
              }}
            >
              <XCircle className="h-3.5 w-3.5" />
              Cancelar
            </button>
            <button
              type="button"
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-medium text-slate-200 transition hover:bg-slate-800"
              onClick={() => onEdit(item)}
            >
              <Pencil className="h-3.5 w-3.5" />
              Editar
            </button>
            <button
              type="button"
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-medium text-rose-400 transition hover:bg-rose-500/10"
              onClick={() => {
                if (!window.confirm('Excluir esta consulta permanentemente?')) return
                void onDelete(item.id)
              }}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Excluir
            </button>
          </div>
        </div>
      </article>
    </li>
  )
}
