import { Plus } from 'lucide-react'

import { Button } from '@/components/ui/button'

export function AgendaHeader({
  onNewAppointment,
  onNewMeeting,
}: {
  onNewAppointment: () => void
  onNewMeeting: () => void
}) {
  return (
    <header className="rounded-2xl border border-border bg-card/80 p-4 shadow-sm md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold text-foreground">Agenda Médica</h1>
          <p className="text-sm text-muted-foreground">Sistema premium de agendamento clínico.</p>
        </div>
        <div className="flex gap-2">
          <Button onClick={onNewAppointment} className="bg-primary text-primary-foreground hover:bg-primary/90">
            <Plus className="mr-1 h-4 w-4" />
            Nova Consulta
          </Button>
          <Button onClick={onNewMeeting} variant="outline" className="border-border bg-background">
            <Plus className="mr-1 h-4 w-4" />
            Nova Reunião
          </Button>
        </div>
      </div>
    </header>
  )
}
