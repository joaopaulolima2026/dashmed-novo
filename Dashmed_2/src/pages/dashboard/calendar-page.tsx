import { useMemo, useState } from 'react'

import { AgendaCalendar } from '@/components/agenda/agenda-calendar'
import { AgendaDayNavigator } from '@/components/agenda/agenda-day-navigator'
import { AgendaFiltersBar } from '@/components/agenda/agenda-filters'
import { AgendaHeader } from '@/components/agenda/agenda-header'
import { AgendaMetrics } from '@/components/agenda/agenda-metrics'
import { AppointmentModal } from '@/components/agenda/appointment-modal'
import { CompareceuFinanceModal } from '@/components/agenda/compareceu-finance-modal'
import { DayAppointmentsPanel } from '@/components/agenda/day-appointments-panel'
import { MeetingModal } from '@/components/agenda/meeting-modal'
import { useMedicalAgenda } from '@/hooks/use-medical-agenda'
import { useActiveWorkspace } from '@/hooks/use-workspaces'
import type { MedicalAppointment } from '@/types/agenda'

export function CalendarPage() {
  const workspace = useActiveWorkspace()
  const workspaceId = workspace?.id
  const [openAppointmentModal, setOpenAppointmentModal] = useState(false)
  const [editingAppointment, setEditingAppointment] = useState<MedicalAppointment | null>(null)
  const [openMeetingModal, setOpenMeetingModal] = useState(false)
  const {
    data,
    loading,
    error,
    notice,
    operationError,
    filters,
    setFilters,
    selectedDate,
    setSelectedDate,
    filteredAppointments,
    selectedDayAppointments,
    selectedDayMeetings,
    metrics,
    createNewMeeting,
    submitAppointment,
    cancelAppointment,
    removeAppointment,
    removeMeeting,
    recordPatientArrival,
    patchAppointment,
    compareceuProcessingId,
    compareceuTarget,
    confirmCompareceuPayment,
    cancelCompareceuPayment,
  } = useMedicalAgenda(workspaceId)

  const doctors = useMemo(
    () => Array.from(new Set((data?.appointments ?? []).map((item) => item.doctor_name))),
    [data?.appointments]
  )
  const patients = useMemo(
    () => Array.from(new Set((data?.appointments ?? []).map((item) => item.patient_name))),
    [data?.appointments]
  )

  const appointmentModalOpen = openAppointmentModal || editingAppointment !== null

  function closeAppointmentModal() {
    setOpenAppointmentModal(false)
    setEditingAppointment(null)
  }

  if (!workspaceId) {
    return (
      <div className="p-6 text-sm text-muted-foreground">
        Selecione um workspace para acessar a agenda médica.
      </div>
    )
  }

  return (
    <div className="min-h-full bg-background p-4 text-foreground md:p-6 lg:p-8">
      <div className="mx-auto max-w-[1400px] space-y-4">
        <AgendaHeader
          onNewAppointment={() => {
            setEditingAppointment(null)
            setOpenAppointmentModal(true)
          }}
          onNewMeeting={() => setOpenMeetingModal(true)}
        />

        {notice && (
          <div className="rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-800 dark:text-emerald-300">
            {notice}
          </div>
        )}
        {operationError && (
          <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-800 dark:text-amber-200">
            {operationError}
          </div>
        )}
        {error && (
          <div className="rounded-lg border border-destructive/35 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </div>
        )}

        <AgendaMetrics metrics={metrics} />

        <AgendaFiltersBar
          filters={filters}
          doctors={doctors}
          patients={patients}
          onChange={(patch) => setFilters((prev) => ({ ...prev, ...patch }))}
        />

        {filters.viewMode === 'monthly' ? (
          <section className="grid gap-4 xl:grid-cols-[340px_1fr]">
            <AgendaCalendar
              selectedDate={selectedDate}
              appointments={filteredAppointments}
              meetings={data?.meetings ?? []}
              onSelectDate={setSelectedDate}
            />
            <DayAppointmentsPanel
              appointments={selectedDayAppointments}
              meetings={selectedDayMeetings}
              date={selectedDate}
              loading={loading}
              compareceuProcessingId={compareceuProcessingId}
              onEdit={(item) => setEditingAppointment(item)}
              onCancel={cancelAppointment}
              onDelete={removeAppointment}
              onDeleteMeeting={removeMeeting}
              onPatchAppointment={patchAppointment}
              onRecordPatientArrival={recordPatientArrival}
            />
          </section>
        ) : (
          <div className="space-y-4">
            <AgendaDayNavigator selectedDate={selectedDate} onSelectDate={setSelectedDate} />
            <DayAppointmentsPanel
              appointments={selectedDayAppointments}
              meetings={selectedDayMeetings}
              date={selectedDate}
              loading={loading}
              compareceuProcessingId={compareceuProcessingId}
              onEdit={(item) => setEditingAppointment(item)}
              onCancel={cancelAppointment}
              onDelete={removeAppointment}
              onDeleteMeeting={removeMeeting}
              onPatchAppointment={patchAppointment}
              onRecordPatientArrival={recordPatientArrival}
            />
          </div>
        )}
      </div>

      <AppointmentModal
        open={appointmentModalOpen}
        editingAppointment={editingAppointment}
        onClose={closeAppointmentModal}
        onSubmit={submitAppointment}
      />
      <MeetingModal
        open={openMeetingModal}
        onClose={() => setOpenMeetingModal(false)}
        onSubmit={async (payload) => {
          await createNewMeeting({
            workspace_id: workspaceId,
            ...payload,
            description: payload.description || null,
            created_by: null,
          })
        }}
      />
      <CompareceuFinanceModal
        open={compareceuTarget !== null}
        appointment={compareceuTarget}
        busy={compareceuProcessingId !== null}
        onClose={cancelCompareceuPayment}
        onConfirm={confirmCompareceuPayment}
      />
    </div>
  )
}
