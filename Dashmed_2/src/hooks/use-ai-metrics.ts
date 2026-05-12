import { useEffect, useState } from 'react'

import { useActiveWorkspace } from '@/hooks/use-workspaces'
import { supabase } from '@/lib/supabase'

export interface AiMetrics {
  /** Mensagens enviadas pela IA nos últimos 30 dias. */
  repliesLast30d: number
  /** Mensagens enviadas pela IA nas últimas 24h. */
  repliesLast24h: number
  /** Consultas agendadas via IA (origem ai_whatsapp) — total. */
  appointmentsViaAi: number
  /** Conversas com toggle IA ativo neste workspace (distinct contato lógico). */
  activeChats: number
}

const ZERO: AiMetrics = {
  repliesLast30d: 0,
  repliesLast24h: 0,
  appointmentsViaAi: 0,
  activeChats: 0,
}

export function useAiMetrics() {
  const workspace = useActiveWorkspace()
  const [metrics, setMetrics] = useState<AiMetrics>(ZERO)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  async function load() {
    if (!workspace) {
      setMetrics(ZERO)
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)
    const now = Math.floor(Date.now() / 1000)
    const tsLast30d = now - 30 * 24 * 3600
    const tsLast24h = now - 24 * 3600

    const [r30, r24, apt, chats] = await Promise.all([
      supabase
        .from('whatsapp_messages')
        .select('wa_message_id', { count: 'exact', head: true })
        .eq('workspace_id', workspace.id)
        .eq('is_ai_reply', true)
        .gte('message_timestamp', tsLast30d),
      supabase
        .from('whatsapp_messages')
        .select('wa_message_id', { count: 'exact', head: true })
        .eq('workspace_id', workspace.id)
        .eq('is_ai_reply', true)
        .gte('message_timestamp', tsLast24h),
      supabase
        .from('medical_appointments')
        .select('id', { count: 'exact', head: true })
        .eq('workspace_id', workspace.id)
        .eq('created_via', 'ai_whatsapp'),
      supabase
        .from('whatsapp_chat_ai_state')
        .select('remote_jid', { count: 'exact', head: true })
        .eq('workspace_id', workspace.id)
        .eq('ai_enabled', true),
    ])

    const firstError = [r30, r24, apt, chats].find((x) => x.error)?.error
    if (firstError) {
      setError(firstError.message)
      setLoading(false)
      return
    }

    setMetrics({
      repliesLast30d: r30.count ?? 0,
      repliesLast24h: r24.count ?? 0,
      appointmentsViaAi: apt.count ?? 0,
      activeChats: chats.count ?? 0,
    })
    setLoading(false)
  }

  useEffect(() => {
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspace?.id])

  return { metrics, loading, error, reload: load }
}
