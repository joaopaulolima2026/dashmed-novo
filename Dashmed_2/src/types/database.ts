// Tipos do schema Supabase. Manuais por enquanto — substituir depois por
// `npx supabase gen types typescript --project-id brrhnniybfabtnuxybal`.

export type WorkspaceRole = 'owner' | 'admin' | 'member'
export type ThemeMode = 'light' | 'dark' | 'system'
export type TransactionType = 'income' | 'expense'

export interface CalendarIntegration {
  id: string
  workspace_id: string
  user_id: string
  provider: string
  access_token: string
  refresh_token: string | null
  expires_at: string | null
  google_calendar_id: string
  email: string | null
  created_at: string
  updated_at: string
}
export type FinanceTransactionType = 'income' | 'expense'
export type FinanceTransactionStatus = 'completed' | 'pending' | 'cancelled'
export type AppointmentType = 'consulta' | 'retorno' | 'exame' | 'avaliacao'
export type AppointmentStatus = 'agendada' | 'concluida' | 'cancelada'
export type PaymentStatus = 'pendente' | 'parcial' | 'pago'

export interface TransactionCategory {
  id: string
  workspace_id: string
  name: string
  type: TransactionType
  color: string
  created_at: string
}

export interface Transaction {
  id: string
  workspace_id: string
  category_id: string | null
  type: TransactionType
  amount: number
  description: string
  notes: string | null
  occurred_at: string
  created_by: string | null
  created_at: string
  updated_at: string
}

export interface Profile {
  id: string
  full_name: string | null
  avatar_url: string | null
  locale: string
  created_at: string
  updated_at: string
}

export interface Workspace {
  id: string
  name: string
  slug: string
  owner_id: string
  created_at: string
  updated_at: string
  /** Gate da assistente IA (cobrança avulsa) — flipado pelo super-admin. */
  ai_enabled?: boolean
}

export interface WorkspaceMember {
  workspace_id: string
  user_id: string
  role: WorkspaceRole
  invited_by: string | null
  invited_at: string
  joined_at: string | null
}

export interface WorkspaceSettings {
  workspace_id: string
  primary_color: string
  logo_url: string | null
  brand_name: string | null
  theme_mode: ThemeMode
  updated_at: string
}

export interface FinanceAccountRow {
  id: string
  workspace_id: string
  name: string
  bank_name: string
  balance: number
  created_by: string | null
  created_at: string
  updated_at: string
}

export interface FinanceCategoryRow {
  id: string
  workspace_id: string
  name: string
  type: FinanceTransactionType
  color: string
  created_at: string
}

export interface FinanceRecurrenceRow {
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

export interface FinanceTransactionRow {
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

export interface MedicalAppointmentRow {
  id: string
  workspace_id: string
  patient_name: string
  doctor_name: string
  appointment_type: AppointmentType
  status: AppointmentStatus
  payment_status: PaymentStatus
  starts_at: string
  duration_minutes: number
  notes: string | null
  created_by: string | null
  created_at: string
  updated_at: string
}

export interface MedicalMeetingRow {
  id: string
  workspace_id: string
  title: string
  participants: string[]
  starts_at: string
  duration_minutes: number
  description: string | null
  created_by: string | null
  created_at: string
  updated_at: string
}

/** Metadados de FK esperados pelo `createClient<Database>()` (lista pode ser vazia). */
interface DbRelationship {
  foreignKeyName: string
  columns: string[]
  isOneToOne?: boolean
  referencedRelation: string
  referencedColumns: string[]
}

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: Profile
        Insert: Partial<Profile> & Pick<Profile, 'id'>
        Update: Partial<Profile>
        Relationships: DbRelationship[]
      }
      workspaces: {
        Row: Workspace
        Insert: Pick<Workspace, 'name' | 'slug' | 'owner_id'> &
          Partial<Workspace>
        Update: Partial<Workspace>
        Relationships: DbRelationship[]
      }
      workspace_members: {
        Row: WorkspaceMember
        Insert: Pick<WorkspaceMember, 'workspace_id' | 'user_id'> &
          Partial<WorkspaceMember>
        Update: Partial<WorkspaceMember>
        Relationships: DbRelationship[]
      }
      workspace_settings: {
        Row: WorkspaceSettings
        Insert: Pick<WorkspaceSettings, 'workspace_id'> &
          Partial<WorkspaceSettings>
        Update: Partial<WorkspaceSettings>
        Relationships: DbRelationship[]
      }
      finance_accounts: {
        Row: FinanceAccountRow
        Insert: Partial<FinanceAccountRow> &
          Pick<FinanceAccountRow, 'workspace_id' | 'name' | 'bank_name'>
        Update: Partial<FinanceAccountRow>
        Relationships: DbRelationship[]
      }
      finance_categories: {
        Row: FinanceCategoryRow
        Insert: Partial<FinanceCategoryRow> &
          Pick<FinanceCategoryRow, 'workspace_id' | 'name' | 'type'>
        Update: Partial<FinanceCategoryRow>
        Relationships: DbRelationship[]
      }
      finance_recurrences: {
        Row: FinanceRecurrenceRow
        Insert: Partial<FinanceRecurrenceRow> &
          Pick<
            FinanceRecurrenceRow,
            'workspace_id' | 'title' | 'amount' | 'type' | 'day_of_month'
          >
        Update: Partial<FinanceRecurrenceRow>
        Relationships: DbRelationship[]
      }
      finance_transactions: {
        Row: FinanceTransactionRow
        Insert: Partial<FinanceTransactionRow> &
          Pick<
            FinanceTransactionRow,
            'workspace_id' | 'description' | 'type' | 'amount'
          >
        Update: Partial<FinanceTransactionRow>
        Relationships: DbRelationship[]
      }
      medical_appointments: {
        Row: MedicalAppointmentRow
        Insert: Partial<MedicalAppointmentRow> &
          Pick<
            MedicalAppointmentRow,
            'workspace_id' | 'patient_name' | 'doctor_name' | 'appointment_type' | 'starts_at'
          >
        Update: Partial<MedicalAppointmentRow>
        Relationships: DbRelationship[]
      }
      medical_meetings: {
        Row: MedicalMeetingRow
        Insert: Partial<MedicalMeetingRow> &
          Pick<MedicalMeetingRow, 'workspace_id' | 'title' | 'starts_at'>
        Update: Partial<MedicalMeetingRow>
        Relationships: DbRelationship[]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      is_workspace_member: {
        Args: { p_workspace_id: string }
        Returns: boolean
      }
      is_workspace_admin: {
        Args: { p_workspace_id: string }
        Returns: boolean
      }
    }
    Enums: {
      workspace_role: WorkspaceRole
      theme_mode: ThemeMode
      finance_transaction_type: FinanceTransactionType
      finance_transaction_status: FinanceTransactionStatus
      appointment_type: AppointmentType
      appointment_status: AppointmentStatus
      payment_status: PaymentStatus
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}
