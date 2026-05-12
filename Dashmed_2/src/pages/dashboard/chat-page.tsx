import {
  Bot,
  Image as ImageIcon,
  MessageSquare,
  Mic,
  Paperclip,
  Phone,
  RefreshCw,
  Search,
  Send,
  Settings,
  Square,
  Wifi,
  WifiOff,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'

import { MessageBubble } from '@/components/chat/message-bubble'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useActiveWorkspace } from '@/hooks/use-workspaces'
import {
  loadWhatsAppChatsSynced,
  refreshInboxQuietly,
} from '@/lib/whatsapp-chats-sync'
import {
  fetchMergedThreadMessages,
  formatPhone,
  isEvolutionConfigured,
  jidToPhone,
  markChatAsRead,
  shouldApplyCanonicalRemap,
  mergeThreadFetchSeedJids,
  preferredOutboundJidFromThread,
  remapInboxOpenedChatToCanonical,
  sendTextMessage,
  type EvolutionChat,
  type EvolutionMessage,
} from '@/lib/evolution-api'
import { sendAudioBlob, sendMediaFile } from '@/lib/evolution-media'
import { useWhatsAppInstance } from '@/hooks/use-whatsapp-instance'
import { useChatAiState } from '@/hooks/use-chat-ai-state'
import { supabase } from '@/lib/supabase'
import { cn } from '@/lib/utils'

interface WhatsAppMessageRow {
  instance_name: string
  wa_message_id: string
  remote_jid: string
  from_me: boolean
  message_type: string | null
  body: string | null
  raw_message: Record<string, unknown> | null
  push_name: string | null
  status: string | null
  message_timestamp: number
}

function rowToEvolutionMessage(row: WhatsAppMessageRow): EvolutionMessage {
  const message =
    row.raw_message && typeof row.raw_message === 'object'
      ? (row.raw_message as EvolutionMessage['message'])
      : row.body
        ? { conversation: row.body }
        : undefined
  return {
    key: { id: row.wa_message_id, remoteJid: row.remote_jid, fromMe: row.from_me },
    message,
    messageType: row.message_type ?? undefined,
    messageTimestamp: row.message_timestamp,
    pushName: row.push_name ?? undefined,
    status: row.status ?? undefined,
  }
}

function formatTimestamp(ts: number): string {
  const d = new Date(ts * 1000)
  const now = new Date()
  const isToday =
    d.getDate() === now.getDate() &&
    d.getMonth() === now.getMonth() &&
    d.getFullYear() === now.getFullYear()
  if (isToday)
    return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
}

function chatDisplayName(chat: EvolutionChat): string {
  return chat.name?.trim() || chat.pushName?.trim() || formatPhone(chat.id)
}

function chatLastText(chat: EvolutionChat): string {
  const m = chat.lastMessage?.message
  if (!m) return ''
  return (m.conversation ?? m.extendedTextMessage?.text ?? '').slice(0, 60)
}

function WaAvatar({
  chat,
  className,
  fallbackClassName,
}: {
  chat: EvolutionChat
  className?: string
  fallbackClassName?: string
}) {
  const [picFailed, setPicFailed] = useState(false)
  useEffect(() => {
    setPicFailed(false)
  }, [chat.id, chat.profilePictureUrl])

  const raw = chat.profilePictureUrl?.trim()
  const safeRaw =
    raw &&
    (raw.startsWith('http://') ||
      raw.startsWith('https://') ||
      raw.startsWith('data:'))
      ? raw
      : undefined
  const src = picFailed || !safeRaw ? undefined : safeRaw

  return (
    <Avatar className={cn(className, 'shrink-0')}>
      {src ? (
        <AvatarImage src={src} alt="" onError={() => setPicFailed(true)} />
      ) : null}
      <AvatarFallback className={fallbackClassName}>
        {chatDisplayName(chat).slice(0, 2).toUpperCase()}
      </AvatarFallback>
    </Avatar>
  )
}

// ─── ContactList ──────────────────────────────────────────────────────────────

