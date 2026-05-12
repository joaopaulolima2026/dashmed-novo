import { supabase } from '@/lib/supabase'
import type {
  FinanceAccount,
  FinanceCategory,
  FinanceDashboardData,
  FinanceRecurrence,
  FinanceTransaction,
} from '@/types/finance'

type FinanceStoreShape = FinanceDashboardData

const STORAGE_PREFIX = 'dashmed:finance'

function storageKey(workspaceId: string) {
  return `${STORAGE_PREFIX}:${workspaceId}`
}

function seedData(workspaceId: string): FinanceStoreShape {
  const now = new Date().toISOString()
  const catA = crypto.randomUUID()
  const catB = crypto.randomUUID()
  const catC = crypto.randomUUID()

  return {
    accounts: [],
    categories: [
      { id: catA, workspace_id: workspaceId, name: 'Vendas', type: 'income', color: '#22c55e', created_at: now },
      { id: catB, workspace_id: workspaceId, name: 'Taxas', type: 'expense', color: '#ef4444', created_at: now },
      { id: catC, workspace_id: workspaceId, name: 'Operacional', type: 'expense', color: '#a855f7', created_at: now },
    ],
    recurrences: [],
    transactions: [],
  }
}

function readLocalStore(workspaceId: string): FinanceStoreShape {
  const raw = localStorage.getItem(storageKey(workspaceId))
  if (!raw) return seedData(workspaceId)
  try {
    return JSON.parse(raw) as FinanceStoreShape
  } catch {
    return seedData(workspaceId)
  }
}

function writeLocalStore(workspaceId: string, data: FinanceStoreShape) {
  localStorage.setItem(storageKey(workspaceId), JSON.stringify(data))
}

function num(v: number | string): number {
  return typeof v === 'string' ? Number.parseFloat(v) : Number(v)
}

function normalizeTransaction(row: FinanceTransaction): FinanceTransaction {
  return { ...row, amount: num(row.amount as unknown as number | string) }
}

function normalizeAccount(row: FinanceAccount): FinanceAccount {
  return { ...row, balance: num(row.balance as unknown as number | string) }
}

function normalizeRecurrence(row: FinanceRecurrence): FinanceRecurrence {
  return { ...row, amount: num(row.amount as unknown as number | string) }
}

/** Variação no saldo da conta (só transações concluídas com conta vinculada). */
function transactionBalanceDelta(
  tx: Pick<FinanceTransaction, 'status' | 'type' | 'amount' | 'account_id'>
): number {
  if (tx.status !== 'completed' || !tx.account_id) return 0
  const amt = num(tx.amount as unknown as number | string)
  return tx.type === 'income' ? amt : -amt
}

function applyDeltaToStoreAccount(store: FinanceStoreShape, accountId: string | null, delta: number) {
  if (!accountId || delta === 0) return
  const i = store.accounts.findIndex((a) => a.id === accountId)
  if (i < 0) return
  store.accounts[i] = {
    ...store.accounts[i],
    balance: num(store.accounts[i].balance as unknown as number | string) + delta,
  }
}

function reconcileStoreBalances(store: FinanceStoreShape, before: FinanceTransaction, after: FinanceTransaction) {
  const bid = before.account_id
  const aid = after.account_id
  if (bid === aid) {
    applyDeltaToStoreAccount(store, aid, transactionBalanceDelta(after) - transactionBalanceDelta(before))
  } else {
    applyDeltaToStoreAccount(store, bid, -transactionBalanceDelta(before))
    applyDeltaToStoreAccount(store, aid, transactionBalanceDelta(after))
  }
}

async function adjustAccountBalanceSupabase(accountId: string | null, delta: number) {
  if (!accountId || delta === 0) return
  const { data, error } = await supabase.from('finance_accounts').select('balance').eq('id', accountId).single()
  if (error || !data) return
  const next = num(data.balance as unknown as number | string) + delta
  await supabase.from('finance_accounts').update({ balance: next }).eq('id', accountId)
}

async function reconcileSupabaseBalances(before: FinanceTransaction, after: FinanceTransaction) {
  const bid = before.account_id
  const aid = after.account_id
  if (bid === aid) {
    await adjustAccountBalanceSupabase(aid, transactionBalanceDelta(after) - transactionBalanceDelta(before))
  } else {
    await adjustAccountBalanceSupabase(bid, -transactionBalanceDelta(before))
    await adjustAccountBalanceSupabase(aid, transactionBalanceDelta(after))
  }
}

async function fetchTransactionSupabase(workspaceId: string, id: string): Promise<FinanceTransaction | null> {
  const { data, error } = await supabase
    .from('finance_transactions')
    .select('*')
    .eq('id', id)
    .eq('workspace_id', workspaceId)
    .maybeSingle()
  if (error || !data) return null
  return normalizeTransaction(data as FinanceTransaction)
}

