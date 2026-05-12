import { useCallback, useEffect, useMemo, useState } from 'react'

import {
  createFinanceAccount,
  createFinanceCategory,
  createFinanceRecurrence,
  createFinanceTransaction,
  deleteFinanceAccount,
  deleteFinanceRecurrence,
  deleteFinanceTransaction,
  getFinanceDashboard,
  updateFinanceAccount,
  updateFinanceRecurrence,
  updateFinanceTransaction,
} from '@/services/finance-service'
import type {
  DateRangeFilter,
  FinanceAccount,
  FinanceCategory,
  FinanceDashboardData,
  FinanceRecurrence,
  FinanceTransaction,
} from '@/types/finance'

export function useFinanceDashboard(workspaceId: string | undefined) {
  const [data, setData] = useState<FinanceDashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [period, setPeriod] = useState<DateRangeFilter>('30d')
  const [notice, setNotice] = useState<string | null>(null)
  const [operationError, setOperationError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    if (!workspaceId) return
    setLoading(true)
    setError(null)
    setOperationError(null)
    try {
      const response = await getFinanceDashboard(workspaceId)
      setData(response)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar dados financeiros.')
    } finally {
      setLoading(false)
    }
  }, [workspaceId])

  useEffect(() => {
    refresh()
  }, [refresh])

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(null), 3000)
    return () => window.clearTimeout(timer)
  }, [notice])

  useEffect(() => {
    if (!operationError) return
    const timer = window.setTimeout(() => setOperationError(null), 5200)
    return () => window.clearTimeout(timer)
  }, [operationError])

  const actions = useMemo(
    () => ({
      createAccount: async (payload: Omit<FinanceAccount, 'id' | 'created_at' | 'updated_at'>) => {
        if (!workspaceId) return
        try {
          await createFinanceAccount(payload)
          setNotice('Conta criada com sucesso.')
          await refresh()
        } catch {
          setOperationError('Não foi possível criar a conta.')
        }
      },
      updateAccount: async (
        id: string,
        patch: Partial<Pick<FinanceAccount, 'name' | 'bank_name' | 'balance'>>
      ) => {
        if (!workspaceId) return
        await updateFinanceAccount(workspaceId, id, patch)
        setNotice('Conta atualizada com sucesso.')
        await refresh()
      },
      deleteAccount: async (id: string) => {
        if (!workspaceId) return
        try {
          await deleteFinanceAccount(workspaceId, id)
          setNotice('Conta removida com sucesso.')
          await refresh()
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Erro ao remover conta.')
        }
      },
      createCategory: async (payload: Omit<FinanceCategory, 'id' | 'created_at'>) => {
        if (!workspaceId || payload.workspace_id !== workspaceId) {
          const msg = 'Selecione um workspace válido para criar categorias.'
          setOperationError(msg)
          throw new Error(msg)
        }
        try {
          await createFinanceCategory(payload)
          setNotice('Categoria criada com sucesso.')
          await refresh()
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Não foi possível criar a categoria.'
          setOperationError(msg)
          throw new Error(msg)
        }
      },
      createRecurrence: async (
        payload: Omit<FinanceRecurrence, 'id' | 'created_at' | 'updated_at'>
      ) => {
        if (!workspaceId) return
        try {
          await createFinanceRecurrence(payload)
          setNotice('Recorrência criada com sucesso.')
          await refresh()
        } catch {
          setOperationError('Não foi possível criar a recorrência.')
        }
      },
      updateRecurrence: async (
        id: string,
        patch: Partial<Pick<FinanceRecurrence, 'title' | 'amount' | 'type' | 'day_of_month' | 'is_active'>>
      ) => {
        if (!workspaceId) return
        await updateFinanceRecurrence(workspaceId, id, patch)
        setNotice('Recorrência atualizada com sucesso.')
        await refresh()
      },
      deleteRecurrence: async (id: string) => {
        if (!workspaceId) return
        try {
          await deleteFinanceRecurrence(workspaceId, id)
          setNotice('Recorrência removida com sucesso.')
          await refresh()
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Erro ao remover recorrência.')
        }
      },
      createTransaction: async (
        payload: Omit<FinanceTransaction, 'id' | 'created_at' | 'updated_at'>
      ) => {
        try {
          await createFinanceTransaction(payload)
          setNotice('Transação criada com sucesso.')
          await refresh()
        } catch {
          setOperationError('Não foi possível criar a transação.')
        }
      },
      updateTransaction: async (id: string, patch: Partial<FinanceTransaction>) => {
        if (!workspaceId) return
        try {
          await updateFinanceTransaction(workspaceId, id, patch)
          setNotice('Transação atualizada com sucesso.')
          await refresh()
        } catch {
          setOperationError('Não foi possível atualizar a transação.')
        }
      },
      deleteTransaction: async (id: string) => {
        if (!workspaceId) return
        try {
          await deleteFinanceTransaction(workspaceId, id)
          setNotice('Transação removida com sucesso.')
          await refresh()
        } catch {
          setOperationError('Não foi possível remover a transação.')
        }
      },
    }),
    [refresh, workspaceId]
  )

  return {
    data,
    loading,
    error,
    period,
    setPeriod,
    notice,
    operationError,
    refresh,
    ...actions,
  }
}