interface ContactListProps {
  chats: EvolutionChat[]
  selectedJid: string | null
  search: string
  onSearch: (v: string) => void
  onSelect: (chat: EvolutionChat) => void
  loading: boolean
  onRefresh: () => void
  instanceConnected: boolean
}

function ContactList({
  chats,
  selectedJid,
  search,
  onSearch,
  onSelect,
  loading,
  onRefresh,
  instanceConnected,
}: ContactListProps) {
  const filtered = chats.filter((c) => {
    const name = chatDisplayName(c).toLowerCase()
    const phone = jidToPhone(c.id)
    return name.includes(search.toLowerCase()) || phone.includes(search)
  })

  return (
    <div className="flex h-full w-full flex-col border-r">
      <div className="flex items-center justify-between gap-2 border-b px-3 py-2">
        <span className="text-sm font-medium">Conversas</span>
        <div className="flex items-center gap-1.5">
          <span
            className={cn(
              'flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium',
              instanceConnected
                ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400'
                : 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400'
            )}
          >
            {instanceConnected ? (
              <Wifi className="h-2.5 w-2.5" />
            ) : (
              <WifiOff className="h-2.5 w-2.5" />
            )}
            {instanceConnected ? 'Conectado' : 'Offline'}
          </span>
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            onClick={onRefresh}
            disabled={loading}
          >
            <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
          </Button>
        </div>
      </div>

      <div className="px-3 py-2">
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="h-8 pl-8 text-sm"
            placeholder="Buscar contato..."
            value={search}
            onChange={(e) => onSearch(e.target.value)}
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        {loading && filtered.length === 0 ? (
          <div className="py-12 text-center text-xs text-muted-foreground">
            Carregando conversas…
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center text-xs text-muted-foreground">
            Nenhuma conversa encontrada.
          </div>
        ) : (
          filtered.map((chat) => {
            const isGroup = chat.id.endsWith('@g.us')
            const ts = chat.lastMessage?.messageTimestamp
            const preview = chatLastText(chat)
            const fromMe = chat.lastMessage?.key?.fromMe

            return (
              <button
                key={chat.id}
                onClick={() => onSelect(chat)}
                className={cn(
                  'flex w-full items-center gap-3 px-3 py-3 text-left transition-colors hover:bg-muted/60',
                  selectedJid === chat.id && 'bg-primary/10'
                )}
              >
                <WaAvatar chat={chat} className="h-10 w-10" fallbackClassName="text-xs" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-1">
                    <span className="truncate text-sm font-medium leading-tight">
                      {chatDisplayName(chat)}
                      {isGroup && (
                        <span className="ml-1 text-[10px] text-muted-foreground">
                          Grupo
                        </span>
                      )}
                    </span>
                    {ts && (
                      <span className="shrink-0 text-[10px] text-muted-foreground">
                        {formatTimestamp(ts)}
                      </span>
                    )}
                  </div>
                  {preview && (
                    <p className="truncate text-xs text-muted-foreground">
                      {fromMe && (
                        <span className="mr-0.5 text-primary">Você: </span>
                      )}
                      {preview}
                    </p>
                  )}
                </div>
                {(chat.unreadMessages ?? 0) > 0 && (
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary text-[10px] font-semibold text-primary-foreground">
                    {chat.unreadMessages}
                  </span>
                )}
              </button>
            )
          })
        )}
      </div>
    </div>
  )
}

// ─── ConversationPane ─────────────────────────────────────────────────────────

interface ConversationPaneProps {
  chat: EvolutionChat
  instanceName: string
  workspaceId: string
  allChats: EvolutionChat[]
  onThreadCanonicalResolved?: (openedListJid: string, canonicalJid: string) => void
}

