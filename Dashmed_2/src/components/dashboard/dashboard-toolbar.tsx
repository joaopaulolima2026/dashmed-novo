import { Bell, CalendarPlus2, CircleHelp, Filter, Search } from 'lucide-react'
import { useNavigate } from 'react-router-dom'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { DashboardFilters, PeriodPreset } from '@/types/clinic-dashboard'

const PRESET_OPTIONS: Array<{ value: PeriodPreset; label: string }> = [
  { value: 'today', label: 'Hoje' },
  { value: 'yesterday', label: 'Ontem' },
  { value: 'last7d', label: 'Últimos 7 dias' },
  { value: 'last30d', label: 'Últimos 30 dias' },
  { value: 'thisMonth', label: 'Este mês' },
  { value: 'lastMonth', label: 'Último mês' },
  { value: 'thisYear', label: 'Este ano' },
  { value: 'custom', label: 'Personalizado' },
]

export function DashboardToolbar({
  userName,
  filters,
  onChangeFilters,
}: {
  userName: string
  filters: DashboardFilters
  onChangeFilters: (patch: Partial<DashboardFilters>) => void
}) {
  const navigate = useNavigate()
  return (
    <section className="space-y-4 rounded-2xl border border-border bg-card/80 p-4 shadow-sm backdrop-blur-sm md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold text-foreground">
            Boa tarde,{' '}
            <span className="text-blue-600 dark:text-blue-400">{userName}</span>
          </h1>
          <p className="text-sm text-muted-foreground">
            Central inteligente de performance da clínica.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            className="border border-border bg-muted/60 text-muted-foreground hover:bg-muted"
            onClick={() => navigate('/configuracoes')}
            title="Ajuda e configurações"
          >
            <CircleHelp className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="border border-border bg-muted/60 text-muted-foreground hover:bg-muted"
            onClick={() => navigate('/conversas')}
            title="Notificações e conversas"
          >
            <Bell className="h-4 w-4" />
          </Button>
          <Button
            className="bg-primary text-primary-foreground shadow-sm hover:bg-primary/90"
            onClick={() => navigate('/agenda')}
          >
            <CalendarPlus2 className="mr-1 h-4 w-4" />
            Agendar
          </Button>
        </div>
      </div>

      <div className="grid gap-2 lg:grid-cols-[1.2fr_auto_auto_auto_auto_auto]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Buscar contratos, pacientes, consultas..." className="pl-8" />
        </div>
        <select
          className="rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground shadow-sm"
          value={filters.preset}
          onChange={(e) => onChangeFilters({ preset: e.target.value as PeriodPreset })}
        >
          {PRESET_OPTIONS.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </select>
        <select
          className="rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground shadow-sm"
          value={filters.month === 'all' ? 'all' : String(filters.month)}
          onChange={(e) =>
            onChangeFilters({
              month: e.target.value === 'all' ? 'all' : Number(e.target.value),
            })
          }
        >
          <option value="all">Todos os meses</option>
          {Array.from({ length: 12 }).map((_, idx) => (
            <option key={idx} value={idx}>
              {new Date(2026, idx, 1).toLocaleDateString('pt-BR', { month: 'long' })}
            </option>
          ))}
        </select>
        <select
          className="rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground shadow-sm"
          value={filters.year === 'all' ? 'all' : String(filters.year)}
          onChange={(e) =>
            onChangeFilters({
              year: e.target.value === 'all' ? 'all' : Number(e.target.value),
            })
          }
        >
          <option value="all">Todos os anos</option>
          {[2024, 2025, 2026].map((year) => (
            <option key={year} value={year}>
              {year}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
          <input
            type="checkbox"
            checked={filters.compareEnabled}
            onChange={(e) => onChangeFilters({ compareEnabled: e.target.checked })}
          />
          Comparar período
        </label>
        <Button
          variant="outline"
          className="border-border bg-background"
          onClick={() =>
            onChangeFilters({
              preset: filters.preset === 'custom' ? 'last30d' : 'custom',
            })
          }
          title={filters.preset === 'custom' ? 'Ocultar filtro avançado' : 'Habilitar período personalizado'}
        >
          <Filter className="mr-1 h-4 w-4" />
          {filters.preset === 'custom' ? 'Filtro avançado ativo' : 'Filtro avançado'}
        </Button>
      </div>

      {filters.preset === 'custom' && (
        <div className="grid gap-2 sm:grid-cols-2">
          <Input
            type="date"
            value={filters.customStart ?? ''}
            onChange={(e) => onChangeFilters({ customStart: e.target.value })}
          />
          <Input
            type="date"
            value={filters.customEnd ?? ''}
            onChange={(e) => onChangeFilters({ customEnd: e.target.value })}
          />
        </div>
      )}
    </section>
  )
}