/** Só memoriza sucesso — evita ficar em localStorage após erro pontual. */
let financeBackendReady: boolean | null = null

export async function isFinanceDatabaseAvailable(): Promise<boolean> {
  return hasBackend()
}

async function hasBackend(): Promise<boolean> {
  if (financeBackendReady === true) return true
  const { error } = await supabase.from('finance_accounts').select('id').limit(1)
  if (!error) {
    financeBackendReady = true
    return true
  }
  return false
}

export async function getFinanceDashboard(workspaceId: string): Promise<FinanceDashboardData> {
  if (!(await hasBackend())) {
    return readLocalStore(workspaceId)
  }

  const [accountsRes, categoriesRes, recurrencesRes, transactionsRes] = await Promise.all([
    supabase.from('finance_accounts').select('*').eq('workspace_id', workspaceId),
    supabase.from('finance_categories').select('*').eq('workspace_id', workspaceId),
    supabase.from('finance_recurrences').select('*').eq('workspace_id', workspaceId),
    supabase
      .from('finance_transactions')
      .select('*')
      .eq('workspace_id', workspaceId)
      .order('transaction_date', { ascending: false }),
  ])

  if (accountsRes.error || categoriesRes.error || recurrencesRes.error || transactionsRes.error) {
    throw new Error('Falha ao carregar dados financeiros.')
  }

  return {
    accounts: (accountsRes.data ?? []).map((r) => normalizeAccount(r as FinanceAccount)),
    categories: (categoriesRes.data ?? []) as FinanceCategory[],
    recurrences: (recurrencesRes.data ?? []).map((r) => normalizeRecurrence(r as FinanceRecurrence)),
    transactions: (transactionsRes.data ?? []).map((r) => normalizeTransaction(r as FinanceTransaction)),
  }
}

export async function createFinanceAccount(input: Omit<FinanceAccount, 'id' | 'created_at' | 'updated_at'>) {
  if (!(await hasBackend())) {
    const store = readLocalStore(input.workspace_id)
    const now = new Date().toISOString()
    store.accounts.unshift({ ...input, id: crypto.randomUUID(), created_at: now, updated_at: now })
    writeLocalStore(input.workspace_id, store)
    return
  }
  const { error } = await supabase.from('finance_accounts').insert(input)
  if (error) throw new Error('Falha ao criar conta.')
}

export async function updateFinanceAccount(
  workspaceId: string,
  id: string,
  patch: Partial<Pick<FinanceAccount, 'name' | 'bank_name' | 'balance'>>
) {
  if (!(await hasBackend())) {
    const store = readLocalStore(workspaceId)
    const now = new Date().toISOString()
    store.accounts = store.accounts.map((a) =>
      a.id === id ? { ...a, ...patch, updated_at: now } : a
    )
    writeLocalStore(workspaceId, store)
    return
  }
  const { error } = await supabase
    .from('finance_accounts')
    .update(patch)
    .eq('id', id)
    .eq('workspace_id', workspaceId)
  if (error) throw new Error('Falha ao atualizar conta.')
}

export async function deleteFinanceAccount(workspaceId: string, id: string) {
  if (!(await hasBackend())) {
    const store = readLocalStore(workspaceId)
    store.accounts = store.accounts.filter((a) => a.id !== id)
    store.transactions = store.transactions.map((t) =>
      t.account_id === id ? { ...t, account_id: null } : t
    )
    writeLocalStore(workspaceId, store)
    return
  }
  const { error } = await supabase
    .from('finance_accounts')
    .delete()
    .eq('id', id)
    .eq('workspace_id', workspaceId)
  if (error) throw new Error('Falha ao remover conta.')
}

export async function createFinanceCategory(input: Omit<FinanceCategory, 'id' | 'created_at'>) {
  if (!(await hasBackend())) {
    const store = readLocalStore(input.workspace_id)
    const taken = store.categories.some(
      (c) =>
        c.workspace_id === input.workspace_id &&
        c.name.trim().toLowerCase() === input.name.trim().toLowerCase()
    )
    if (taken) {
      throw new Error('Já existe uma categoria com este nome neste workspace.')
    }
    store.categories.unshift({ ...input, id: crypto.randomUUID(), created_at: new Date().toISOString() })
    writeLocalStore(input.workspace_id, store)
    return
  }
  const { error } = await supabase.from('finance_categories').insert(input)
  if (error) {
    if (error.code === '23505') {
      throw new Error('Já existe uma categoria com este nome neste workspace.')
    }
    throw new Error(error.message || 'Falha ao criar categoria.')
  }
}

