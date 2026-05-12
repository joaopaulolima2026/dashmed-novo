import {
  collapseDuplicateChatIds,
  enrichChatsWithContacts,
  fetchChatsStrict,
  fetchEvolutionContactsMap,
  mergeSplitWhatsappInboxThreads,
  type EvolutionChat,
} from '@/lib/evolution-api'
import { useWhatsAppChatsSyncStore } from '@/stores/whatsapp-chats-sync-store'

const inflight = new Map<string, Promise<EvolutionChat[]>>()

function isSelectableWhatsappChat(c: EvolutionChat): boolean {
  const id = c.id
  return (
    id.length > 0 &&
    (id.endsWith('@s.whatsapp.net') ||
      id.endsWith('@g.us') ||
      id.endsWith('@lid') ||
      id.endsWith('@c.us'))
  )
}

export function inboxFilterAndSortChats(data: EvolutionChat[]): EvolutionChat[] {
  const filtered = data.filter(isSelectableWhatsappChat)
  const collapsed = collapseDuplicateChatIds(filtered)
  const merged = mergeSplitWhatsappInboxThreads(collapsed)
  return merged.sort((a, b) => {
    const ta = a.lastMessage?.messageTimestamp ?? 0
    const tb = b.lastMessage?.messageTimestamp ?? 0
    return tb - ta
  })
}

/** Atualização periódica da lista sem barra de progresso (polling).
 *  Enriquece com `findContacts` (nomes/fotos que `findChats` não preenche). */
export async function refreshInboxQuietly(instanceName: string): Promise<EvolutionChat[]> {
  try {
    const [chats, contactsMap] = await Promise.all([
      fetchChatsStrict(instanceName),
      fetchEvolutionContactsMap(instanceName),
    ])
    return inboxFilterAndSortChats(enrichChatsWithContacts(chats, contactsMap))
  } catch {
    return []
  }
}

function filterAndSortChats(data: EvolutionChat[]): EvolutionChat[] {
  return inboxFilterAndSortChats(data)
}

/**
 * Busca chats na Evolution API e atualiza `useWhatsAppChatsSyncStore` com uma
 * barra de progresso estimada (a API não envia progresso por mensagem).
 * Pedidos em duplicado para o mesmo workspace+instância partilham a mesma promise.
 */
export function loadWhatsAppChatsSynced(
  workspaceId: string,
  instanceName: string
): Promise<EvolutionChat[]> {
  const key = `${workspaceId}:${instanceName}`
  const existing = inflight.get(key)
  if (existing) return existing

  const promise = (async (): Promise<EvolutionChat[]> => {
    const store = useWhatsAppChatsSyncStore.getState()
    store.reset()
    store.setSyncing(workspaceId)

    const tick = window.setInterval(() => {
      const { phase, progress, setProgress } = useWhatsAppChatsSyncStore.getState()
      if (phase !== 'syncing') return
      const bump = Math.random() * 6 + 2
      setProgress(Math.min(progress + bump, 88))
    }, 420)

    try {
      const [raw, contactsMap] = await Promise.all([
        fetchChatsStrict(instanceName),
        fetchEvolutionContactsMap(instanceName),
      ])
      const chats = filterAndSortChats(enrichChatsWithContacts(raw, contactsMap))
      useWhatsAppChatsSyncStore.getState().setDone(chats.length)
      return chats
    } catch (e) {
      const msg =
        e instanceof Error ? e.message : 'Falha ao carregar conversas do WhatsApp.'
      useWhatsAppChatsSyncStore.getState().setError(msg)
      return []
    } finally {
      clearInterval(tick)
    }
  })()

  inflight.set(key, promise)
  void promise.finally(() => {
    inflight.delete(key)
  })

  return promise
}
