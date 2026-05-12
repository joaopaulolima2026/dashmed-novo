import { AlertTriangle, Clock4, Stethoscope, Wallet } from 'lucide-react'

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import type { DashboardInsight } from '@/types/clinic-dashboard'

export function DayView({
  metrics,
  insights,
  appointmentsNow,
}: {
  metrics: {
    consultasHoje: number
    concluidas: number
    faltas: number
    cancelamentos: number
    faturamentoDia: number
    lucroEstimado: number
    pacientesNovos: number
    taxaComparecimento: number
  }
  insights: DashboardInsight[]
  appointmentsNow: Array<{ horario: string; paciente: string; medico: string; status: string }>
}) {
  const cards = [
    ['Consultas hoje', metrics.consultasHoje],
    ['Concluídas', metrics.concluidas],
    ['Faltas', metrics.faltas],
    ['Cancelamentos', metrics.cancelamentos],
    ['Faturamento do dia', `R$ ${metrics.faturamentoDia.toLocaleString('pt-BR')}`],
    ['Lucro estimado', `R$ ${metrics.lucroEstimado.toLocaleString('pt-BR')}`],
    ['Pacientes novos', metrics.pacientesNovos],
    ['Taxa de comparecimento', `${metrics.taxaComparecimento.toFixed(1)}%`],
  ]

  return (
    <div className="space-y-4">
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map(([label, value]) => (
          <Card key={String(label)} className="border-border bg-card">
            <CardContent className="p-4">
              <p className="text-xs uppercase text-muted-foreground">{label}</p>
              <p className="mt-2 text-2xl font-semibold text-foreground">{value}</p>
            </CardContent>
          </Card>
        ))}
      </section>

      <section className="grid gap-4 xl:grid-cols-3">
        <Card className="border-border bg-card xl:col-span-2">
          <CardHeader>
            <CardTitle className="text-base text-foreground">Agenda Rápida</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {appointmentsNow.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border bg-muted/20 p-6 text-center text-sm text-muted-foreground">
                Nenhuma consulta nas próximas horas.
              </div>
            ) : (
              appointmentsNow.map((item) => (
                <article
                  key={`${item.horario}-${item.paciente}`}
                  className="rounded-lg border border-border bg-muted/35 p-3"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Clock4 className="h-4 w-4 text-blue-600 dark:text-blue-300" />
                      <span className="text-sm text-foreground">{item.horario}</span>
                    </div>
                    <span className="text-xs text-muted-foreground">{item.status}</span>
                  </div>
                  <p className="mt-1 text-sm font-medium text-foreground">{item.paciente}</p>
                  <p className="text-xs text-muted-foreground">{item.medico}</p>
                </article>
              ))
            )}
          </CardContent>
        </Card>

        <Card className="border-border bg-card">
          <CardHeader>
            <CardTitle className="text-base text-foreground">
              Performance em Tempo Real
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-foreground">
            <p className="flex items-center gap-2">
              <Stethoscope className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-300" />{' '}
              Consultas acontecendo agora: {Math.max(Math.floor(metrics.consultasHoje / 3), 0)}
            </p>
            <p className="flex items-center gap-2">
              <Wallet className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-300" />{' '}
              Receita acumulada: R$ {metrics.faturamentoDia.toLocaleString('pt-BR')}
            </p>
            <p className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300" />{' '}
              {'Ticket médio do dia: R$ '}
              {(metrics.consultasHoje === 0
                ? 0
                : metrics.faturamentoDia / metrics.consultasHoje
              ).toFixed(0)}
            </p>
            <p className="flex items-center gap-2">
              <Stethoscope className="h-4 w-4 shrink-0 text-violet-600 dark:text-violet-300" />{' '}
              Conversão de leads do dia: {(metrics.taxaComparecimento * 0.6).toFixed(1)}%
            </p>
          </CardContent>
        </Card>
      </section>

      <Card className="border-border bg-card">
        <CardHeader>
          <CardTitle className="text-base text-foreground">Alertas Inteligentes</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {insights.map((insight) => (
            <article
              key={insight.id}
              className="rounded-lg border border-border bg-muted/35 p-3"
            >
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm font-medium text-foreground">{insight.title}</p>
                <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                  score {insight.score.toFixed(0)}
                </span>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">{insight.description}</p>
              <p className="mt-2 text-xs text-blue-600 dark:text-blue-400">{insight.cta}</p>
            </article>
          ))}
        </CardContent>
      </Card>
    </div>
  )
}