export async function createFinanceRecurrence(
  input: Omit<FinanceRecurrence, 'id' | 'created_at' | 'updated_at'>
) {
  if (!(await hasBackend())) {
    const store = readLocalStore(input.workspace_id)
    const now = new Date().toISOString()
    store.recurrences.unshift({ ...input, id: crypto.randomUUID(), created_at: now, updated_at: now })
    writeLocalStore(input.workspace_id, store)
    return
  }
  const { error } = await supabase.from('finance_recurrences').insert(input)
  if (error) throw new Error('Falha ao criar recorrência.')
}

export async function updateFinanceRecurrence(
  workspaceId: string,
  id: string,
  patch: Partial<Pick<FinanceRecurrence, 'title' | 'amount' | 'type' | 'day_of_month' | 'is_active'>>
) {
  if (!(await hasBackend())) {
    const store = readLocalStore(workspaceId)
    const now = new Date().toISOString()
    store.recurrences = store.recurrences.map((r) =>
      r.id === id ? { ...r, ...patch, updated_at: now } : r
    )
    writeLocalStore(workspaceId, store)
    return
  }
  const { error } = await supabase
    .from('finance_recurrences')
    .update(patch)
    .eq('id', id)
    .eq('workspace_id', workspaceId)
  if (error) throw new Error('Falha ao atualizar recorrência.')
}

export async function deleteFinanceRecurrence(workspaceId: string, id: string) {
  if (!(await hasBackend())) {
    const store = readLocalStore(workspaceId)
    store.recurrences = store.recurrences.filter((r) => r.id !== id)
    store.transactions = store.transactions.map((t) =>
      t.recurrence_id === id ? { ...t, recurrence_id: null } : t
    )
    writeLocalStore(workspaceId, store)
    return
  }
  const { error } = await supabase
    .from('finance_recurrences')
    .delete()
    .eq('id', id)
    .eq('workspace_id', workspaceId)
  if (error) throw new Error('Falha ao remover recorrência.')
}

export async function createFinanceTransaction(
  input: Omit<FinanceTransaction, 'id' | 'created_at' | 'updated_at'>
): Promise<string> {
  if (!(await hasBackend())) {
    const store = readLocalStore(input.workspace_id)
    const now = new Date().toISOString()
    const id = crypto.randomUUID()
    const row = normalizeTransaction({
      ...input,
      id,
      created_at: now,
      updated_at: now,
    } as FinanceTransaction)
    store.transactions.unshift(row)
    applyDeltaToStoreAccount(store, row.account_id, transactionBalanceDelta(row))
    writeLocalStore(input.workspace_id, store)
    return id
  }
  const { data: inserted, error } = await supabase.from('finance_transactions').insert(input).select('*').single()
  if (error) {
    const hint =
      error.code === '42501' || error.code === 'PGRST301'
        ? 'Permissão negada ao gravar lançamento. '
        : ''
    throw new Error(`${hint}${error.message || 'Falha ao criar transação.'}`)
  }
  const row = normalizeTransaction(inserted as FinanceTransaction)
  await adjustAccountBalanceSupabase(row.account_id, transactionBalanceDelta(row))
  return row.id
}

export async function updateFinanceTransaction(
  workspaceId: string,
  id: string,
  patch: Partial<FinanceTransaction>
) {
  if (!(await hasBackend())) {
    const store = readLocalStore(workspaceId)
    const idx = store.transactions.findIndex((item) => item.id === id)
    if (idx < 0) return
    const before = normalizeTransaction(store.transactions[idx])
    const after = normalizeTransaction({ ...before, ...patch })
    reconcileStoreBalances(store, before, after)
    store.transactions[idx] = after
    writeLocalStore(workspaceId, store)
    return
  }
  const before = await fetchTransactionSupabase(workspaceId, id)
  if (!before) throw new Error('Transação não encontrada.')
  const after = normalizeTransaction({ ...before, ...patch })
  await reconcileSupabaseBalances(before, after)
  const { error } = await supabase
    .from('finance_transactions')
    .update(patch)
    .eq('id', id)
    .eq('workspace_id', workspaceId)
  if (error) throw new Error('Falha ao atualizar transação.')
}

export async function deleteFinanceTransaction(workspaceId: string, id: string) {
  if (!(await hasBackend())) {
    const store = readLocalStore(workspaceId)
    const row = store.transactions.find((item) => item.id === id)
    if (!row) return
    const norm = normalizeTransaction(row)
    applyDeltaToStoreAccount(store, norm.account_id, -transactionBalanceDelta(norm))
    store.transactions = store.transactions.filter((item) => item.id !== id)
    writeLocalStore(workspaceId, store)
    return
  }
  const before = await fetchTransactionSupabase(workspaceId, id)
  if (!before) return
  await adjustAccountBalanceSupabase(before.account_id, -transactionBalanceDelta(before))
  const { error } = await supabase
    .from('finance_transactions')
    .delete()
    .eq('id', id)
    .eq('workspace_id', workspaceId)
  if (error) throw new Error('Falha ao remover transação.')
}
