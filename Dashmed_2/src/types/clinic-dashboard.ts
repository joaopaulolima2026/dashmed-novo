import type { FinanceRecurrence, FinanceTransaction } from '@/types/finance'
import type { MedicalAppointment } from '@/types/agenda'

export type DashboardViewMode = 'day' | 'analytics'
export type PeriodPreset =
  | 'today'
  | 'yesterday'
  | 'last7d'
  | 'last30d'
  | 'thisMonth'
  | 'lastMonth'
  | 'thisYear'
  | 'custom'

export interface DashboardFilters {
  preset: PeriodPreset
  month: number | 'all'
  year: number | 'all'
  customStart: string | null
  customEnd: string | null
  compareEnabled: boolean
  selectedMonths: number[]
  /** Busca em paciente, médico, notas e descrições de transações no período. */
  searchQuery: string
}

export interface DashboardInsight {
  id: string
  title: string
  description: string
  priority: 'high' | 'medium' | 'low'
  score: number
  cta: string
}

export interface ClinicDashboardSourceData {
  appointments: MedicalAppointment[]
  transactions: FinanceTransaction[]
  recurrences: FinanceRecurrence[]
}

export interface KPIItem {
  label: string
  value: string
  delta: string
  trend: number[]
  tooltip: string
}
