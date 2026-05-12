export type AppointmentType = 'consulta' | 'retorno' | 'exame' | 'avaliacao'
export type AppointmentStatus = 'agendada' | 'concluida' | 'cancelada'
export type PaymentStatus = 'pendente' | 'parcial' | 'pago'
/** Sinal: sem entrada vs sinal já recebido */
export type DepositOption = 'none' | 'paid'

export interface MedicalAppointment {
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
  title: string
  internal_notes: string | null
  estimated_amount: number
  deposit_amount: number
  deposit_option: DepositOption
  is_first_visit: boolean
  arrival_finance_transaction_id: string | null
  attended_at: string | null
  discount_amount: number
  created_by: string | null
  created_at: string
  updated_at: string
}

export interface MedicalMeeting {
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

export interface AgendaFilters {
  doctor: string
  patient: string
  appointmentType: string
  status: string
  payment: string
  viewMode: 'monthly' | 'daily'
}

export interface AgendaDashboardData {
  appointments: MedicalAppointment[]
  meetings: MedicalMeeting[]
}

/** Payload do formulário de consulta (telefone vai em `notes` via `mergeTelIntoNotes`). */
export type AppointmentFormPayload = {
  patient_name: string
  doctor_name: string
  starts_at: string
  duration_minutes: number
  appointment_type: AppointmentType
  status: AppointmentStatus
  payment_status: PaymentStatus
  notes: string
  title: string
  internal_notes: string
  estimated_amount: number
  deposit_amount: number
  deposit_option: DepositOption
  is_first_visit: boolean
  discount_amount: number
}
