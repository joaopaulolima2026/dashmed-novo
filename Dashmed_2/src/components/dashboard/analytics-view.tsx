import type { CSSProperties } from 'react'
import { ResponsiveContainer, AreaChart, Area, CartesianGrid, XAxis, YAxis, Tooltip, LineChart, Line, BarChart, Bar } from 'recharts'

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import type { DashboardInsight, KPIItem } from '@/types/clinic-dashboard'
import type { FinanceTransaction } from '@/types/finance'
import type { MedicalAppointment } from '@/types/agenda'

const chartAxisStroke = 'var(--muted-foreground)'
const chartTooltipStyle: CSSProperties = {
  background: 'var(--popover)',
  border: '1px solid var(--border)',
  borderRadius: '8px',
  color: 'var(--popover-foreground)',
}

export function AnalyticsView({
  kpis,
  insights,
  charts,
  appointments,
  transactions,
}: {
  kpis: KPIItem[]
  insights: DashboardInsight[]
  charts: {
    revenueOverTime: Array<{ label: string; income: number; expense: number; net: number }>
    doctorPerformance: Array<{ name: string; faturamento: number; consultas: number; retorno: number; cancelamentos: number }>
    patientStats: Array<{ name: string; value: number }>
    heatmap: Array<Array<{ weekDay: number; hour: number; count: number }>>
  }
  appointments: MedicalAppointment[]
  transactions: FinanceTransaction[]
}) {
  return (
    <div className="space-y-4">
      <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {kpis.map((kpi) => (
          <Card key={kpi.label} className="border-border bg-card">
            <CardContent className="p-4">
              <p className="text-xs uppercase text-muted-foreground">{kpi.label}</p>
              <p className="mt-2 text-2xl font-semibold text-foreground">{kpi.value}</p>
              <p className="text-xs text-blue-600 dark:text-blue-400">{kpi.delta}</p>
              <Sparkline values={kpi.trend} />
              <p className="mt-2 text-[11px] text-muted-foreground">{kpi.tooltip}</p>
            </CardContent>
          </Card>
        ))}
      </section>

      <section className="grid gap-4 xl:grid-cols-2">
        <ChartCard title="Faturamento ao longo do tempo">
          <ResponsiveContainer width="100%" height={240}>
            <AreaChart data={charts.revenueOverTime}>
              <CartesianGrid
                stroke="var(--border)"
                strokeOpacity={0.35}
                strokeDasharray="3 3"
              />
              <XAxis dataKey="label" stroke={chartAxisStroke} fontSize={11} />
              <YAxis stroke={chartAxisStroke} fontSize={11} />
              <Tooltip contentStyle={chartTooltipStyle} />
              <Area type="monotone" dataKey="income" stroke="#3b82f6" fill="#3b82f633" />
            </AreaChart>
          </ResponsiveContainer>
        </ChartCard>
        <ChartCard title="Receitas vs Despesas">
          <ResponsiveContainer width="100%" height={240}>
            <LineChart data={charts.revenueOverTime}>
              <CartesianGrid
                stroke="var(--border)"
                strokeOpacity={0.35}
                strokeDasharray="3 3"
              />
              <XAxis dataKey="label" stroke={chartAxisStroke} fontSize={11} />
              <YAxis stroke={chartAxisStroke} fontSize={11} />
              <Tooltip contentStyle={chartTooltipStyle} />
              <Line type="monotone" dataKey="income" stroke="#22c55e" dot={false} />
              <Line type="monotone" dataKey="expense" stroke="#ef4444" dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>
        <ChartCard title="Lucro Líquido">
          <ResponsiveContainer width="100%" height={240}>
            <AreaChart data={charts.revenueOverTime}>
              <CartesianGrid
                stroke="var(--border)"
                strokeOpacity={0.35}
                strokeDasharray="3 3"
              />
              <XAxis dataKey="label" stroke={chartAxisStroke} fontSize={11} />
              <YAxis stroke={chartAxisStroke} fontSize={11} />
              <Tooltip contentStyle={chartTooltipStyle} />
              <Area type="monotone" dataKey="net" stroke="#10b981" fill="#10b98126" />
            </AreaChart>
          </ResponsiveContainer>
        </ChartCard>
        <ChartCard title="Pacientes">
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={charts.patientStats}>
              <CartesianGrid
                stroke="var(--border)"
                strokeOpacity={0.35}
                strokeDasharray="3 3"
              />
              <XAxis dataKey="name" stroke={chartAxisStroke} fontSize={11} />
              <YAxis stroke={chartAxisStroke} fontSize={11} />
              <Tooltip contentStyle={chartTooltipStyle} />
              <Bar dataKey="value" fill="#3b82f6" radius={6} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </section>

      <section className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
        <Card className="border-border bg-card">
          <CardHeader>
            <CardTitle className="text-base text-foreground">Heatmap da Clínica (ocupação)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 overflow-x-auto">
            {charts.heatmap.map((row, rowIndex) => (
              <div key={rowIndex} className="flex gap-1">
                {row.map((cell) => (
                  <div
                    key={`${cell.weekDay}-${cell.hour}`}
                    className="h-6 w-8 rounded"
                    style={{
                      background: `rgba(59,130,246,${Math.min(0.12 + cell.count * 0.18, 0.95)})`,
                    }}
                    title={`${cell.hour}h - ${cell.count} atendimentos`}
                  />
                ))}
              </div>
            ))}
          </CardContent>
        </Card>
        <Card className="border-border bg-card">
          <CardHeader>
            <CardTitle className="text-base text-foreground">
              Alertas Inteligentes Premium
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {insights.map((insight) => (
              <article
                key={insight.id}
                className="rounded-lg border border-border bg-muted/40 p-3"
              >
                <div className="flex items-center justify-between">
                  <p className="text-sm font-medium text-foreground">{insight.title}</p>
                  <span className="text-xs text-muted-foreground">{insight.priority}</span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{insight.description}</p>
                <p className="mt-1 text-xs text-blue-600 dark:text-blue-400">{insight.cta}</p>
              </article>
            ))}
          </CardContent>
        </Card>
      </section>

      <section className="grid gap-4 xl:grid-cols-2">
        <RankingCard
          title="Ranking de Médicos por Faturamento"
          rows={charts.doctorPerformance
            .sort((a, b) => b.faturamento - a.faturamento)
            .slice(0, 5)
            .map((item) => ({
              name: item.name,
              value: `R$ ${item.faturamento.toLocaleString('pt-BR')}`,
            }))}
        />
        <RankingCard
          title="Procedimentos Mais Vendidos"
          rows={Object.entries(
            appointments.reduce<Record<string, number>>((acc, curr) => {
              acc[curr.appointment_type] = (acc[curr.appointment_type] ?? 0) + 1
              return acc
            }, {})
          )
            .sort((a, b) => b[1] - a[1])
            .slice(0, 5)
            .map(([name, count]) => ({ name, value: `${count} atend.` }))}
        />
      </section>

      <section className="grid gap-4 xl:grid-cols-2">
        <DataTable
          title="Consultas"
          headers={['Paciente', 'Médico', 'Status', 'Tipo', 'Horário']}
          rows={appointments.slice(0, 8).map((item) => [item.patient_name, item.doctor_name, item.status, item.appointment_type, new Date(item.starts_at).toLocaleString('pt-BR')])}
        />
        <DataTable
          title="Faturamento"
          headers={['Descrição', 'Tipo', 'Valor', 'Status', 'Data']}
          rows={transactions.slice(0, 8).map((item) => [item.description, item.type, `R$ ${item.amount.toLocaleString('pt-BR')}`, item.status, new Date(item.transaction_date).toLocaleDateString('pt-BR')])}
        />
      </section>
    </div>
  )
}

