import { format, isValid, parseISO } from 'date-fns'

import { extractValorEstimadoFromNotes } from '@/lib/agenda-notes'
import { supabase } from '@/lib/supabase'
import {
  createFinanceAccount,
  createFinanceCategory,
  createFinanceTransaction,
  getFinanceDashboard,
  isFinanceDatabaseAvailable,
} from '@/services/finance-service'
import type { MedicalAppointment } from '@/types/agenda'

/** Valor “de vitrine” antes de desconto e sinal (coluna ou fallback em notes). */
export function grossConsultationEstimate(appointment: MedicalAppointment): number {
  return Math.max(
    0,
    Number(appointment.estimated_amount) || 0,
    extractValorEstimadoFromNotes(appointment.notes)
  )
}

/** Valor líquido da consulta (após desconto). */
export function netConsultationAfterDiscount(appointment: MedicalAppointment): number {
  const disc = Number(appointment.discount_amount) || 0
  return Math.max(0, grossConsultationEstimate(appointment) - disc)
}

/**
 * Valor a lançar como receita no comparecimento quando o paciente efetivamente paga
 * (considera desconto; se há sinal pago abate do líquido).
 */
export function collectibleAmountOnAttendance(appointment: MedicalAppointment): number {
  const net = netConsultationAfterDiscount(appointment)
  if (appointment.deposit_option === 'paid') {
    const deposit = Number(appointment.deposit_amount) || 0
    return Math.max(0, net - deposit)
  }
  return net
}

function shouldTreatAsCollected(
  appointment: Pick<MedicalAppointment, 'payment_status'>,
  userConfirmedPaid: boolean
): boolean {
  return userConfirmedPaid || appointment.payment_status !== 'pendente'
}


async function pickDefaultIncomeCategoryId(workspaceId: string): Promise<string | null> {
  const { data, error } = await supabase
    .from('finance_categories')
    .select('id')
    .eq('workspace_id', workspaceId)
    .eq('type', 'income')
    .order('created_at', { ascending: true })
    .limit(1)
  if (!error && data?.[0]?.id) return data[0].id as string
  try {
    await createFinanceCategory({
      workspace_id: workspaceId,
      name: 'Consultas (agenda)',
      type: 'income',
      color: '#10b981',
    })
  } catch {
    /* categoria já existe (race/outro cliente) */
  }
  const { data: again, error: e2 } = await supabase
    .from('finance_categories')
    .select('id')
    .eq('workspace_id', workspaceId)
    .eq('type', 'income')
    .order('created_at', { ascending: true })
    .limit(1)
  if (!e2 && again?.[0]?.id) return again[0].id as string
  return null
}

async function pickDefaultAccountId(workspaceId: string): Promise<string | null> {
  const { data, error } = await supabase
    .from('finance_accounts')
    .select('id')
    .eq('workspace_id', workspaceId)
    .order('created_at', { ascending: true })
    .limit(1)
  if (!error && data?.[0]?.id) return data[0].id as string

  try {
    await createFinanceAccount({
      workspace_id: workspaceId,
      name: 'Caixa Principal',
      bank_name: 'Dashmed',
      balance: 0,
    })
  } catch {
    /* conta já existe (race/outro cliente) */
  }
  const { data: again, error: e2 } = await supabase
    .from('finance_accounts')
    .select('id')
    .eq('workspace_id', workspaceId)
    .order('created_at', { ascending: true })
    .limit(1)
  if (!e2 && again?.[0]?.id) return again[0].id as string
  return null
}

/** Descrição legível para o lançamento no financeiro. */
function attendanceIncomeDescription(appointment: MedicalAppointment): string {
  const title = appointment.title?.trim() || 'Consulta'
  const ref = appointment.id.slice(0, 8)
  return `Receita · agenda · ${title} · ${appointment.patient_name} (#${ref})`.slice(0, 500)
}

export type AppointmentArrivalFinanceOutcome = {
  transactionId: string | null
  /** Quando existe mas não há transação nova (valor zero, já vinculada, ou pagamento não confirmado). */
  skipReason?: 'already_linked' | 'no_amount' | 'not_marked_as_paid'
  warning?: string
}

