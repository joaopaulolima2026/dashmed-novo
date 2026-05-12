import { format, parseISO } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { CalendarIcon, X } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'

import { Button } from '@/components/ui/button'
import { formatBRL, parseBRLInput } from '@/lib/brl'
import {
  buildAppointmentNotesForPersist,
  extractTelFromNotes,
  extractValorEstimadoFromNotes,
  stripTelFromNotes,
  stripValorEstimadoFromNotes,
} from '@/lib/agenda-notes'
import { cn } from '@/lib/utils'
import type {
  AppointmentFormPayload,
  AppointmentStatus,
  AppointmentType,
  DepositOption,
  MedicalAppointment,
  PaymentStatus,
} from '@/types/agenda'

const FIELD_BASE =
  'w-full rounded-lg border border-slate-700 bg-[#141418] px-3 py-2 text-sm text-white placeholder:text-slate-500 outline-none transition focus:border-sky-500/70 focus:ring-1 focus:ring-sky-500/25 [color-scheme:dark]'

type ConsultationUiKind = 'primeira_consulta' | AppointmentType

const CONSULTATION_KIND_LABELS: Record<ConsultationUiKind, string> = {
  primeira_consulta: 'Primeira Consulta',
  consulta: 'Consulta',
  retorno: 'Retorno',
  exame: 'Exame',
  avaliacao: 'Avaliação',
}

const DURATION_CHOICES: Array<{ label: string; minutes: number }> = [
  { label: '30 minutos', minutes: 30 },
  { label: '45 minutos', minutes: 45 },
  { label: '1 hora', minutes: 60 },
  { label: '1 hora e 30 minutos', minutes: 90 },
  { label: '2 horas', minutes: 120 },
]

function kindFromAppointment(a: MedicalAppointment): ConsultationUiKind {
  if (a.appointment_type === 'consulta' && a.is_first_visit) return 'primeira_consulta'
  return a.appointment_type
}

function payloadFieldsFromKind(
  kind: ConsultationUiKind
): Pick<AppointmentFormPayload, 'appointment_type' | 'is_first_visit'> {
  if (kind === 'primeira_consulta') return { appointment_type: 'consulta', is_first_visit: true }
  if (kind === 'consulta') return { appointment_type: 'consulta', is_first_visit: false }
  return { appointment_type: kind, is_first_visit: false }
}

function FormField({
  label,
  required,
  className,
  children,
}: {
  label: string
  required?: boolean
  className?: string
  children: ReactNode
}) {
  return (
    <div className={cn('flex flex-col gap-1', className)}>
      <span className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
        {label}
        {required ? <span className="text-rose-400"> *</span> : null}
      </span>
      {children}
    </div>
  )
}

function emptyForm() {
  return {
    patient_name: '',
    doctor_name: '',
    date: '',
    time: '',
    duration_minutes: 60,
    consultation_kind: 'consulta' as ConsultationUiKind,
    status: 'agendada' as AppointmentStatus,
    payment_status: 'pendente' as PaymentStatus,
    patient_phone: '',
    observations: '',
    internal_notes: '',
    title: 'Consulta',
    estimated_display: formatBRL(0),
    discount_display: formatBRL(0),
    deposit_display: formatBRL(0),
    deposit_option: 'none' as DepositOption,
  }
}

