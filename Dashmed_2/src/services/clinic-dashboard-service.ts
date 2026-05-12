import { getFinanceDashboard } from '@/services/finance-service'
import { getAgendaDashboard } from '@/services/agenda-service'
import type { ClinicDashboardSourceData } from '@/types/clinic-dashboard'

export async function getClinicDashboardData(workspaceId: string): Promise<ClinicDashboardSourceData> {
  const [agenda, finance] = await Promise.all([
    getAgendaDashboard(workspaceId),
    getFinanceDashboard(workspaceId),
  ])

  return {
    appointments: agenda.appointments,
    transactions: finance.transactions,
    recurrences: finance.recurrences,
  }
}
