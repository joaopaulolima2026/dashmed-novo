import { format, isSameDay, parseISO } from 'date-fns'
import { useCallback, useEffect, useMemo, useState } from 'react'

import { collectibleAmountOnAttendance, ensureArrivalFinanceTransaction, nextPaymentStatusAfterCompareceu } from '@/lib/agenda-arrival-finance'
import { appendNoteLinePreserveTel, extractTelFromNotes } from '@/lib/agenda-notes'
import { findOrCreateClientFromAppointment } from '@/services/client-service'
import { syncFromGoogle } from '@/lib/calendar-sync'
import { supabase } from '@/lib/supabase'
import {
  createAppointment,
  createMeeting,
  deleteAppointment,
  deleteMeeting,
  getAgendaDashboard,
  getAppointment,
  updateAppointment,
} from '@/services/agenda-service'
import type {
  AgendaDashboardData,
  AgendaFilters,
  AppointmentFormPayload,
  MedicalAppointment,
  MedicalMeeting,
} from '@/types/agenda'

const INITIAL_FILTERS: AgendaFilters = {
  doctor: 'all',
  patient: 'all',
  appointmentType: 'all',
  status: 'all',
  payment: 'all',
  viewMode: 'monthly',
}

export function useMedicalAgenda(workspaceId: string | undefined) {
  const [data, setData] = useState<AgendaDashboardData | null>(null)
  const [filters, setFilters] = useState<AgendaFilters>(INITIAL_FILTERS)
  const [selectedDate, setSelectedDate] = useState(new Date())
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [operationError, setOperationError] = useState<string | null>(null)
  const [compareceuProcessingId, setCompareceuProcessingId] = useState<string | null>(null)
  const [compareceuTarget, setCompareceuTarget] = useState<MedicalAppointment | null>(null)

  const refresh = useCallback(async () => {
    if (!workspaceId) return
    setLoading(true)
    setError(null)
    setOperationError(null)
    try {
      const payload = await getAgendaDashboard(workspaceId)
      setData(payload)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar agenda.')
    } finally {
      setLoading(false)
    }
  }, [workspaceId])

  useEffect(() => {
    refresh()
  }, [refresh])

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(null), 2800)
    return () => window.clearTimeout(timer)
  }, [notice])

  useEffect(() => {
    if (!operationError) return
    const timer = window.setTimeout(() => setOperationError(null), 5200)
    return () => window.clearTimeout(timer)
  }, [operationError])

  const filteredAppointments = useMemo(() => {
    const items = data?.appointments ?? []
    return items.filter((item) => {
      if (filters.doctor !== 'all' && item.doctor_name !== filters.doctor) return false
      if (filters.patient !== 'all' && item.patient_name !== filters.patient) return false
      if (filters.appointmentType !== 'all' && item.appointment_type !== filters.appointmentType) return false
      if (filters.status !== 'all' && item.status !== filters.status) return false
      if (filters.payment !== 'all' && item.payment_status !== filters.payment) return false
      return true
    })
  }, [data?.appointments, filters])

  const selectedDayAppointments = useMemo(
    () => filteredAppointments.filter((item) => isSameDay(parseISO(item.starts_at), selectedDate)),
    [filteredAppointments, selectedDate]
  )

  const selectedDayMeetings = useMemo(
    () => (data?.meetings ?? []).filter((m) => isSameDay(parseISO(m.starts_at), selectedDate)),
    [data?.meetings, selectedDate]
  )

  const metrics = useMemo(() => {
    const appointments = filteredAppointments
    const onSelectedDay = appointments.filter((a) => isSameDay(parseISO(a.starts_at), selectedDate))
    return {
      consultas: appointments.length,
      agendadas: appointments.filter((a) => a.status === 'agendada').length,
      concluidas: appointments.filter((a) => a.status === 'concluida').length,
      pacientesNoDia: new Set(onSelectedDay.map((a) => a.patient_name)).size,
      reunioesNoDia: selectedDayMeetings.length,
    }
  }, [filteredAppointments, selectedDate, selectedDayMeetings])

  const createNewMeeting = useCallback(
    async (payload: Omit<MedicalMeeting, 'id' | 'created_at' | 'updated_at'>) => {
      await createMeeting(payload)
      setNotice('Reunião criada com sucesso.')
      await refresh()
    },
    [refresh]
  )

  const submitAppointment = useCallback(
    async (payload: AppointmentFormPayload, appointmentId?: string) => {
      if (!workspaceId) return
      const extras = {
        title: payload.title.trim() || 'Consulta',
        internal_notes: payload.internal_notes.trim() || null,
        estimated_amount: payload.estimated_amount,
        deposit_amount: payload.deposit_amount,
        deposit_option: payload.deposit_option,
        is_first_visit: payload.is_first_visit,
        discount_amount: payload.discount_amount,
      }
      if (appointmentId) {
        await updateAppointment(workspaceId, appointmentId, {
          patient_name: payload.patient_name,
          doctor_name: payload.doctor_name,
          starts_at: payload.starts_at,
          duration_minutes: payload.duration_minutes,
          appointment_type: payload.appointment_type,
          status: payload.status,
          payment_status: payload.payment_status,
          notes: payload.notes,
          ...extras,
        })
        setNotice('Consulta atualizada.')
      } else {
        await createAppointment({
          workspace_id: workspaceId,
          patient_name: payload.patient_name,
          doctor_name: payload.doctor_name,
          starts_at: payload.starts_at,
          duration_minutes: payload.duration_minutes,
          appointment_type: payload.appointment_type,
          status: payload.status,
          payment_status: payload.payment_status,
          notes: payload.notes,
          ...extras,
          arrival_finance_transaction_id: null,
          attended_at: null,
          created_by: null,
        })

        try {
          const phone = extractTelFromNotes(payload.notes)
          const {
            data: { user },
          } = await supabase.auth.getUser()
          await findOrCreateClientFromAppointment({
            workspaceId,
            patientName: payload.patient_name,
            phone: phone || null,
            doctorName: payload.doctor_name || null,
            amount: 0,
            isFirstVisit: payload.is_first_visit,
            appointmentDate: payload.starts_at,
            userId: user?.id ?? null,
          })
        } catch {
          /* cliente não bloqueia criação da consulta */
        }

        setNotice('Consulta criada com sucesso.')
      }
      await refresh()
    },
    [refresh, workspaceId]
  )

  /** Abre o fluxo com confirmação (e lançamento no Financeiro quando aplicável). */
  const recordPatientArrival = useCallback((item: MedicalAppointment) => {
    setCompareceuTarget(item)
  }, [])

  const cancelCompareceuPayment = useCallback(() => {
    if (compareceuProcessingId) return
    setCompareceuTarget(null)
  }, [compareceuProcessingId])

  const confirmCompareceuPayment = useCallback(
    async (userSaysPaid: boolean) => {
      if (!workspaceId || !compareceuTarget) return
      setCompareceuProcessingId(compareceuTarget.id)
      setOperationError(null)
      try {
        const fresh = (await getAppointment(workspaceId, compareceuTarget.id)) ?? compareceuTarget
        const line = `Compareceu — ${format(new Date(), 'dd/MM/yyyy HH:mm')}`
        let notes = fresh.notes ?? ''
        if (!/Compareceu —/i.test(notes)) {
          notes = appendNoteLinePreserveTel(notes, line)
        }

        const {
          data: { user },
        } = await supabase.auth.getUser()

        const outcome = await ensureArrivalFinanceTransaction({
          workspaceId,
          appointment: fresh,
          userConfirmedPaid: userSaysPaid,
          createdByUserId: user?.id ?? null,
        })

        const payment_status = nextPaymentStatusAfterCompareceu(fresh.payment_status, userSaysPaid)

        await updateAppointment(workspaceId, fresh.id, {
          notes,
          status: 'concluida',
          attended_at: fresh.attended_at ?? new Date().toISOString(),
          payment_status,
          ...(outcome.transactionId ? { arrival_finance_transaction_id: outcome.transactionId } : {}),
        })

        try {
          const amount = collectibleAmountOnAttendance(fresh)
          const phone = extractTelFromNotes(fresh.notes)
          await findOrCreateClientFromAppointment({
            workspaceId,
            patientName: fresh.patient_name,
            phone: phone || null,
            doctorName: fresh.doctor_name || null,
            amount: userSaysPaid ? amount : 0,
            isFirstVisit: fresh.is_first_visit,
            appointmentDate: fresh.starts_at,
            userId: user?.id ?? null,
          })
        } catch {
          /* cliente não bloqueia o fluxo */
        }

        if (outcome.warning) {
          setOperationError(outcome.warning)
        }

        let msg = 'Comparecimento registrado.'
        if (outcome.transactionId) {
          msg = 'Comparecimento registrado. Receita lançada no Financeiro.'
        } else if (!outcome.warning && outcome.skipReason === 'no_amount') {
          msg =
            'Comparecimento registrado sem lançamento: valor líquido da consulta é zero. Defina valor estimado (e desconto/sinal, se houver) na edição da consulta.'
        } else if (!outcome.warning && outcome.skipReason === 'not_marked_as_paid') {
          msg =
            'Comparecimento registrado. Nenhum valor lançado no Financeiro porque o pagamento continua pendente.'
        }
        setNotice(msg)

        setCompareceuTarget(null)
        await refresh()
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'Não foi possível registrar o comparecimento ou o lançamento financeiro.'
        setOperationError(message)
      } finally {
        setCompareceuProcessingId(null)
      }
    },
    [compareceuTarget, refresh, workspaceId]
  )

  const cancelAppointment = useCallback(
    async (id: string) => {
      if (!workspaceId) return
      try {
        await updateAppointment(workspaceId, id, { status: 'cancelada' })
        setNotice('Consulta cancelada.')
        await refresh()
      } catch {
        setOperationError('Não foi possível cancelar a consulta.')
      }
    },
    [refresh, workspaceId]
  )

  const patchAppointment = useCallback(
    async (id: string, patch: Partial<MedicalAppointment>) => {
      if (!workspaceId) return
      try {
        await updateAppointment(workspaceId, id, patch)
        setNotice('Consulta atualizada.')
        await refresh()
      } catch {
        setOperationError('Não foi possível atualizar a consulta.')
      }
    },
    [refresh, workspaceId]
  )

  const removeAppointment = useCallback(
    async (id: string) => {
      if (!workspaceId) return
      try {
        await deleteAppointment(workspaceId, id)
        setNotice('Consulta excluída.')
        await refresh()
      } catch {
        setOperationError('Não foi possível excluir a consulta.')
      }
    },
    [refresh, workspaceId]
  )

  const removeMeeting = useCallback(
    async (id: string) => {
      if (!workspaceId) return
      try {
        await deleteMeeting(workspaceId, id)
        setNotice('Reunião excluída.')
        await refresh()
      } catch {
        setOperationError('Não foi possível excluir a reunião.')
      }
    },
    [refresh, workspaceId]
  )

  useEffect(() => {
    if (!workspaceId) return
    let cancelled = false

    async function pollOnce() {
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) return
      const { data: integ } = await supabase
        .from('calendar_integrations')
        .select('access_token, google_calendar_id')
        .eq('workspace_id', workspaceId!)
        .eq('user_id', user.id)
        .eq('provider', 'google')
        .maybeSingle()
      if (!integ || cancelled) return
      const i = integ as { access_token: string; google_calendar_id: string }
      const report = await syncFromGoogle({
        workspaceId: workspaceId!,
        accessToken: i.access_token,
        calendarId: i.google_calendar_id,
        daysBack: 7,
        daysForward: 60,
      })
      if (cancelled) return
      if (report.created > 0 || report.removed > 0) {
        await refresh()
      }
    }

    void pollOnce()
    const id = window.setInterval(() => void pollOnce(), 60_000)
    return () => {
      cancelled = true
      window.clearInterval(id)
    }
  }, [workspaceId, refresh])

  return {
    data,
    loading,
    error,
    notice,
    filters,
    setFilters,
    selectedDate,
    setSelectedDate,
    filteredAppointments,
    selectedDayAppointments,
    selectedDayMeetings,
    metrics,
    operationError,
    compareceuProcessingId,
    compareceuTarget,
    createNewMeeting,
    submitAppointment,
    recordPatientArrival,
    confirmCompareceuPayment,
    cancelCompareceuPayment,
    cancelAppointment,
    patchAppointment,
    removeAppointment,
    removeMeeting,
    refresh,
  }
}