export function AppointmentModal({
  open,
  onClose,
  onSubmit,
  editingAppointment,
}: {
  open: boolean
  onClose: () => void
  onSubmit: (payload: AppointmentFormPayload, appointmentId?: string) => Promise<void>
  editingAppointment?: MedicalAppointment | null
}) {
  const [form, setForm] = useState(emptyForm)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) {
      setError(null)
      return
    }
    if (editingAppointment) {
      const start = parseISO(editingAppointment.starts_at)
      const rawNotes = editingAppointment.notes ?? ''
      const valorPersistido = Math.max(
        Number(editingAppointment.estimated_amount) || 0,
        extractValorEstimadoFromNotes(rawNotes)
      )
      setForm({
        patient_name: editingAppointment.patient_name,
        doctor_name: editingAppointment.doctor_name,
        date: format(start, 'yyyy-MM-dd'),
        time: format(start, 'HH:mm'),
        duration_minutes: editingAppointment.duration_minutes,
        consultation_kind: kindFromAppointment(editingAppointment),
        status: editingAppointment.status,
        payment_status: editingAppointment.payment_status,
        patient_phone: extractTelFromNotes(rawNotes),
        observations: stripValorEstimadoFromNotes(stripTelFromNotes(rawNotes)),
        internal_notes: editingAppointment.internal_notes ?? '',
        title: editingAppointment.title || 'Consulta',
        estimated_display: formatBRL(valorPersistido),
        discount_display: formatBRL(Number(editingAppointment.discount_amount) || 0),
        deposit_display: formatBRL(editingAppointment.deposit_amount),
        deposit_option: editingAppointment.deposit_option,
      })
    } else {
      setForm(emptyForm())
    }
  }, [open, editingAppointment])

  if (!open) return null

  const isEdit = Boolean(editingAppointment)

  function buildPayload(): AppointmentFormPayload {
    const { appointment_type, is_first_visit } = payloadFieldsFromKind(form.consultation_kind)
    const estimated_amount = parseBRLInput(form.estimated_display)
    const discount_amount = Math.max(0, parseBRLInput(form.discount_display))
    const deposit_amount = form.deposit_option === 'paid' ? parseBRLInput(form.deposit_display) : 0
    const mergedNotes = buildAppointmentNotesForPersist(form.patient_phone, form.observations, estimated_amount)
    return {
      patient_name: form.patient_name.trim(),
      doctor_name: form.doctor_name.trim(),
      starts_at: new Date(`${form.date}T${form.time}:00`).toISOString(),
      duration_minutes: form.duration_minutes,
      appointment_type,
      status: form.status,
      payment_status: form.payment_status,
      notes: mergedNotes,
      title: form.title.trim() || 'Consulta',
      internal_notes: form.internal_notes.trim(),
      estimated_amount,
      deposit_amount,
      deposit_option: form.deposit_option,
      is_first_visit,
      discount_amount,
    }
  }

  const durationLabel =
    DURATION_CHOICES.find((d) => d.minutes === form.duration_minutes)?.label ?? `${form.duration_minutes} min`

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm md:p-6">
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col rounded-2xl border border-slate-800 bg-[#0a0a0c] shadow-2xl ring-1 ring-white/[0.04]">
        <header className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-800/90 px-4 pb-3 pt-4 md:px-5 md:pt-5">
          <div>
            <h3 className="text-lg font-semibold tracking-tight text-white md:text-xl">
              {isEdit ? 'Editar Consulta' : 'Nova consulta'}
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              {form.date
                ? format(parseISO(`${form.date}T12:00:00`), "EEEE, d 'de' MMMM yyyy", { locale: ptBR })
                : 'Defina data e horário'}
            </p>
          </div>
          <button
            type="button"
            aria-label="Fechar"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
            onClick={onClose}
          >
            <X className="h-5 w-5" />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4 pt-4 md:px-5 md:pb-5 md:pt-5">
          <div className="grid gap-3 md:grid-cols-2 md:gap-3.5">
            <FormField label="Paciente" required className="md:col-span-2">
              <input
                className={FIELD_BASE}
                placeholder="Nome do paciente"
                value={form.patient_name}
                onChange={(e) => setForm((p) => ({ ...p, patient_name: e.target.value }))}
              />
            </FormField>

            <FormField label="Médico / Profissional" required className="md:col-span-2">
              <input
                className={FIELD_BASE}
                placeholder="Dr(a). nome"
                value={form.doctor_name}
                onChange={(e) => setForm((p) => ({ ...p, doctor_name: e.target.value }))}
              />
            </FormField>

            <FormField label="Telefone (opcional)" className="md:col-span-2">
              <input
                className={FIELD_BASE}
                placeholder="WhatsApp / celular"
                value={form.patient_phone}
                onChange={(e) => setForm((p) => ({ ...p, patient_phone: e.target.value }))}
              />
            </FormField>

            <FormField label="Tipo de Consulta">
              <select
                value={form.consultation_kind}
                onChange={(e) =>
                  setForm((p) => ({ ...p, consultation_kind: e.target.value as ConsultationUiKind }))
                }
                className={FIELD_BASE}
              >
                {(Object.keys(CONSULTATION_KIND_LABELS) as ConsultationUiKind[]).map((k) => (
                  <option key={k} value={k}>
                    {CONSULTATION_KIND_LABELS[k]}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="Status">
              <select
                value={form.status}
                onChange={(e) => setForm((p) => ({ ...p, status: e.target.value as AppointmentStatus }))}
                className={FIELD_BASE}
              >
                <option value="agendada">Agendada</option>
                <option value="concluida">Concluída</option>
                <option value="cancelada">Cancelada</option>
              </select>
            </FormField>

            <FormField label="Título" className="md:col-span-2">
              <input
                className={FIELD_BASE}
                placeholder="Consulta"
                value={form.title}
                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
              />
            </FormField>

            <FormField label="Data" required>
              <div className="relative">
                <CalendarIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <input
                  type="date"
                  className={cn(FIELD_BASE, 'pl-9')}
                  value={form.date}
                  onChange={(e) => setForm((p) => ({ ...p, date: e.target.value }))}
                />
              </div>
            </FormField>

            <FormField label="Horário" required>
              <input
                type="time"
                className={FIELD_BASE}
                value={form.time}
                onChange={(e) => setForm((p) => ({ ...p, time: e.target.value }))}
              />
            </FormField>

            <FormField label={`Duração (${durationLabel})`}>
              <select
                value={form.duration_minutes}
                onChange={(e) => setForm((p) => ({ ...p, duration_minutes: Number(e.target.value) }))}
                className={FIELD_BASE}
              >
                {DURATION_CHOICES.map((d) => (
                  <option key={d.minutes} value={d.minutes}>
                    {d.label}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="Observações" className="md:col-span-2">
              <textarea
                value={form.observations}
                onChange={(e) => setForm((p) => ({ ...p, observations: e.target.value }))}
                placeholder="Observações da consulta..."
                rows={3}
                className={cn(FIELD_BASE, 'min-h-[4.5rem] resize-y')}
              />
            </FormField>

            <FormField label="Notas internas" className="md:col-span-2">
              <textarea
                value={form.internal_notes}
                onChange={(e) => setForm((p) => ({ ...p, internal_notes: e.target.value }))}
                placeholder="Notas privadas (não visíveis ao paciente)..."
                rows={3}
                className={cn(FIELD_BASE, 'min-h-[4.5rem] resize-y')}
              />
            </FormField>

            <FormField label="Valor estimado">
              <input
                className={FIELD_BASE}
                inputMode="decimal"
                placeholder="R$ 0,00"
                value={form.estimated_display}
                onChange={(e) => setForm((p) => ({ ...p, estimated_display: e.target.value }))}
                onBlur={() =>
                  setForm((p) => ({
                    ...p,
                    estimated_display: formatBRL(parseBRLInput(p.estimated_display)),
                  }))
                }
              />
            </FormField>

            <FormField label="Desconto">
              <input
                className={FIELD_BASE}
                inputMode="decimal"
                placeholder="R$ 0,00"
                value={form.discount_display}
                onChange={(e) => setForm((p) => ({ ...p, discount_display: e.target.value }))}
                onBlur={() =>
                  setForm((p) => ({
                    ...p,
                    discount_display: formatBRL(Math.max(0, parseBRLInput(p.discount_display))),
                  }))
                }
              />
            </FormField>

            <FormField label="Status de pagamento">
              <select
                value={form.payment_status}
                onChange={(e) =>
                  setForm((p) => ({ ...p, payment_status: e.target.value as PaymentStatus }))
                }
                className={FIELD_BASE}
              >
                <option value="pendente">Pendente</option>
                <option value="parcial">Parcial</option>
                <option value="pago">Pago</option>
              </select>
            </FormField>

            <div className="md:col-span-2">
              <div className="rounded-xl border border-amber-900/45 bg-gradient-to-br from-amber-950/55 via-[#1a1210] to-[#0f0f12] p-3 shadow-inner md:p-4">
                <h4 className="text-sm font-semibold tracking-wide text-amber-400/95">Sinal (Entrada)</h4>
                <div className="mt-3 grid gap-3 md:grid-cols-2">
                  <FormField label="Valor do sinal">
                    <input
                      className={cn(FIELD_BASE, form.deposit_option !== 'paid' && 'opacity-50')}
                      inputMode="decimal"
                      placeholder="R$ 0,00"
                      disabled={form.deposit_option !== 'paid'}
                      value={form.deposit_display}
                      onChange={(e) => setForm((p) => ({ ...p, deposit_display: e.target.value }))}
                      onBlur={() =>
                        setForm((p) => ({
                          ...p,
                          deposit_display: formatBRL(parseBRLInput(p.deposit_display)),
                        }))
                      }
                    />
                  </FormField>
                  <div className="flex flex-col gap-2 md:justify-end md:pt-5">
                    <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-800 bg-[#141418]/80 px-3 py-2 text-sm text-slate-200 transition hover:border-sky-600/40">
                      <input
                        type="radio"
                        name="deposit_opt"
                        className="h-4 w-4 accent-sky-500"
                        checked={form.deposit_option === 'paid'}
                        onChange={() => setForm((p) => ({ ...p, deposit_option: 'paid' }))}
                      />
                      Sinal já foi pago
                    </label>
                    <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-800 bg-[#141418]/80 px-3 py-2 text-sm text-slate-200 transition hover:border-slate-600">
                      <input
                        type="radio"
                        name="deposit_opt"
                        className="h-4 w-4 accent-sky-500"
                        checked={form.deposit_option === 'none'}
                        onChange={() =>
                          setForm((p) => ({
                            ...p,
                            deposit_option: 'none',
                            deposit_display: formatBRL(0),
                          }))
                        }
                      />
                      Não tem sinal
                    </label>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {error ? <p className="mt-3 text-xs text-rose-400">{error}</p> : null}

          <div className="mt-5 flex flex-wrap justify-end gap-2 border-t border-slate-800/80 pt-4">
            <Button
              type="button"
              variant="ghost"
              onClick={onClose}
              className="text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              Fechar
            </Button>
            <Button
              type="button"
              disabled={saving}
              className="bg-sky-600 font-medium text-white hover:bg-sky-500"
              onClick={async () => {
                if (!form.patient_name.trim() || !form.doctor_name.trim() || !form.date || !form.time) {
                  setError('Preencha paciente, médico, data e horário.')
                  return
                }
                setError(null)
                setSaving(true)
                try {
                  await onSubmit(buildPayload(), editingAppointment?.id)
                  onClose()
                } catch (e) {
                  const fallback = isEdit
                    ? 'Não foi possível salvar as alterações.'
                    : 'Não foi possível criar a consulta.'
                  setError(e instanceof Error && e.message ? e.message : fallback)
                } finally {
                  setSaving(false)
                }
              }}
            >
              {saving ? 'Salvando…' : isEdit ? 'Salvar alterações' : 'Salvar consulta'}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
