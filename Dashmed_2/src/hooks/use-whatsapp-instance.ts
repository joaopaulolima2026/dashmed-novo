import { useEffect, useState } from 'react'

import { supabase } from '@/lib/supabase'
import {
  fetchInstanceStatus,
  isEvolutionConfigured,
  type EvolutionInstance,
} from '@/lib/evolution-api'
import { useActiveWorkspace } from '@/hooks/use-workspaces'

export interface WhatsAppInstanceRow {
  id: string
  workspace_id: string
  instance_name: string
  display_name: string | null
  created_at: string
  updated_at: string
}

export function useWhatsAppInstance() {
  const workspace = useActiveWorkspace()
  const [row, setRow] = useState<WhatsAppInstanceRow | null>(null)
  const [status, setStatus] = useState<EvolutionInstance | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  async function reload() {
    if (!workspace) {
      setRow(null)
      setStatus(null)
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)

    const { data, error: dbErr } = await supabase
      .from('whatsapp_instances')
      .select('*')
      .eq('workspace_id', workspace.id)
      .maybeSingle()

    if (dbErr) {
      setError(dbErr.message)
      setLoading(false)
      return
    }

    const instanceRow = data as WhatsAppInstanceRow | null
    setRow(instanceRow)

    if (instanceRow) {
      if (!isEvolutionConfigured()) {
        setStatus(null)
        setError(
          'Defina VITE_EVOLUTION_API_URL e VITE_EVOLUTION_API_KEY no .env para consultar o estado da instância.'
        )
      } else {
        try {
          const st = await fetchInstanceStatus(instanceRow.instance_name)
          setStatus(st)
        } catch (e) {
          setStatus(null)
          setError(e instanceof Error ? e.message : 'Falha ao consultar Evolution API.')
        }
      }
    } else {
      setStatus(null)
    }

    setLoading(false)
  }

  useEffect(() => {
    void reload()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspace?.id])

  async function saveInstance(instanceName: string, displayName?: string) {
    if (!workspace) return false
    const trimmed = instanceName.trim()
    if (!trimmed) return false

    const payload = {
      workspace_id: workspace.id,
      instance_name: trimmed,
      display_name: displayName?.trim() || null,
    }

    const { error: upsertErr } = await supabase
      .from('whatsapp_instances')
      .upsert(payload, { onConflict: 'workspace_id' })

    if (upsertErr) {
      setError(upsertErr.message)
      return false
    }

    await reload()
    return true
  }

  async function removeInstance() {
    if (!workspace || !row) return
    await supabase
      .from('whatsapp_instances')
      .delete()
      .eq('workspace_id', workspace.id)
    setRow(null)
    setStatus(null)
  }

  return { row, status, loading, error, reload, saveInstance, removeInstance }
}
