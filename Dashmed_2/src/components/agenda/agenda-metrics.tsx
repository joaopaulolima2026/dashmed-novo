import { CheckCircle2, Clock3, Stethoscope, Users2, Video } from 'lucide-react'

import { Card, CardContent } from '@/components/ui/card'
import { cn } from '@/lib/utils'

export function AgendaMetrics({
  metrics,
}: {
  metrics: {
    consultas: number
    agendadas: number
    concluidas: number
    pacientesNoDia: number
    reunioesNoDia: number
  }
}) {
  const cards = [
    {
      label: 'Consultas',
      value: metrics.consultas,
      description: 'Total filtrado',
      icon: Stethoscope,
      glow: 'shadow-[inset_3px_0_0_0_#2563eb]',
    },
    {
      label: 'Agendadas',
      value: metrics.agendadas,
      description: 'Pendentes',
      icon: Clock3,
      glow: 'shadow-[inset_3px_0_0_0_#3b82f6]',
    },
    {
      label: 'Concluídas',
      value: metrics.concluidas,
      description: 'Finalizadas',
      icon: CheckCircle2,
      glow: 'shadow-[inset_3px_0_0_0_#10b981]',
    },
    {
      label: 'Pac. no dia',
      value: metrics.pacientesNoDia,
      description: 'Pacientes únicos no dia',
      icon: Users2,
      glow: 'shadow-[inset_3px_0_0_0_#f59e0b]',
    },
    {
      label: 'Reuniões',
      value: metrics.reunioesNoDia,
      description: 'No dia selecionado',
      icon: Video,
      glow: 'shadow-[inset_3px_0_0_0_#a855f7]',
    },
  ]

  return (
    <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-5">
      {cards.map((card) => (
        <Card
          key={card.label}
          className={cn(
            'border-border bg-card transition hover:-translate-y-0.5 hover:border-primary/30',
            card.glow
          )}
        >
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">{card.label}</p>
              <card.icon className="h-4 w-4 text-muted-foreground" />
            </div>
            <p className="mt-2 text-3xl font-semibold text-foreground">{card.value}</p>
            <p className="text-xs text-muted-foreground">{card.description}</p>
          </CardContent>
        </Card>
      ))}
    </section>
  )
}
