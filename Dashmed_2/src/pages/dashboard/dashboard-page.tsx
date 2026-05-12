import { isSameDay, parseISO } from 'date-fns'
import { motion } from 'framer-motion'

import { AnalyticsView } from '@/components/dashboard/analytics-view'
import { DashboardToolbar } from '@/components/dashboard/dashboard-toolbar'
import { DayView } from '@/components/dashboard/day-view'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/hooks/use-auth'
import { useClinicDashboard } from '@/hooks/use-clinic-dashboard'
import { useActiveWorkspace } from '@/hooks/use-workspaces'

export function DashboardPage() {
  const workspace = useActiveWorkspace()
  const { user } = useAuth()
  const {
    loading,
    error,
    viewMode,
    setViewMode,
    filters,
    setFilters,
    dayMetrics,
    analyticsMetrics,
    insights,
    charts,
    filteredAppointments,
    filteredTransactions,
    hasFinancialDataInPeriod,
    hasFinancialDataAnywhere,
  } = useClinicDashboard(workspace?.id)

  const userName =
    user?.user_metadata?.full_name?.split(' ')[0] ||
    user?.email?.split('@')[0] ||
    'Usuário'

  return (
    <div className="min-h-full bg-background p-4 md:p-6 lg:p-8">
      <div className="mx-auto max-w-[1440px] space-y-4">
        <DashboardToolbar
          userName={userName}
          filters={filters}
          onChangeFilters={(patch) => setFilters((prev) => ({ ...prev, ...patch }))}
        />

        <section className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card/80 p-2">
          <div className="inline-flex rounded-lg border border-border bg-muted p-1">
            <Button
              size="sm"
              variant="ghost"
              className={
                viewMode === 'day'
                  ? 'bg-primary text-primary-foreground hover:bg-primary/90'
                  : 'text-muted-foreground'
              }
              onClick={() => setViewMode('day')}
            >
              Visão do Dia
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className={
                viewMode === 'analytics'
                  ? 'bg-primary text-primary-foreground hover:bg-primary/90'
                  : 'text-muted-foreground'
              }
              onClick={() => setViewMode('analytics')}
            >
              Visão Geral Analítica
            </Button>
          </div>
          <p className="px-2 text-xs text-muted-foreground">
            Workspace:{' '}
            <span className="font-medium text-foreground">{workspace?.name ?? '—'}</span>
          </p>
        </section>

        {error && (
          <div className="rounded-lg border border-destructive/35 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </div>
        )}

        {!loading && !hasFinancialDataInPeriod && hasFinancialDataAnywhere && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-sm text-amber-950 dark:text-amber-100">
            <span>
              Existem transações cadastradas no Financeiro, mas nenhuma cai no período selecionado.
              Ajuste o filtro de datas para visualizar os valores.
            </span>
            <Button
              size="sm"
              variant="outline"
              className="border-amber-600/40 text-amber-950 hover:bg-amber-500/15 dark:border-amber-500/40 dark:text-amber-50 dark:hover:bg-amber-500/20"
              onClick={() => setFilters((prev) => ({ ...prev, preset: 'thisYear' }))}
            >
              Ampliar para este ano
            </Button>
          </div>
        )}

        <motion.div
          key={viewMode}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
        >
          {loading ? (
            <div className="space-y-2">
              <div className="h-24 animate-pulse rounded-xl bg-muted" />
              <div className="h-24 animate-pulse rounded-xl bg-muted/80" />
              <div className="h-64 animate-pulse rounded-xl bg-muted/60" />
            </div>
          ) : viewMode === 'day' ? (
            <DayView
              metrics={dayMetrics}
              insights={insights}
              appointmentsNow={filteredAppointments
                .filter((item) => isSameDay(parseISO(item.starts_at), new Date()))
                .slice(0, 5)
                .map((item) => ({
                  horario: new Date(item.starts_at).toLocaleTimeString('pt-BR', {
                    hour: '2-digit',
                    minute: '2-digit',
                  }),
                  paciente: item.patient_name,
                  medico: item.doctor_name,
                  status: item.status,
                }))}
            />
          ) : (
            <AnalyticsView
              kpis={analyticsMetrics}
              insights={insights}
              charts={charts}
              appointments={filteredAppointments}
              transactions={filteredTransactions}
            />
          )}
        </motion.div>
      </div>
    </div>
  )
}
