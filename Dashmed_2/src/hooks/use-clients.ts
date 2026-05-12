import { useCallback, useEffect, useMemo, useState } from 'react'

import {
  createClient,
  deleteClient,
  getClients,
  updateClient,
} from '@/services/client-service'
import type { Client, ClientDashboardData } from '@/types/client'

export function useClients(workspaceId: string | undefined) {
  const [data, setData] = useState<ClientDashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [operationError, setOperationError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('all')

  const refresh = useCallback(async () => {
    if (!workspaceId) return
    setLoading(true)
    setError(null)
    try {
      const result = await getClients(workspaceId)
      setData(result)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar clientes.')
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

  const filtered = useMemo(() => {
    const clients = data?.clients ?? []
    return clients.filter((c) => {
      if (statusFilter !== 'all' && c.status !== statusFilter) return false
      if (query.trim()) {
        const needle = query.toLowerCase()
        const hay = `${c.full_name} ${c.phone ?? ''} ${c.email ?? ''} ${c.preferred_doctor ?? ''}`.toLowerCase()
        if (!hay.includes(needle)) return false
      }
      return true
    })
  }, [data?.clients, query, statusFilter])

  const actions = useMemo(
    () => ({
      create: async (input: Omit<Client, 'id' | 'created_at' | 'updated_at'>) => {
        try {
          await createClient(input)
          setNotice('Cliente cadastrado com sucesso.')
          await refresh()
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Não foi possível cadastrar o cliente.'
          setOperationError(msg)
        }
      },
      update: async (id: string, patch: Partial<Client>) => {
        if (!workspaceId) return
        try {
          await updateClient(workspaceId, id, patch)
          setNotice('Cliente atualizado.')
          await refresh()
        } catch {
          setOperationError('Não foi possível atualizar o cliente.')
        }
      },
      remove: async (id: string) => {
        if (!workspaceId) return
        try {
          await deleteClient(workspaceId, id)
          setNotice('Cliente removido.')
          await refresh()
        } catch {
          setOperationError('Não foi possível remover o cliente.')
        }
      },
    }),
    [refresh, workspaceId]
  )

  return {
    data,
    loading,
    error,
    notice,
    operationError,
    query,
    setQuery,
    statusFilter,
    setStatusFilter,
    filtered,
    refresh,
    ...actions,
  }
}
