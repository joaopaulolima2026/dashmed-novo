import { supabase } from '@/lib/supabase'
import type { Client, ClientDashboardData } from '@/types/client'

const STORAGE_PREFIX = 'dashmed:clients'

function storageKey(workspaceId: string) {
  return `${STORAGE_PREFIX}:${workspaceId}`
}

function readLocal(workspaceId: string): Client[] {
  const raw = localStorage.getItem(storageKey(workspaceId))
  if (!raw) return []
  try {
    return JSON.parse(raw) as Client[]
  } catch {
    return []
  }
}

function writeLocal(workspaceId: string, clients: Client[]) {
  localStorage.setItem(storageKey(workspaceId), JSON.stringify(clients))
}

let backendReady: boolean | null = null

async function hasBackend(): Promise<boolean> {
  if (backendReady === true) return true
  const { error } = await supabase.from('clients').select('id').limit(1)
  if (!error) {
    backendReady = true
    return true
  }
  return false
}

export async function getClients(workspaceId: string): Promise<ClientDashboardData> {
  if (!(await hasBackend())) {
    const clients = readLocal(workspaceId)
    return buildDashboardData(clients)
  }

  const { data, error } = await supabase
    .from('clients')
    .select('*')
    .eq('workspace_id', workspaceId)
    .order('created_at', { ascending: false })

  if (error) throw new Error('Falha ao carregar clientes.')
  const clients = (data ?? []) as Client[]
  return buildDashboardData(clients)
}

function buildDashboardData(clients: Client[]): ClientDashboardData {
  return {
    clients,
    totalLeads: clients.filter((c) => c.status === 'lead').length,
    totalAtivos: clients.filter((c) => c.status === 'ativo').length,
    totalInativos: clients.filter((c) => c.status === 'inativo').length,
    totalPerdidos: clients.filter((c) => c.status === 'perdido').length,
  }
}

export async function createClient(
  input: Omit<Client, 'id' | 'created_at' | 'updated_at'>
): Promise<string> {
  if (!(await hasBackend())) {
    const clients = readLocal(input.workspace_id)
    const id = crypto.randomUUID()
    const now = new Date().toISOString()
    clients.unshift({ ...input, id, created_at: now, updated_at: now })
    writeLocal(input.workspace_id, clients)
    return id
  }

  const { data, error } = await supabase
    .from('clients')
    .insert(input)
    .select('id')
    .single()
  if (error) {
    if (error.code === '23505') {
      throw new Error('Já existe um cliente com este nome neste workspace.')
    }
    throw new Error(error.message || 'Falha ao criar cliente.')
  }
  return (data as { id: string }).id
}

export async function updateClient(
  workspaceId: string,
  id: string,
  patch: Partial<Client>
) {
  if (!(await hasBackend())) {
    const clients = readLocal(workspaceId)
    const now = new Date().toISOString()
    const updated = clients.map((c) =>
      c.id === id ? { ...c, ...patch, updated_at: now } : c
    )
    writeLocal(workspaceId, updated)
    return
  }

  const { error } = await supabase
    .from('clients')
    .update(patch)
    .eq('id', id)
    .eq('workspace_id', workspaceId)
  if (error) throw new Error('Falha ao atualizar cliente.')
}

export async function deleteClient(workspaceId: string, id: string) {
  if (!(await hasBackend())) {
    const clients = readLocal(workspaceId).filter((c) => c.id !== id)
    writeLocal(workspaceId, clients)
    return
  }

  const { error } = await supabase
    .from('clients')
    .delete()
    .eq('id', id)
    .eq('workspace_id', workspaceId)
  if (error) throw new Error('Falha ao excluir cliente.')
}

export async function findOrCreateClientFromAppointment(opts: {
  workspaceId: string
  patientName: string
  phone: string | null
  doctorName: string | null
  amount: number
  isFirstVisit: boolean
  appointmentDate: string
  userId: string | null
}): Promise<string> {
  const { workspaceId, patientName, phone, doctorName, amount, isFirstVisit, appointmentDate, userId } = opts
  const nameLower = patientName.trim().toLowerCase()

  if (await hasBackend()) {
    const { data: existing } = await supabase
      .from('clients')
      .select('id, total_visits, total_spent, first_visit_at')
      .eq('workspace_id', workspaceId)
      .ilike('full_name', nameLower)
      .maybeSingle()

    if (existing) {
      const ex = existing as { id: string; total_visits: number; total_spent: number; first_visit_at: string | null }
      await supabase
        .from('clients')
        .update({
          total_visits: ex.total_visits + 1,
          total_spent: ex.total_spent + amount,
          last_visit_at: appointmentDate,
          first_visit_at: ex.first_visit_at ?? appointmentDate,
          status: 'ativo',
          ...(phone ? { phone } : {}),
          ...(doctorName ? { preferred_doctor: doctorName } : {}),
        })
        .eq('id', ex.id)
      return ex.id
    }

    return createClient({
      workspace_id: workspaceId,
      full_name: patientName.trim(),
      phone,
      email: null,
      cpf: null,
      birth_date: null,
      gender: null,
      address: null,
      city: null,
      state: null,
      zip_code: null,
      source: 'agenda',
      status: isFirstVisit ? 'lead' : 'ativo',
      tags: [],
      notes: null,
      first_visit_at: appointmentDate,
      last_visit_at: appointmentDate,
      total_visits: 1,
      total_spent: amount,
      preferred_doctor: doctorName,
      created_by: userId,
    })
  }

  // Fallback localStorage
  const clients = readLocal(workspaceId)
  const found = clients.find((c) => c.full_name.trim().toLowerCase() === nameLower)

  if (found) {
    found.total_visits += 1
    found.total_spent += amount
    found.last_visit_at = appointmentDate
    found.first_visit_at = found.first_visit_at ?? appointmentDate
    found.status = 'ativo'
    if (phone) found.phone = phone
    if (doctorName) found.preferred_doctor = doctorName
    writeLocal(workspaceId, clients)
    return found.id
  }

  const id = crypto.randomUUID()
  const now = new Date().toISOString()
  clients.unshift({
    id,
    workspace_id: workspaceId,
    full_name: patientName.trim(),
    phone,
    email: null,
    cpf: null,
    birth_date: null,
    gender: null,
    address: null,
    city: null,
    state: null,
    zip_code: null,
    source: 'agenda',
    status: isFirstVisit ? 'lead' : 'ativo',
    tags: [],
    notes: null,
    first_visit_at: appointmentDate,
    last_visit_at: appointmentDate,
    total_visits: 1,
    total_spent: amount,
    preferred_doctor: doctorName,
    created_by: userId,
    created_at: now,
    updated_at: now,
  })
  writeLocal(workspaceId, clients)
  return id
}