export async function ensureArrivalFinanceTransaction(opts: {
  workspaceId: string
  appointment: MedicalAppointment
  userConfirmedPaid: boolean
  createdByUserId: string | null
}): Promise<AppointmentArrivalFinanceOutcome> {
  const { workspaceId, appointment, userConfirmedPaid, createdByUserId } = opts

  if (appointment.arrival_finance_transaction_id) {
    return { transactionId: null, skipReason: 'already_linked' }
  }

  const amount = collectibleAmountOnAttendance(appointment)
  if (amount <= 0) {
    return { transactionId: null, skipReason: 'no_amount' }
  }

  if (!shouldTreatAsCollected(appointment, userConfirmedPaid)) {
    return { transactionId: null, skipReason: 'not_marked_as_paid' }
  }

  const supabaseFinance = await isFinanceDatabaseAvailable()
  if (!supabaseFinance) {
    const store = await getFinanceDashboard(workspaceId)
    let fallbackAccount =
      store.accounts.find((a) => a.workspace_id === workspaceId) ?? store.accounts[0] ?? null
    let fallbackCategory =
      store.categories.find((c) => c.type === 'income' && c.workspace_id === workspaceId) ?? null

    if (!fallbackAccount) {
      await createFinanceAccount({
        workspace_id: workspaceId,
        name: 'Caixa Principal',
        bank_name: 'Dashmed',
        balance: 0,
      })
      const refreshed = await getFinanceDashboard(workspaceId)
      fallbackAccount = refreshed.accounts[0] ?? null
      if (!fallbackCategory) {
        fallbackCategory = refreshed.categories.find((c) => c.type === 'income') ?? null
      }
    }

    if (!fallbackCategory) {
      await createFinanceCategory({
        workspace_id: workspaceId,
        name: 'Consultas (agenda)',
        type: 'income',
        color: '#10b981',
      })
      const refreshed = await getFinanceDashboard(workspaceId)
      fallbackCategory = refreshed.categories.find((c) => c.type === 'income') ?? null
    }

    if (!fallbackAccount || !fallbackCategory) {
      return {
        warning: 'Não foi possível criar conta/categoria automaticamente.',
        transactionId: null,
      }
    }

    const id = await createFinanceTransaction({
      workspace_id: workspaceId,
      account_id: fallbackAccount.id,
      category_id: fallbackCategory.id,
      recurrence_id: null,
      description: attendanceIncomeDescription(appointment),
      type: 'income',
      status: 'completed',
      amount,
      cost_center: appointment.doctor_name || null,
      transaction_date: new Date().toISOString(),
      created_by: createdByUserId,
    })
    return { transactionId: id }
  }

  const [categoryId, accountId] = await Promise.all([
    pickDefaultIncomeCategoryId(workspaceId),
    pickDefaultAccountId(workspaceId),
  ])

  if (!categoryId || !accountId) {
    return {
      warning: 'Não foi possível obter categoria ou conta padrão. Verifique o módulo Financeiro.',
      transactionId: null,
    }
  }

  const safeStart = appointment.starts_at
  const parsed = parseISO(safeStart)
  const txDateIso = isValid(parsed)
    ? `${format(parsed, 'yyyy-MM-dd')}T12:00:00.000Z`
    : new Date().toISOString()

  const id = await createFinanceTransaction({
    workspace_id: workspaceId,
    account_id: accountId,
    category_id: categoryId,
    recurrence_id: null,
    description: attendanceIncomeDescription(appointment),
    type: 'income',
    status: 'completed',
    amount,
    cost_center: appointment.doctor_name || null,
    transaction_date: txDateIso,
    created_by: createdByUserId,
  })

  return { transactionId: id }
}

export function nextPaymentStatusAfterCompareceu(
  current: MedicalAppointment['payment_status'],
  userConfirmedPaid: boolean
): MedicalAppointment['payment_status'] {
  if (current === 'pago') return 'pago'
  if (current === 'parcial') return userConfirmedPaid ? 'pago' : 'parcial'
  return userConfirmedPaid ? 'pago' : 'pendente'
}
