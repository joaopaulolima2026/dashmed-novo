import { supabase } from '@/lib/supabase'
import { mergeThreadFetchSeedJids, type EvolutionChat } from '@/lib/evolution-api'

export interface WhatsAppChatAiUpsertRow {
  workspace_id: string
  instance_name: string
  remote_jid: string
  ai_enabled: boolean
}

/**
 * Para cada conversa individual na inbox, gera linhas `whatsapp_chat_ai_state` com os
 * mesmos JIDs que o toggle por conversa grava (chat principal + threads fundidos / aliases).
 * Grupos (`@g.us`) são ignorados na ativação em massa.
 */
export function collectIndividualChatAiStateRows(
  workspaceId: string,
  instanceName: string,
  chats: EvolutionChat[],
  aiEnabled: boolean
): WhatsAppChatAiUpsertRow[] {
  const out: WhatsAppChatAiUpsertRow[] = []
  const seenJids = new Set<string>()
  for (const chat of chats) {
    if (chat.id.endsWith('@g.us')) continue
    const jids = [chat.id, ...mergeThreadFetchSeedJids(chat, chats)]
    for (const jid of jids) {
      if (!jid || seenJids.has(jid)) continue
      seenJids.add(jid)
      out.push({
        workspace_id: workspaceId,
        instance_name: instanceName,
        remote_jid: jid,
        ai_enabled: aiEnabled,
      })
    }
  }
  return out
}

export function countIndividualInboxChats(chats: EvolutionChat[]): number {
  return chats.filter((c) => !c.id.endsWith('@g.us')).length
}

const UPSERT_CHUNK = 220

export async function upsertWhatsAppChatAiStateRows(
  rows: WhatsAppChatAiUpsertRow[]
): Promise<{ error: string | null }> {
  for (let i = 0; i < rows.length; i += UPSERT_CHUNK) {
    const chunk = rows.slice(i, i + UPSERT_CHUNK)
    const { error } = await supabase
      .from('whatsapp_chat_ai_state')
      .upsert(chunk, { onConflict: 'workspace_id,remote_jid' })
    if (error) {
      const msg = /jwt|token|auth/i.test(error.message)
        ? 'Sessão expirada. Faça logout e login de novo.'
        : error.message
      return { error: msg }
    }
  }
  return { error: null }
}