function ConversationPane({
  chat,
  instanceName,
  workspaceId,
  allChats,
  onThreadCanonicalResolved,
}: ConversationPaneProps) {
  const activeWorkspace = useActiveWorkspace()
  const aiAvailable = Boolean(activeWorkspace?.ai_enabled)
  const [messages, setMessages] = useState<EvolutionMessage[]>([])
  const [loadingMsgs, setLoadingMsgs] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState<string | null>(null)
  /** JIDs descobertos no Supabase via push_name (cobre caso `@lid` no inbox vs BR PN
   *  no webhook — Evolution usa JIDs distintos pra mesma pessoa). */
  const [supabaseSiblingJids, setSupabaseSiblingJids] = useState<string[]>([])
  const bottomRef = useRef<HTMLDivElement>(null)
  /** JIDs distintos vistos nas mensagens carregadas — usados como seed extra do filtro
   *  Realtime para cobrir o caso "chat.id é @lid mas mensagens chegam em BR PN". */
  const messagesJidsRef = useRef<Set<string>>(new Set())
  /** Snapshot mutável de `supabaseSiblingJids` usado dentro do handler Realtime
   *  (que tem closure no momento do subscribe — o ref garante leitura atual). */
  const supabaseSiblingJidsRef = useRef<string[]>([])
  /** Estado IA é gravado por JID. Inclui chat.id + JIDs irmãos do inbox + JIDs vistos
   *  nas mensagens já carregadas + irmãos descobertos via push_name no Supabase —
   *  assim o toggle escreve em todos e o webhook (match exato) acerta independente
   *  de qual JID a Evolution usar. */
  const aiJids = Array.from(
    new Set<string>([
      chat.id,
      ...mergeThreadFetchSeedJids(chat, allChats),
      ...messages.map((m) => m.key.remoteJid).filter((j): j is string => Boolean(j)),
      ...supabaseSiblingJids,
    ])
  )
  const ai = useChatAiState(workspaceId, instanceName, aiJids)
  /** JID canónico do thread (derivado das keys das mensagens; a lista pode trazer PN corrompido). */
  const effectiveRemoteJidRef = useRef(chat.id)
  const chatRef = useRef(chat)
  const allChatsRef = useRef(allChats)
  /** Só dispara o remap canónico DEPOIS da carga inicial — evita refire infinito do effect. */
  const initialLoadDoneRef = useRef(false)
  chatRef.current = chat
  allChatsRef.current = allChats

  useEffect(() => {
    effectiveRemoteJidRef.current = chat.id
  }, [chat.id])

  async function loadMessages() {
    try {
      setLoadError(null)
      const c = chatRef.current
      const inbox = allChatsRef.current
      const linked = mergeThreadFetchSeedJids(c, inbox)
      const msgs = await fetchMergedThreadMessages(instanceName, c.id, linked, 180)
      const outbound = preferredOutboundJidFromThread(msgs, c.id)
      effectiveRemoteJidRef.current = outbound

      const sorted = [...msgs].sort((a, b) => a.messageTimestamp - b.messageTimestamp)
      setMessages(sorted)

      /* Remap só DEPOIS de mostrar mensagens (e nunca durante a carga inicial)
       * — caso contrário, mudar chat.id refire o effect e zera o loading. */
      if (
        initialLoadDoneRef.current &&
        msgs.length > 0 &&
        shouldApplyCanonicalRemap(c.id, outbound)
      ) {
        onThreadCanonicalResolved?.(c.id, outbound)
      }
    } catch (e) {
      if (import.meta.env.DEV)
        console.warn('[WhatsApp Conversas] falha ao carregar mensagens', e)
      setMessages([])
      setLoadError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoadingMsgs(false)
      initialLoadDoneRef.current = true
    }
  }

  useEffect(() => {
    setLoadingMsgs(true)
    setMessages([])
    setSendError(null)
    setLoadError(null)
    setSupabaseSiblingJids([])
    supabaseSiblingJidsRef.current = []
    effectiveRemoteJidRef.current = chat.id
    initialLoadDoneRef.current = false
    void loadMessages()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chat.id, instanceName])

  /** Descobre JIDs irmãos no Supabase via push_name. Cobre o caso onde Evolution
   *  expõe `@lid` na inbox mas o webhook recebe BR PN (`@s.whatsapp.net`).
   *  Match exato por push_name (case-sensitive) — evita cross-contamination que a
   *  heurística por dígitos causava entre contatos diferentes. */
  useEffect(() => {
    if (!workspaceId || chat.id.endsWith('@g.us')) return
    const knownJids = new Set<string>([
      chat.id,
      ...mergeThreadFetchSeedJids(chat, allChats),
      ...messages.map((m) => m.key.remoteJid).filter((j): j is string => Boolean(j)),
    ])
    /* push_name preferido: do chat (Evolution) ou da primeira mensagem inbound. */
    const incomingPushName =
      chat.pushName?.trim() ||
      chat.name?.trim() ||
      messages.find((m) => !m.key.fromMe && m.pushName?.trim())?.pushName?.trim() ||
      ''
    if (!incomingPushName) return

    let cancelled = false
    void (async () => {
      const { data } = await supabase
        .from('whatsapp_messages')
        .select('remote_jid')
        .eq('workspace_id', workspaceId)
        .eq('instance_name', instanceName)
        .eq('from_me', false)
        .eq('push_name', incomingPushName)
        .not('remote_jid', 'like', '%@g.us')
        .limit(50)
      if (cancelled || !data) return
      const found = new Set<string>()
      for (const row of data as { remote_jid: string }[]) {
        if (row.remote_jid && !knownJids.has(row.remote_jid)) found.add(row.remote_jid)
      }
      if (found.size > 0) {
        const arr = Array.from(found)
        setSupabaseSiblingJids(arr)
        supabaseSiblingJidsRef.current = arr
      }
    })()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspaceId, instanceName, chat.id, chat.pushName, chat.name, messages.length])

  /* Realtime: novas mensagens chegam pelo webhook Evolution → tabela whatsapp_messages.
   * Filtra por workspace e cruza com os JIDs irmãos do thread aberto (PN corrompido + @lid). */
  useEffect(() => {
    if (!workspaceId) return
    const channel = supabase
      .channel(`wa-thread-${workspaceId}-${chat.id}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'whatsapp_messages',
          filter: `workspace_id=eq.${workspaceId}`,
        },
        (payload) => {
          const row = payload.new as WhatsAppMessageRow
          if (row.instance_name !== instanceName) return
          const c = chatRef.current
          const seedJids = new Set<string>([
            c.id,
            ...mergeThreadFetchSeedJids(c, allChatsRef.current),
            /* JIDs vistos no thread aberto (após initial load + atualizações).
             * Cobre o caso "chat.id é @lid mas mensagens chegam em BR PN" sem precisar
             * de heurística cross-contato (que confundia contatos diferentes). */
            ...messagesJidsRef.current,
            /* Irmãos descobertos no Supabase via push_name — pega JIDs que o webhook
             * usa mas que ainda não apareceram no thread aberto. */
            ...supabaseSiblingJidsRef.current,
          ])
          if (!seedJids.has(row.remote_jid)) return
          const incoming = rowToEvolutionMessage(row)
          setMessages((prev) => {
            const dupIdx = prev.findIndex(
              (m) => m.key.id === incoming.key.id && m.key.fromMe === incoming.key.fromMe
            )
            if (dupIdx >= 0) {
              const next = [...prev]
              next[dupIdx] = incoming
              return next
            }
            return [...prev, incoming].sort(
              (a, b) => a.messageTimestamp - b.messageTimestamp
            )
          })
        }
      )
      .subscribe()

    return () => {
      void supabase.removeChannel(channel)
    }
  }, [workspaceId, chat.id, instanceName])

  useEffect(() => {
    const onFocus = () => void loadMessages()
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chat.id, instanceName])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
    /* Mantém seed Realtime atualizado com cada novo JID que aparece nas mensagens. */
    const next = new Set<string>()
    for (const m of messages) {
      const j = m.key.remoteJid
      if (j) next.add(j)
    }
    messagesJidsRef.current = next
  }, [messages])

  async function handleSend() {
    const trimmed = text.trim()
    if (!trimmed || sending) return
    setSending(true)
    setSendError(null)
    setText('')
    const result = await sendTextMessage(
      instanceName,
      effectiveRemoteJidRef.current,
      trimmed
    )
    if (result.ok === false) {
      setSendError(result.error)
      setText(trimmed)
      setSending(false)
      return
    }

    const optimistic: EvolutionMessage = {
      key: {
        id: result.key.id,
        remoteJid: effectiveRemoteJidRef.current,
        fromMe: true,
      },
      message: { conversation: trimmed },
      messageTimestamp: Math.floor(Date.now() / 1000),
    }
    setMessages((prev) =>
      [...prev, optimistic].sort((a, b) => a.messageTimestamp - b.messageTimestamp)
    )
    setSending(false)
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      void handleSend()
    }
  }

  // ── Mídia: imagens / docs ──────────────────────────────────────────────────
  const imageInputRef = useRef<HTMLInputElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  async function handleSendMediaFile(file: File) {
    setSending(true)
    setSendError(null)
    const result = await sendMediaFile(
      instanceName,
      effectiveRemoteJidRef.current,
      file,
      text.trim() || undefined
    )
    if (!result.ok) {
      setSendError(result.error)
      setSending(false)
      return
    }
    setText('')
    setSending(false)
  }

  // ── Áudio: MediaRecorder ───────────────────────────────────────────────────
  const [recording, setRecording] = useState(false)
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const audioChunksRef = useRef<Blob[]>([])

  async function startRecording() {
    setSendError(null)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const recorder = new MediaRecorder(stream)
      audioChunksRef.current = []

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data)
      }
      recorder.onstop = async () => {
        // Para todas as faixas para soltar o microfone
        stream.getTracks().forEach((t) => t.stop())
        const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' })
        audioChunksRef.current = []
        if (blob.size === 0) {
          setRecording(false)
          return
        }
        setSending(true)
        const result = await sendAudioBlob(
          instanceName,
          effectiveRemoteJidRef.current,
          blob
        )
        setRecording(false)
        if (!result.ok) {
          setSendError(result.error)
          setSending(false)
          return
        }
        setSending(false)
      }

      mediaRecorderRef.current = recorder
      recorder.start()
      setRecording(true)
    } catch (e) {
      setSendError(
        e instanceof Error
          ? `Microfone indisponível: ${e.message}`
          : 'Microfone indisponível.'
      )
    }
  }

  function stopRecording() {
    const r = mediaRecorderRef.current
    if (r && r.state !== 'inactive') r.stop()
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 border-b px-4 py-2.5">
        <WaAvatar chat={chat} className="h-9 w-9" fallbackClassName="text-xs" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold leading-tight">
            {chatDisplayName(chat)}
          </p>
          <p className="flex items-center gap-1 text-xs text-muted-foreground">
            <Phone className="h-2.5 w-2.5" />
            {formatPhone(chat.id)}
          </p>
        </div>
        {aiAvailable && (
          <div className="flex shrink-0 flex-col items-end gap-0.5">
            <button
              type="button"
              role="switch"
              aria-checked={ai.enabled}
              disabled={ai.loading || ai.toggling}
              onClick={() => void ai.toggle(!ai.enabled)}
              title={ai.enabled ? 'IA respondendo — clique para desligar' : 'Ligar IA para esta conversa'}
              className={cn(
                'flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors',
                ai.enabled
                  ? 'border-primary/40 bg-primary/15 text-primary'
                  : 'border-border text-muted-foreground hover:bg-muted/60',
                (ai.loading || ai.toggling) && 'opacity-60'
              )}
            >
              <Bot className="h-3.5 w-3.5" />
              IA {ai.enabled ? 'ligada' : 'desligada'}
            </button>
            {ai.error && (
              <span
                className="max-w-[220px] truncate text-[10px] text-destructive"
                title={ai.error}
              >
                {ai.error}
              </span>
            )}
          </div>
        )}
      </div>

      <div className="flex-1 space-y-1 overflow-y-auto px-4 py-3">
        {loadingMsgs ? (
          <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
            Carregando mensagens…
          </div>
        ) : loadError ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
            <p className="text-xs text-destructive">{loadError}</p>
            <Button variant="outline" size="sm" onClick={() => void loadMessages()}>
              Tentar novamente
            </Button>
          </div>
        ) : messages.length === 0 ? (
          <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
            Nenhuma mensagem ainda.
          </div>
        ) : (
          messages.map((msg, msgIndex) => (
            <MessageBubble
              key={`msg-${msg.key.id}-${msg.key.fromMe ? 'me' : 'them'}-${msg.messageTimestamp}-${msgIndex}`}
              msg={msg}
              instanceName={instanceName}
              formatTimestamp={formatTimestamp}
            />
          ))
        )}
        <div ref={bottomRef} />
      </div>

      <div className="space-y-2 border-t px-4 py-3">
        {sendError && (
          <p className="text-xs text-destructive">{sendError}</p>
        )}
        {recording && (
          <p className="flex items-center gap-1.5 text-xs text-red-600 dark:text-red-400">
            <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-red-500" />
            Gravando áudio… clique no botão vermelho para enviar.
          </p>
        )}
        <div className="flex items-center gap-2">
          <input
            ref={imageInputRef}
            type="file"
            accept="image/*,video/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) void handleSendMediaFile(f)
              e.target.value = ''
            }}
          />
          <input
            ref={fileInputRef}
            type="file"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) void handleSendMediaFile(f)
              e.target.value = ''
            }}
          />

          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => imageInputRef.current?.click()}
            disabled={sending || recording}
            title="Enviar imagem ou vídeo"
          >
            <ImageIcon className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => fileInputRef.current?.click()}
            disabled={sending || recording}
            title="Enviar arquivo"
          >
            <Paperclip className="h-4 w-4" />
          </Button>

          <Input
            className="flex-1"
            placeholder={recording ? 'Gravando áudio…' : 'Digite uma mensagem…'}
            value={text}
            onChange={(e) => {
              setText(e.target.value)
              if (sendError) setSendError(null)
            }}
            onKeyDown={handleKeyDown}
            disabled={sending || recording}
            autoComplete="off"
          />

          {text.trim() ? (
            <Button
              size="icon"
              onClick={() => void handleSend()}
              disabled={sending}
              title="Enviar mensagem"
            >
              <Send className="h-4 w-4" />
            </Button>
          ) : recording ? (
            <Button
              size="icon"
              variant="destructive"
              onClick={() => stopRecording()}
              title="Parar gravação e enviar"
            >
              <Square className="h-4 w-4 fill-current" />
            </Button>
          ) : (
            <Button
              size="icon"
              variant="ghost"
              onClick={() => void startRecording()}
              disabled={sending}
              title="Gravar áudio"
            >
              <Mic className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}

// ─── ChatPage ─────────────────────────────────────────────────────────────────

export function ChatPage() {
  const workspace = useActiveWorkspace()
  const { row: instance, status, loading: instanceLoading } = useWhatsAppInstance()
  const [chats, setChats] = useState<EvolutionChat[]>([])
  const [loadingChats, setLoadingChats] = useState(false)
  const [selectedChat, setSelectedChat] = useState<EvolutionChat | null>(null)
  const [search, setSearch] = useState('')

  const handleThreadCanonical = useCallback(
    (openedListJid: string, canonicalJid: string) => {
      setChats((prev) => remapInboxOpenedChatToCanonical(prev, openedListJid, canonicalJid))
      setSelectedChat((sel) => {
        if (!sel || sel.id !== openedListJid) return sel
        const merged = remapInboxOpenedChatToCanonical([sel], openedListJid, canonicalJid)
        return merged[0] ?? sel
      })
    },
    []
  )

  async function loadChats() {
    if (!instance || !workspace || !isEvolutionConfigured()) return
    setLoadingChats(true)
    try {
      const sorted = await loadWhatsAppChatsSynced(workspace.id, instance.instance_name)
      setChats(sorted)
    } catch {
      setChats([])
    } finally {
      setLoadingChats(false)
    }
  }

  useEffect(() => {
    if (instance && isEvolutionConfigured()) void loadChats()
    else setChats([])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [instance?.instance_name, workspace?.id])

  useEffect(() => {
    if (!instance?.instance_name || !isEvolutionConfigured()) return
    const tick = window.setInterval(() => {
      void refreshInboxQuietly(instance.instance_name)
        .then(setChats)
        .catch(() => {})
    }, 12000)
    return () => clearInterval(tick)
  }, [instance?.instance_name])

  useEffect(() => {
    setSelectedChat((sel) => {
      if (!sel) return sel
      return chats.find((c) => c.id === sel.id) ?? sel
    })
  }, [chats])

  if (instanceLoading) {
    return (
      <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
        Verificando integração…
      </div>
    )
  }

  if (!isEvolutionConfigured()) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 p-8 text-center">
        <WifiOff className="h-12 w-12 text-muted-foreground/40" />
        <div className="space-y-1">
          <p className="font-semibold">Evolution API não configurada</p>
          <p className="text-sm text-muted-foreground">
            Defina <code className="text-xs">VITE_EVOLUTION_API_URL</code> e{' '}
            <code className="text-xs">VITE_EVOLUTION_API_KEY</code> no <code className="text-xs">.env</code> (modelo em{' '}
            <code className="text-xs">.env.example</code>) e reinicie o servidor de desenvolvimento.
          </p>
        </div>
        <Button asChild variant="outline">
          <Link to="/configuracoes">
            <Settings className="mr-2 h-4 w-4" />
            Configurações
          </Link>
        </Button>
      </div>
    )
  }

  if (!instance) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 p-8 text-center">
        <MessageSquare className="h-12 w-12 text-muted-foreground/40" />
        <div className="space-y-1">
          <p className="font-semibold">Nenhuma instância WhatsApp configurada</p>
          <p className="text-sm text-muted-foreground">
            Configure a integração Evolution API nas Configurações para começar.
          </p>
        </div>
        <Button asChild variant="outline">
          <Link to="/configuracoes">
            <Settings className="mr-2 h-4 w-4" />
            Ir para Configurações
          </Link>
        </Button>
      </div>
    )
  }

  if (!workspace) {
    return (
      <div className="flex h-full items-center justify-center p-8 text-center text-sm text-muted-foreground">
        Selecione um workspace para acessar as conversas.
      </div>
    )
  }

  const connected = status?.connectionStatus === 'open'

  /** Zera o badge local imediatamente e tenta replicar o read receipt na Evolution.
   *  Se a Evolution falhar, a UI já está coerente — o WhatsApp do dono continuará
   *  marcado como não lido até o app celular fazer o sync, mas o dashboard fica limpo. */
  function handleSelectChat(chat: EvolutionChat) {
    setSelectedChat(chat)
    if ((chat.unreadMessages ?? 0) === 0) return
    setChats((prev) =>
      prev.map((c) => (c.id === chat.id ? { ...c, unreadMessages: 0 } : c))
    )
    /* Não temos os IDs de TODAS as não lidas aqui (ContactList só vê lastMessage),
     * mas o WhatsApp marca tudo até aquele timestamp como lido — basta o último. */
    const lmKey = chat.lastMessage?.key
    if (lmKey?.id) {
      void markChatAsRead(instance.instance_name, chat.id, [
        { id: lmKey.id, fromMe: Boolean(lmKey.fromMe) },
      ])
    }
  }

  return (
    <div className="flex h-full overflow-hidden">
      <div className="w-72 shrink-0 lg:w-80">
        <ContactList
          chats={chats}
          selectedJid={selectedChat?.id ?? null}
          search={search}
          onSearch={setSearch}
          onSelect={handleSelectChat}
          loading={loadingChats}
          onRefresh={() => void loadChats()}
          instanceConnected={connected}
        />
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        {selectedChat ? (
          <ConversationPane
            chat={selectedChat}
            instanceName={instance.instance_name}
            workspaceId={workspace.id}
            allChats={chats}
            onThreadCanonicalResolved={handleThreadCanonical}
          />
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-3 text-center text-muted-foreground">
            <MessageSquare className="h-10 w-10 opacity-30" />
            <p className="text-sm">Selecione uma conversa para começar</p>
          </div>
        )}
      </div>
    </div>
  )
}
