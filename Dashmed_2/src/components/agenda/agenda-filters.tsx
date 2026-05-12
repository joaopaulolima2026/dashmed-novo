import { SlidersHorizontal } from 'lucide-react'

import { cn } from '@/lib/utils'
import type { AgendaFilters } from '@/types/agenda'

const SELECT_CLASS =
  'w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground shadow-sm [color-scheme:dark]'

export function AgendaFiltersBar({
  filters,
  doctors,
  patients,
  onChange,
}: {
  filters: AgendaFilters
  doctors: string[]
  patients: string[]
  onChange: (patch: Partial<AgendaFilters>) => void
}) {
  return (
    <section className="rounded-2xl border border-border bg-card/80 p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2 text-foreground">
          <SlidersHorizontal className="h-4 w-4 text-muted-foreground" />
          <p className="text-sm font-medium">Filtros</p>
        </div>
        <div className="inline-flex rounded-full border border-border bg-muted/30 p-1">
          <button
            type="button"
            onClick={() => onChange({ viewMode: 'monthly' })}
            className={cn(
              'rounded-full px-3 py-1 text-xs transition',
              filters.viewMode === 'monthly'
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            Mensal
          </button>
          <button
            type="button"
            onClick={() => onChange({ viewMode: 'daily' })}
            className={cn(
              'rounded-full px-3 py-1 text-xs transition',
              filters.viewMode === 'daily'
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            Diário
          </button>
        </div>
      </div>
      <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-5">
        <Select
          label="Médico"
          value={filters.doctor}
          onChange={(value) => onChange({ doctor: value })}
          options={['all', ...doctors]}
        />
        <Select
          label="Paciente"
          value={filters.patient}
          onChange={(value) => onChange({ patient: value })}
          options={['all', ...patients]}
        />
        <Select
          label="Tipo de Consulta"
          value={filters.appointmentType}
          onChange={(value) => onChange({ appointmentType: value })}
          options={['all', 'consulta', 'retorno', 'exame', 'avaliacao']}
        />
        <Select
          label="Status"
          value={filters.status}
          onChange={(value) => onChange({ status: value })}
          options={['all', 'agendada', 'concluida', 'cancelada']}
        />
        <Select
          label="Pagamento"
          value={filters.payment}
          onChange={(value) => onChange({ payment: value })}
          options={['all', 'pendente', 'parcial', 'pago']}
        />
      </div>
    </section>
  )
}

function Select({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: string
  options: string[]
  onChange: (value: string) => void
}) {
  return (
    <label className="space-y-1">
      <span className="text-xs text-muted-foreground">{label}</span>
      <select className={SELECT_CLASS} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((option) => (
          <option key={option} value={option}>
            {option === 'all' ? 'Todos' : option}
          </option>
        ))}
      </select>
    </label>
  )
}
