export type ClientStatus = 'lead' | 'ativo' | 'inativo' | 'perdido'
export type ClientSource = 'agenda' | 'whatsapp' | 'indicacao' | 'site' | 'instagram' | 'outro'

export interface Client {
  id: string
  workspace_id: string
  full_name: string
  phone: string | null
  email: string | null
  cpf: string | null
  birth_date: string | null
  gender: 'M' | 'F' | 'outro' | null
  address: string | null
  city: string | null
  state: string | null
  zip_code: string | null
  source: ClientSource
  status: ClientStatus
  tags: string[]
  notes: string | null
  first_visit_at: string | null
  last_visit_at: string | null
  total_visits: number
  total_spent: number
  preferred_doctor: string | null
  created_by: string | null
  created_at: string
  updated_at: string
}

export interface ClientDashboardData {
  clients: Client[]
  totalLeads: number
  totalAtivos: number
  totalInativos: number
  totalPerdidos: number
}