function Sparkline({ values }: { values: number[] }) {
  const max = Math.max(...values, 0)
  const hasData = max > 0

  if (!hasData) {
    return (
      <div className="mt-2 flex h-8 items-end gap-1 opacity-60">
        {Array.from({ length: Math.max(values.length, 6) }).map((_, idx) => (
          <span key={idx} className="w-2 rounded-sm bg-muted" style={{ height: '4px' }} />
        ))}
      </div>
    )
  }

  return (
    <div className="mt-2 flex h-8 items-end gap-1">
      {values.map((point, idx) => {
        const ratio = point / max
        const height = Math.max(Math.round(ratio * 28), point > 0 ? 4 : 2)
        return (
          <span
            key={idx}
            className="w-2 rounded-sm bg-blue-500/70 dark:bg-blue-500/60"
            style={{ height: `${height}px` }}
          />
        )
      })}
    </div>
  )
}

function ChartCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card className="border-border bg-card">
      <CardHeader>
        <CardTitle className="text-base text-foreground">{title}</CardTitle>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  )
}

function RankingCard({ title, rows }: { title: string; rows: Array<{ name: string; value: string }> }) {
  return (
    <Card className="border-border bg-card">
      <CardHeader>
        <CardTitle className="text-base text-foreground">{title}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {rows.map((row, idx) => (
          <div
            key={`${row.name}-${idx}`}
            className="flex items-center justify-between rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm"
          >
            <span className="text-foreground">{row.name}</span>
            <span className="text-blue-600 dark:text-blue-400">{row.value}</span>
          </div>
        ))}
      </CardContent>
    </Card>
  )
}

function DataTable({ title, headers, rows }: { title: string; headers: string[]; rows: string[][] }) {
  return (
    <Card className="border-border bg-card">
      <CardHeader>
        <CardTitle className="text-base text-foreground">{title}</CardTitle>
      </CardHeader>
      <CardContent className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs uppercase tracking-wide text-muted-foreground">
              {headers.map((item) => (
                <th key={item} className="pb-2">
                  {item}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rowIndex) => (
              <tr key={rowIndex} className="border-t border-border">
                {row.map((col, colIndex) => (
                  <td key={colIndex} className="py-2 text-foreground">
                    {col}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </CardContent>
    </Card>
  )
}
