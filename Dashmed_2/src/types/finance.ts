export type FinanceTransactionType = 'income' | 'expense'
export type FinanceTransactionStatus = 'completed' | 'pending' | 'cancelled'

export interface FinanceAccount {
  id: string
  workspace_id: string
  name: string
  bank_name: string
  balance: number
  created_by: string | null
  created_at: string
  updated_at: string
}

export interface FinanceCategory {
  id: string
  workspace_id: string
  name: string
  type: FinanceTransactionType
  color: string
  created_at: string
}

export interface FinanceRecurrence {
  id: string
  workspace_id: string
  title: string
  amount: number
  type: FinanceTransactionType
  day_of_month: number
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface FinanceTransaction {
  id: string
  workspace_id: string
  account_id: string | null
  category_id: string | null
  recurrence_id: string | null
  description: string
  type: FinanceTransactionType
  status: FinanceTransactionStatus
  amount: number
  cost_center: string | null
  transaction_date: string
  created_by: string | null
  created_at: string
  updated_at: string
}

export type DateRangeFilter = '7d' | '30d' | '90d' | '12m'

export interface FinanceDashboardData {
  accounts: FinanceAccount[]
  categories: FinanceCategory[]
  recurrences: FinanceRecurrence[]
  transactions: FinanceTransaction[]
}
