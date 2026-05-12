import { useEffect, useState } from 'react'

import { supabase } from '@/lib/supabase'

interface ChatAiStateRow {
  ai_enabled: boolean
}

/**
 * Estado IA por conversa. `remoteJids` deve incluir o chat.id E todos os JIDs irmãos
 * descobertos via `mergeThreadFetchSeedJids` — assim o webhook (que faz match exato)
 * encontra a linha correta independente de qual JID a Evolution usar na mensagem.
 */
export function useChatAiState(
  workspaceId: string | undefined,
  instanceName: string | undefined,
  remoteJids: readonly string[]
) {
  const [enabled, setEnabled] = useState(false)
  const [loading, setLoading] = useState(true)
  const [toggling, setToggling] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const jidsKey = remoteJids.join('|')

  useEffect(() => {
    let cancelled = false
    async function load() {
      if (!workspaceId || remoteJids.length === 0) {
        setEnabled(false)
        setLoading(false)
        return
      }
      /* Não reseta enabled durante refetch (aiJids cresce conforme mensagens chegam),
       * apenas atualiza ao concluir — evita flicker do botão toggle. */
      const { data } = await supabase
        .from('whatsapp_chat_ai_state')
        .select('ai_enabled')
        .eq('workspace_id', workspaceId)
        .in('remote_jid', remoteJids as string[])
      if (cancelled) return
      const rows = (data ?? []) as ChatAiStateRow[]
      setEnabled(rows.some((r) => r.ai_enabled))
      setLoading(false)
    }
    void load()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspaceId, jidsKey])

  async function toggle(next: boolean): Promise<boolean> {
    setError(null)
    if (!workspaceId || !instanceName) {
      setError('Workspace ou instância não disponível.')
      return false
    }
    if (remoteJids.length === 0) {
      setError('Aguarde as mensagens carregarem antes de ativar a IA.')
      return false
    }
    setToggling(true)
    const rows = remoteJids.map((jid) => ({
      workspace_id: workspaceId,
      instance_name: instanceName,
      remote_jid: jid,
      ai_enabled: next,
    }))
    const { error: upErr } = await supabase
      .from('whatsapp_chat_ai_state')
      .upsert(rows, { onConflict: 'workspace_id,remote_jid' })
    setToggling(false)
    if (upErr) {
      const msg = /jwt|token|auth/i.test(upErr.message)
        ? 'Sessão expirada. Faça logout e login de novo.'
        : `Não foi possível salvar: ${upErr.message}`
      setError(msg)
      return false
    }
    setEnabled(next)
    return true
  }

  return { enabled, loading, toggling, error, toggle }
}
