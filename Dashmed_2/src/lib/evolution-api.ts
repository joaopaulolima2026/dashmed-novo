const RAW_EVOLUTION_URL = import.meta.env.VITE_EVOLUTION_API_URL as string | undefined
const BASE_URL = (RAW_EVOLUTION_URL ?? '').trim().replace(/\/$/, '')
const API_KEY = ((import.meta.env.VITE_EVOLUTION_API_KEY as string | undefined) ?? '').trim()

/** Evolution só é chamada quando URL e key estão definidos no `.env`. */
export function isEvolutionConfigured(): boolean {
  return Boolean(RAW_EVOLUTION_URL?.trim() && API_KEY)
}

function headers(): HeadersInit {
  return { apikey: API_KEY, 'Content-Type': 'application/json' }
}

function asRecord(v: unknown): Record<string, unknown> | null {
  return v !== null && typeof v === 'object' && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : null
}

const DEFAULT_TIMEOUT_MS = 12000

async function fetchWithTimeout(
  input: RequestInfo | URL,
  init: RequestInit,
  timeoutMs = DEFAULT_TIMEOUT_MS
): Promise<Response> {
  const ctrl = new AbortController()
  const timer = window.setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    return await fetch(input, { ...init, signal: ctrl.signal })
  } finally {
    window.clearTimeout(timer)
  }
}

async function get<T>(path: string): Promise<T> {
  if (!BASE_URL) {
    throw new Error(
      'Evolution API não configurada. Defina VITE_EVOLUTION_API_URL e VITE_EVOLUTION_API_KEY no .env.'
    )
  }
  const res = await fetchWithTimeout(`${BASE_URL}${path}`, { headers: headers() })
  if (!res.ok) throw new Error(`Evolution API ${res.status}: ${path}`)
  return res.json() as Promise<T>
}

async function post<T>(path: string, body: unknown): Promise<T> {
  if (!BASE_URL) {
    throw new Error(
      'Evolution API não configurada. Defina VITE_EVOLUTION_API_URL e VITE_EVOLUTION_API_KEY no .env.'
    )
  }
  let res: Response
  try {
    res = await fetchWithTimeout(`${BASE_URL}${path}`, {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify(body),
    })
  } catch (e) {
    const msg =
      e instanceof DOMException && e.name === 'AbortError'
        ? `Evolution API timeout (${DEFAULT_TIMEOUT_MS}ms): ${path}`
        : e instanceof Error
          ? e.message
          : String(e)
    throw new Error(msg)
  }
  const text = await res.text()
  let parsed: unknown
  try {
    parsed = text ? JSON.parse(text) : undefined
  } catch {
    parsed = undefined
  }
  if (!res.ok) {
    const p = parsed && typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, unknown>) : null
    const respObj = p?.response
    const respRec =
      respObj && typeof respObj === 'object' && respObj !== null
        ? (respObj as Record<string, unknown>)
        : null
    const fromJson =
      p &&
      (p.message ?? p.error ?? p.msg ?? respRec?.message ?? p.status)
        ? String(p.message ?? p.error ?? p.msg ?? respRec?.message ?? p.status ?? '')
        : ''
    const detail = [fromJson, res.statusText, text.slice(0, 280)]
      .filter((s) => typeof s === 'string' && s.trim() !== '')
      .join(' · ')
    throw new Error(
      detail
        ? `Evolution API ${res.status}: ${detail}`
        : `Evolution API ${res.status}: ${path}`
    )
  }
  return parsed as T
}

// ─── Types ────────────────────────────────────────────────────────────────────

export type ConnectionStatus = 'open' | 'connecting' | 'close'

export interface EvolutionInstance {
  id: string
  name: string
  connectionStatus: ConnectionStatus
  ownerJid?: string
  profileName?: string
  profilePicUrl?: string
}

export interface EvolutionConnectResponse {
  /** QR code como imagem (às vezes já vem como data URL). */
  base64?: string
  /** QR code bruto (string) — útil para gerar imagem no frontend. */
  code?: string
  /** Se usar pareamento por número, a API pode devolver um pairingCode. */
  pairingCode?: string
  /** Campo eventual em algumas versões. */
  count?: number
}

export interface EvolutionChat {
  /** JID da conversa (ex.: xxx@s.whatsapp.net, grupo @g.us) */
  id: string
  /**
   * Outros `remoteJid` onde a Evolution guardou mensagens do mesmo contacto (PN corrompido, etc.).
   * Usado para buscar mensagens em threads “partidos” na BD.
   */
  threadAliasJids?: string[]
  name?: string
  pushName?: string
  profilePictureUrl?: string
  unreadMessages?: number
  lastMessage?: {
    message?: { conversation?: string; extendedTextMessage?: { text?: string } }
    messageTimestamp?: number
    pushName?: string
    key?: { id?: string; fromMe?: boolean; remoteJidAlt?: string }
  }
}

export interface EvolutionMessage {
  key: {
    remoteJid: string
    fromMe: boolean
    id: string
  }
  message?: {
    conversation?: string
    extendedTextMessage?: { text?: string }
    imageMessage?: { caption?: string }
    audioMessage?: Record<string, unknown>
    videoMessage?: { caption?: string }
    documentMessage?: { title?: string }
    stickerMessage?: Record<string, unknown>
  }
  messageType?: string
  messageTimestamp: number
  pushName?: string
  status?: string
}

export interface SendTextResponse {
  key: { id: string; remoteJid: string; fromMe: boolean }
  status: string
}

export type SendTextResult =
  | { ok: true; key: { id: string; remoteJid: string; fromMe: boolean } }
  | { ok: false; error: string }

function tryJsonParse(raw: unknown): unknown {
  if (typeof raw !== 'string') return raw
  try {
    return JSON.parse(raw)
  } catch {
    return undefined
  }
}

/** 5521987654321:72@s → 5521987654321@s (mensagens gravadas com suffixo de dispositivo) */
export function baseUserJid(jid: string): string {
  return jid.replace(/^(\d{6,25}):\d{1,3}(@s\.whatsapp\.net)$/, '$1$2')
}

function extractMessagesRecords(payload: unknown): unknown[] {
  const root = asRecord(payload)
  if (!root) return []
  if (Array.isArray(payload)) return payload as unknown[]
  const first = root.messages
  const m = asRecord(first)
  if (Array.isArray(first)) return first
  if (m && Array.isArray(m.records)) return m.records as unknown[]
  if (Array.isArray(root.records)) return root.records as unknown[]
  if (Array.isArray(root.data)) return root.data as unknown[]
  return []
}

function coerceBool(v: unknown): boolean {
  if (v === true || v === 'true') return true
  if (v === false || v === 'false') return false
  if (v === 1 || v === '1') return true
  if (v === 0 || v === '0') return false
  return Boolean(v)
}

export function normalizeEvolutionMessageRow(raw: unknown): EvolutionMessage | null {
  const o = asRecord(raw)
  if (!o) return null

  const keyObj = tryJsonParse(o.key)
  const keyRec = asRecord(keyObj ?? o.key)

  let id = typeof keyRec?.id === 'string' ? keyRec.id : ''
  const remoteJid =
    typeof keyRec?.remoteJid === 'string'
      ? keyRec.remoteJid
      : typeof o.remoteJid === 'string'
        ? o.remoteJid
        : ''
  const fromMe = coerceBool(keyRec?.fromMe ?? o.fromMe)

  if (!id && typeof o.id === 'string') id = o.id
  const msgParsed = tryJsonParse(o.message)

  let tsRaw = o.messageTimestamp ?? o.message_timestamp
  if (typeof tsRaw !== 'number') {
    if (typeof tsRaw === 'string') tsRaw = Number.parseInt(tsRaw, 10) || 0
    else tsRaw = 0
  }

  if (!remoteJid) return null
  /* Não usar o id interno da row Prisma como key.id WA — causa colisões. */
  if (!id || id.length < 4) {
    const dbFallback = typeof o.id === 'string' ? o.id : ''
    id = `stub-${remoteJid}-${tsRaw}-${dbFallback}`
  }

  let messageParsed = msgParsed
  if (messageParsed !== undefined && messageParsed !== null && typeof messageParsed !== 'object') {
    messageParsed = undefined
  }

  const messageOut =
    messageParsed && typeof messageParsed === 'object'
      ? (messageParsed as EvolutionMessage['message'])
      : undefined

  return {
    key: { id, remoteJid, fromMe },
    message: messageOut,
    messageType: typeof o.messageType === 'string' ? o.messageType : undefined,
    messageTimestamp: tsRaw as number,
    pushName: typeof o.pushName === 'string' ? o.pushName : undefined,
    status: typeof o.status === 'string' ? o.status : undefined,
  }
}

/**
 * Mensagem igual pode vir duas vezes ao cruzar JID com/sem sufixo :device —
 * só o ID do WhatsApp + fromMe devem definir unicidade (key.remoteJid pode variar).
 */
function mergeMessagesDedupe(a: EvolutionMessage[], b: EvolutionMessage[]): EvolutionMessage[] {
  const waKey = (m: EvolutionMessage) => `${m.key.id}:${String(m.key.fromMe)}`
  const map = new Map<string, EvolutionMessage>()
  const preferRicher = (x: EvolutionMessage, y: EvolutionMessage) =>
    extractMessageText(y).length > extractMessageText(x).length ? y : x
  for (const m of [...a, ...b]) {
    const k = waKey(m)
    const prev = map.get(k)
    map.set(k, prev ? preferRicher(prev, m) : m)
  }
  return [...map.values()]
}

/** Garantia extra contra registros duplicados do mesmo evento BAILEYS Evolution. */
function dedupeMessagesByWhatsAppId(list: EvolutionMessage[]): EvolutionMessage[] {
  const waKey = (m: EvolutionMessage) => `${m.key.id}:${String(m.key.fromMe)}`
  const map = new Map<string, EvolutionMessage>()
  const preferRicher = (x: EvolutionMessage, y: EvolutionMessage) =>
    extractMessageText(y).length > extractMessageText(x).length ? y : x
  for (const m of list) {
    const k = waKey(m)
    const prev = map.get(k)
    map.set(k, prev ? preferRicher(prev, m) : m)
  }
  return [...map.values()]
}

/**
 * Destino esperado pelo campo `number` no sendText da Evolution (`createJid`).
 * `@lid` / `@c.us` devem ir completos — se mandar só dígitos vira PN errado (`exists:false`).
 */
export function evolutionSendDestination(remoteJid: string): string {
  if (!remoteJid) return ''
  if (remoteJid.endsWith('@g.us'))
    return remoteJid.slice(0, remoteJid.length - '@g.us'.length)
  if (remoteJid.endsWith('@lid') || remoteJid.endsWith('@c.us'))
    return remoteJid
  return jidToPhone(remoteJid)
}

/** JID predominante das `key.remoteJid` (corrige PN corrompidos na lista de chats). */
export function canonicalRemoteJidFromMessages(
  msgs: EvolutionMessage[],
  fallback: string
): string {
  if (msgs.length === 0) return fallback
  const counts = new Map<string, number>()
  for (const m of msgs) {
    const j = m.key.remoteJid
    if (!j || !j.includes('@')) continue
    counts.set(j, (counts.get(j) ?? 0) + 1)
  }
  let best = fallback
  let bestN = 0
  for (const [jid, n] of counts) {
    if (n > bestN) {
      bestN = n
      best = jid
    }
  }
  return best
}

/** JID estável para agrupar entradas da lista (@s.whatsapp.net sem sufixo :device). */
export function normalizeChatStableId(jid: string): string {
  if (jid.endsWith('@s.whatsapp.net')) return baseUserJid(jid)
  return jid
}

function lastMessageTsChat(c: EvolutionChat): number {
  return c.lastMessage?.messageTimestamp ?? 0
}

function uniqAliasJids(ids: readonly string[]): string[] {
  const out: string[] = []
  for (const id of ids) {
    if (!id || out.includes(id)) continue
    out.push(id)
  }
  return out
}

/** Funde duas linhas da inbox com o mesmo contacto (mesmo id normalizado). */
export function mergeEvolutionChatRow(a: EvolutionChat, b: EvolutionChat): EvolutionChat {
  const stableId = normalizeChatStableId(a.id)
  const pickLast =
    lastMessageTsChat(a) >= lastMessageTsChat(b) ? a.lastMessage : b.lastMessage

  const titleScore = (c: EvolutionChat) =>
    (c.name?.trim().length ?? 0) + (c.pushName?.trim().length ?? 0)
  const primary = titleScore(a) >= titleScore(b) ? a : b
  const secondary = titleScore(a) >= titleScore(b) ? b : a

  const aliases = uniqAliasJids([
    ...(a.threadAliasJids ?? []),
    ...(b.threadAliasJids ?? []),
  ])
  const filteredAliases = aliases.filter(
    (j) => normalizeChatStableId(j) !== normalizeChatStableId(stableId)
  )

  return {
    ...primary,
    id: stableId,
    threadAliasJids: filteredAliases.length > 0 ? filteredAliases : undefined,
    lastMessage: pickLast ?? primary.lastMessage,
    unreadMessages: (a.unreadMessages ?? 0) + (b.unreadMessages ?? 0),
    name: primary.name ?? secondary.name,
    pushName: primary.pushName ?? secondary.pushName,
    profilePictureUrl: primary.profilePictureUrl ?? secondary.profilePictureUrl,
  }
}

/** Colapsa múltiplas linhas com o mesmo JID (ou :device vs sem). */
export function collapseDuplicateChatIds(chats: EvolutionChat[]): EvolutionChat[] {
  const map = new Map<string, EvolutionChat>()
  for (const c of chats) {
    const nid = normalizeChatStableId(c.id)
    const row = nid === c.id ? c : { ...c, id: nid }
    const ex = map.get(nid)
    map.set(nid, ex ? mergeEvolutionChatRow(ex, row) : row)
  }
  return [...map.values()]
}

/**
 * Quando o thread real (mensagens) difere do id da lista (PN corrompido), alinha a inbox
 * ao JID canónico e funde com a linha já existente para o mesmo número.
 */
export function remapInboxOpenedChatToCanonical(
  chats: EvolutionChat[],
  openedListId: string,
  canonicalJid: string
): EvolutionChat[] {
  const canon = normalizeChatStableId(canonicalJid)
  const openedStable = normalizeChatStableId(openedListId)
  if (!canon || openedStable === canon) {
    return collapseDuplicateChatIds(chats)
  }

  const remapped = chats.map((c) => {
    if (c.id !== openedListId) return c
    const openedNorm = normalizeChatStableId(openedListId)
    const canonNorm = normalizeChatStableId(canon)
    const extraAliases =
      openedNorm !== canonNorm ? [openedListId] : ([] as string[])
    return {
      ...c,
      id: canon,
      threadAliasJids: uniqAliasJids([...(c.threadAliasJids ?? []), ...extraAliases]),
    }
  })
  return collapseDuplicateChatIds(remapped)
}

export function whatsappDigitsOnly(jid: string): string {
  return jidToPhone(jid).replace(/\D/g, '')
}

/**
 * Mesma pessoa apesar de JIDs distintos? Cobre os casos típicos da Evolution:
 * - JID idêntico (após remover sufixo `:device`)
 * - Mesmos dígitos (`@s.whatsapp.net` vs `@c.us`)
 * - PN BR válido vs PN corrompido / @lid (heurística brPnVsSuspiciousPnPair)
 */
export function isSameContactByJid(aJid: string, bJid: string): boolean {
  if (!aJid || !bJid) return false
  if (normalizeChatStableId(aJid) === normalizeChatStableId(bJid)) return true
  const da = whatsappDigitsOnly(aJid)
  const db = whatsappDigitsOnly(bJid)
  if (da.length >= 8 && db.length >= 8 && da === db) return true
  return brPnVsSuspiciousPnPair(da, db)
}

/**
 * `@s…` vs `@c.us` com os mesmos dígitos = mesmo PN (Baileys).
 * Evita `onThreadCanonicalResolved` em ciclo só por trocar o sufixo, o que remontava o painel em “loading”.
 */
export function isSameWhatsAppDmIdentity(aJid: string, bJid: string): boolean {
  const na = normalizeChatStableId(aJid)
  const nb = normalizeChatStableId(bJid)
  if (na === nb) return true

  const da = whatsappDigitsOnly(aJid)
  const db = whatsappDigitsOnly(bJid)
  const aPn = aJid.endsWith('@s.whatsapp.net') || aJid.endsWith('@c.us')
  const bPn = bJid.endsWith('@s.whatsapp.net') || bJid.endsWith('@c.us')

  return da.length >= 8 && db.length >= 8 && da === db && aPn && bPn
}

/**
 * Prioridade do `id` na lista para decidir se vale remapear a linha.
 * Evita substituir `@c.us`/PN BR por `@lid` só porque as keys das mensagens vieram em LID
 * (isso gerava remap ↔ remount em ciclo e “loading” infinito para um contacto).
 */
function inboxRowJidPriority(jid: string): number {
  const d = whatsappDigitsOnly(jid)
  const br = isPlausibleBrMobilePn(d)
  if (jid.endsWith('@s.whatsapp.net') && br) return 100
  if (jid.endsWith('@c.us') && br) return 90
  if (jid.endsWith('@s.whatsapp.net')) return 50
  if (jid.endsWith('@c.us')) return 45
  if (jid.endsWith('@lid')) return 10
  return 5
}

/** Só actualiza a inbox quando o JID proposto é claramente melhor que o da linha actual. */
export function shouldApplyCanonicalRemap(rowId: string, proposedId: string): boolean {
  if (isSameWhatsAppDmIdentity(rowId, proposedId)) return false
  return inboxRowJidPriority(proposedId) > inboxRowJidPriority(rowId)
}

/** Número móvel BR em PN (@s): país 55 + 10–11 dígitos locais (= 11–13 dígitos no total). */
export function isPlausibleBrMobilePn(digits: string): boolean {
  if (!digits || !/^\d+$/.test(digits)) return false
  return digits.startsWith('55') && digits.length >= 11 && digits.length <= 13
}

/**
 * PN estranho (ex.: 15 dígitos começados por 1 que não são NANP) — costuma coexistir no Baileys
 * com o `5511...@s.whatsapp.net` real para o mesmo contacto.
 */
function looksLikeBrokenOrAlienPn(digits: string): boolean {
  if (!digits || !/^\d+$/.test(digits)) return false
  if (isPlausibleBrMobilePn(digits)) return false
  if (/^1[2-9]\d{9}$/.test(digits)) return false /* NANP clássico */
  /* Muito comprido / sequência duvidosa quando comparado com um BR paralelo na inbox */
  return digits.length >= 13 || (digits.startsWith('1') && digits.length > 11)
}

function inboxNameNorm(c: EvolutionChat): string {
  return (c.name?.trim().toLowerCase() || c.pushName?.trim().toLowerCase() || '')
}

/** Foto igual e URL específica (evita placeholders genéricos vazios). */
function likelySameWaProfilePicture(a: EvolutionChat, b: EvolutionChat): boolean {
  const ua = (a.profilePictureUrl ?? '').trim()
  const ub = (b.profilePictureUrl ?? '').trim()
  if (ua.length < 16 || ub.length < 16 || ua !== ub) return false
  return true
}

/**
 * Evolution grava `@lid`, PN válido (`55…@s`) e PN corrompidos sob `remoteJid` diferentes —
 * a UI mostra duas linhas para a mesma pessoa. Esta heurística funde esse par.
 */
export function shouldMergeInboxDuplicateThreads(a: EvolutionChat, b: EvolutionChat): boolean {
  if (a.id.endsWith('@g.us') || b.id.endsWith('@g.us')) return false

  const sa = normalizeChatStableId(a.id)
  const sb = normalizeChatStableId(b.id)
  if (sa === sb) return true

  /* Sinal forte: a Evolution preenche `lastMessage.key.remoteJidAlt` com o JID
   * irmão (`@lid` ↔ `@s.whatsapp.net`) em mensagens com `addressingMode=lid`.
   * Quando esse alt aponta para o id do outro chat, é match confirmado. */
  const altA = a.lastMessage?.key?.remoteJidAlt
  const altB = b.lastMessage?.key?.remoteJidAlt
  if (altA && normalizeChatStableId(altA) === sb) return true
  if (altB && normalizeChatStableId(altB) === sa) return true

  const da = whatsappDigitsOnly(a.id)
  const db = whatsappDigitsOnly(b.id)

  /* Mesmo dígito (ex.: `@c.us` vs `@s.whatsapp.net`) */
  if (da.length >= 8 && db.length >= 8 && da === db) return true

  const aIsDm =
    a.id.endsWith('@s.whatsapp.net') ||
    a.id.endsWith('@c.us') ||
    a.id.endsWith('@lid')
  const bIsDm =
    b.id.endsWith('@s.whatsapp.net') ||
    b.id.endsWith('@c.us') ||
    b.id.endsWith('@lid')
  if (!aIsDm || !bIsDm) return false

  /*
   * Há pelo menos uma âncora `@s`/`@c.us` para comparar dígitos (o outro ramo pode ser `@lid`).
   */
  const hasPnAnchor =
    a.id.endsWith('@s.whatsapp.net') ||
    a.id.endsWith('@c.us') ||
    b.id.endsWith('@s.whatsapp.net') ||
    b.id.endsWith('@c.us')
  if (!hasPnAnchor) return false

  if (!brPnVsSuspiciousPnPair(da, db)) return false

  const picMatch = likelySameWaProfilePicture(a, b)

  const na = inboxNameNorm(a)
  const nb = inboxNameNorm(b)

  /* Foto igual + PN BR vs estranho = mesmo contacto (caso típico: duas linhas na inbox). */
  if (picMatch && da !== db) return true

  /* Ambos nomeados: só funde quando o nome é exactamente o mesmo. */
  if (na.length >= 3 && nb.length >= 3) return na === nb

  /* Sem foto e nome incompleto: só fundir se AMBOS são `@s.whatsapp.net` ou `@c.us`
   * (DMs reais), excluindo `@lid` de grupos onde os falsos-positivos eram comuns.
   * Cobre os casos típicos da Evolution onde o mesmo contato aparece duas vezes na inbox
   * — um BR válido (com ou sem nome) e um PN corrompido. */
  const aRealPn = a.id.endsWith('@s.whatsapp.net') || a.id.endsWith('@c.us')
  const bRealPn = b.id.endsWith('@s.whatsapp.net') || b.id.endsWith('@c.us')
  if (aRealPn && bRealPn) return true

  /* Apenas um lado é PN real (o outro é @lid sem confirmação por foto/nome): NÃO funde. */
  return false
}

function brPnVsSuspiciousPnPair(da: string, db: string): boolean {
  const pa = isPlausibleBrMobilePn(da)
  const pb = isPlausibleBrMobilePn(db)
  const xa = !pa && looksLikeBrokenOrAlienPn(da)
  const xb = !pb && looksLikeBrokenOrAlienPn(db)
  return (pa && xb) || (pb && xa)
}

function pickMergedInboxCanonJid(a: EvolutionChat, b: EvolutionChat): string {
  const da = whatsappDigitsOnly(a.id)
  const db = whatsappDigitsOnly(b.id)
  if (isPlausibleBrMobilePn(da))
    return normalizeChatStableId(`${da}@s.whatsapp.net`)
  if (isPlausibleBrMobilePn(db))
    return normalizeChatStableId(`${db}@s.whatsapp.net`)
  const pref = a.id.endsWith('@s.whatsapp.net') ? a.id : b.id.endsWith('@s.whatsapp.net') ? b.id : a.id
  return normalizeChatStableId(pref)
}

/** Funde pares `@s…` PN BR + PN estranho (mesmo contacto Evolution). */
export function mergeSplitWhatsappInboxThreads(chats: EvolutionChat[]): EvolutionChat[] {
  let list = [...chats]
  let changed = true
  while (changed) {
    changed = false
    outer: for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const x = list[i]
        const y = list[j]
        if (!x || !y || !shouldMergeInboxDuplicateThreads(x, y)) continue

        const canon = pickMergedInboxCanonJid(x, y)
        const canonN = normalizeChatStableId(canon)
        const withCanon = (c: EvolutionChat): EvolutionChat => {
          const extras: string[] = []
          if (normalizeChatStableId(c.id) !== canonN) extras.push(c.id)
          return {
            ...c,
            id: canon,
            threadAliasJids: uniqAliasJids([...(c.threadAliasJids ?? []), ...extras]),
          }
        }
        const merged = mergeEvolutionChatRow(withCanon(x), withCanon(y))
        list = [...list.slice(0, i), merged, ...list.slice(i + 1, j), ...list.slice(j + 1)]
        changed = true
        break outer
      }
    }
  }
  return collapseDuplicateChatIds(list)
}

/** IDs de outros itens na inbox ligados ao mesmo contacto (`remoteJid` divergente na BD). */
export function findLinkedThreadJidsForChat(chat: EvolutionChat, inbox: EvolutionChat[]): string[] {
  /** Teto duro — uma conversa ligada a 100s de threads é sempre falso-positivo
   *  e detona o `fetchMergedThreadMessages` (cada JID = 1 round-trip). */
  const MAX_LINKED = 8
  const out: string[] = []
  for (const o of inbox) {
    if (o.id === chat.id) continue
    if (!shouldMergeInboxDuplicateThreads(chat, o)) continue
    out.push(o.id)
    if (out.length >= MAX_LINKED) break
  }
  return out
}

/** Seeds extra para `fetchMergedThreadMessages` (aliases persistidos + pares ainda não fundidos na UI). */
export function mergeThreadFetchSeedJids(chat: EvolutionChat, inbox: EvolutionChat[]): string[] {
  return uniqAliasJids([
    ...findLinkedThreadJidsForChat(chat, inbox),
    ...(chat.threadAliasJids ?? []),
  ])
}

function hasQueriedCanonicalPn(seenQuery: Set<string>, canonBareStripped: string): boolean {
  for (const q of seenQuery) {
    if (!q.endsWith('@s.whatsapp.net')) continue
    if (normalizeChatStableId(q) === canonBareStripped) return true
  }
  return false
}

/**
 * Obtém todas as mensagens do thread quando a Evolution dispersou pelo mesmo utilizador
 * em dois (ou mais) `remoteJid` na BD.
 */
export async function fetchMergedThreadMessages(
  instanceName: string,
  primaryJid: string,
  linkedJids: readonly string[],
  limit = 120
): Promise<EvolutionMessage[]> {
  const seenQuery = new Set<string>()
  let aggregated: EvolutionMessage[] = []

  async function pullRemote(remoteJid: string): Promise<void> {
    const attempts = remoteJid.endsWith('@s.whatsapp.net')
      ? [...new Set([remoteJid, baseUserJid(remoteJid)])]
      : [remoteJid]
    for (const q of attempts) {
      if (seenQuery.has(q)) continue
      seenQuery.add(q)
      try {
        const chunk = await requestFindMessages(instanceName, q, limit)
        aggregated = mergeMessagesDedupe(aggregated, chunk)
      } catch {
        /* ignora PN que a API não indexa igual */
      }
    }
  }

  const seeds = [...new Set([primaryJid, ...linkedJids])]
  for (const jid of seeds) await pullRemote(jid)

  for (let hop = 0; hop < 2; hop++) {
    const discovery = new Set<string>()
    for (const m of aggregated) {
      const jr = m.key.remoteJid
      if (!jr || !jr.includes('@')) continue

      if (jr.endsWith('@s.whatsapp.net')) {
        const canon = normalizeChatStableId(baseUserJid(jr))
        if (hasQueriedCanonicalPn(seenQuery, canon)) continue
        discovery.add(`${whatsappDigitsOnly(jr)}@s.whatsapp.net`)
        continue
      }

      /* Liga threads em que só metade das mensagens traz `@lid` / `@c.us` nas keys */
      const isDmLid =
        jr.endsWith('@lid') ||
        jr.endsWith('@c.us')
      if (isDmLid && !seenQuery.has(jr)) discovery.add(jr)
    }
    if (discovery.size === 0) break
    const list = [...discovery].slice(0, 12)
    for (const j of list) await pullRemote(j)
  }

  const deduped = dedupeMessagesByWhatsAppId(aggregated)
  return deduped.sort((a, b) => a.messageTimestamp - b.messageTimestamp)
}

/** JID de envio estável quando o thread tem só BR válido ou cai para o que já se usa na lista. */
export function preferredOutboundJidFromThread(
  msgs: EvolutionMessage[],
  listRowJid: string
): string {
  const rowD = whatsappDigitsOnly(listRowJid)
  if (listRowJid.endsWith('@s.whatsapp.net') && isPlausibleBrMobilePn(rowD)) {
    return `${rowD}@s.whatsapp.net`
  }

  /* Após fundir threads, o “maioritário” pode ser um PN corrompido — preferir qualquer BR nas keys. */
  for (const m of msgs) {
    const j = normalizeChatStableId(m.key.remoteJid)
    if (!j.endsWith('@s.whatsapp.net')) continue
    const d = whatsappDigitsOnly(j)
    if (isPlausibleBrMobilePn(d)) return `${d}@s.whatsapp.net`
  }

  let pick = canonicalRemoteJidFromMessages(msgs, listRowJid)
  pick = normalizeChatStableId(pick)
  const dPick = whatsappDigitsOnly(pick)
  if (pick.endsWith('@s.whatsapp.net') && isPlausibleBrMobilePn(dPick)) {
    return `${dPick}@s.whatsapp.net`
  }
  return pick.includes('@') ? pick : listRowJid
}

function collectSendNumberAttempts(remoteJid: string): string[] {
  const out: string[] = []
  const push = (s: string) => {
    const t = s.trim()
    if (t && !out.includes(t)) out.push(t)
  }

  push(evolutionSendDestination(remoteJid))

  if (remoteJid.includes('@') && remoteJid !== out[0]) push(remoteJid)

  if (!remoteJid.endsWith('@lid') && !remoteJid.endsWith('@c.us')) {
    const d = jidToPhone(remoteJid)
    push(d)
  }

  return out
}

function isRetryableSendError(message: string): boolean {
  return (
    /\b400\b/i.test(message) ||
    /\bBad Request\b/i.test(message) ||
    /exists\s*:\s*false/i.test(message) ||
    /"exists"\s*:\s*false/i.test(message)
  )
}

/** Lista bruta vindas Evolution (array direto ou { chats }, { records }, etc.) */
export function extractChatsFromPayload(payload: unknown): unknown[] {
  if (Array.isArray(payload)) return payload
  const root = asRecord(payload)
  if (!root) return []

  const tryArray = (v: unknown): unknown[] | null =>
    Array.isArray(v) ? v : null

  for (const key of ['chats', 'records', 'data', 'contacts'] as const) {
    const direct = tryArray(root[key])
    if (direct) return direct
    const nested = asRecord(root[key])
    if (nested) {
      const rec = tryArray(nested.records)
      if (rec) return rec
    }
  }
  return []
}

/** O Prisma/Devolve `remoteJid` em vez de `id`; última mensagem pode vir nested. */
export function normalizeEvolutionChat(raw: unknown): EvolutionChat | null {
  const o = asRecord(raw)
  if (!o) return null

  const jid =
    (typeof o.id === 'string' && o.id.includes('@') ? o.id : undefined) ??
    (typeof o.remoteJid === 'string' && o.remoteJid.includes('@') ? o.remoteJid : undefined) ??
    (typeof o.wuid === 'string' && o.wuid.includes('@') ? o.wuid : undefined) ??
    (() => {
      const key = asRecord(o.key)
      const kr = key?.remoteJid
      return typeof kr === 'string' && kr.includes('@') ? kr : undefined
    })()

  if (!jid) return null

  const name = typeof o.name === 'string' ? o.name : undefined
  const pushName =
    typeof o.pushName === 'string' ? o.pushName : undefined

  const profilePictureUrl =
    (typeof o.profilePictureUrl === 'string' ? o.profilePictureUrl : undefined) ??
    (typeof o.profilePicUrl === 'string' ? o.profilePicUrl : undefined)

  const unread =
    typeof o.unreadMessages === 'number'
      ? o.unreadMessages
      : typeof o.unreadCount === 'number'
        ? o.unreadCount
        : undefined

  const lastMessageRaw = o.lastMessage ?? asRecord(o.lastMsg)
  const lmObj = asRecord(tryJsonParse(lastMessageRaw))
  const lmMsgObj = lmObj ? asRecord(tryJsonParse(lmObj.message)) : null
  const lmKeyObj = lmObj ? asRecord(tryJsonParse(lmObj.key)) : null
  let lmTs: number | undefined
  const lmTsRaw = lmObj?.messageTimestamp
  if (typeof lmTsRaw === 'number') lmTs = lmTsRaw
  else if (typeof lmTsRaw === 'string') lmTs = Number.parseInt(lmTsRaw, 10) || undefined
  const lmKeyAlt =
    lmKeyObj && typeof lmKeyObj.remoteJidAlt === 'string' && lmKeyObj.remoteJidAlt.includes('@')
      ? lmKeyObj.remoteJidAlt
      : undefined
  const lmPush =
    lmObj && typeof lmObj.pushName === 'string' && lmObj.pushName.trim()
      ? lmObj.pushName
      : undefined
  const lm: EvolutionChat['lastMessage'] | undefined = lmObj
    ? {
        message:
          lmMsgObj && typeof lmMsgObj === 'object'
            ? (lmMsgObj as NonNullable<EvolutionChat['lastMessage']>['message'])
            : undefined,
        messageTimestamp: lmTs,
        pushName: lmPush,
        key: lmKeyObj
          ? {
              id: typeof lmKeyObj.id === 'string' ? lmKeyObj.id : undefined,
              fromMe: coerceBool(lmKeyObj.fromMe),
              remoteJidAlt: lmKeyAlt,
            }
          : lmObj.key && typeof lmObj.key === 'object' && lmObj.key !== null
            ? (() => {
                const k = lmObj.key as Record<string, unknown>
                return {
                  id: typeof k.id === 'string' ? k.id : undefined,
                  fromMe: coerceBool(k.fromMe),
                }
              })()
            : undefined,
      }
    : undefined

  return {
    id: jid,
    threadAliasJids: undefined,
    name,
    pushName,
    profilePictureUrl,
    unreadMessages: unread,
    lastMessage: lm,
  }
}

function normalizeChatList(rows: unknown[]): EvolutionChat[] {
  const out: EvolutionChat[] = []
  for (const row of rows) {
    const c = normalizeEvolutionChat(row)
    if (c) out.push(c)
  }
  return out
}

// ─── API calls ────────────────────────────────────────────────────────────────

/**
 * Marca o chat como lido no WhatsApp (envia receipt READ pras mensagens inbound).
 * Best-effort — falha silenciosa não bloqueia a UI; o badge local já foi zerado.
 */
export async function markChatAsRead(
  instanceName: string,
  remoteJid: string,
  unreadMessageIds: { id: string; fromMe: boolean }[]
): Promise<void> {
  if (unreadMessageIds.length === 0) return
  try {
    const enc = encodeURIComponent(instanceName)
    await fetchWithTimeout(`${BASE_URL}/chat/markMessageAsRead/${enc}`, {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify({
        readMessages: unreadMessageIds.map((m) => ({
          remoteJid,
          fromMe: m.fromMe,
          id: m.id,
        })),
      }),
    })
  } catch {
    /* silencioso */
  }
}

/**
 * Configura o webhook da Evolution apontando para a Edge Function `evolution-webhook`.
 * Chamado pelo dashboard (botão na configuração WhatsApp); idempotente.
 */
export async function configureEvolutionWebhook(
  instanceName: string,
  webhookUrl: string,
  token: string
): Promise<void> {
  const enc = encodeURIComponent(instanceName)
  await post<unknown>(`/webhook/set/${enc}`, {
    webhook: {
      enabled: true,
      url: webhookUrl,
      events: ['MESSAGES_UPSERT', 'MESSAGES_UPDATE'],
      headers: { 'x-webhook-token': token },
      webhookByEvents: false,
      webhookBase64: false,
    },
  })
}

/** Status da instância. */
export async function fetchInstanceStatus(
  instanceName: string
): Promise<EvolutionInstance | null> {
  try {
    const data = await get<EvolutionInstance[]>(
      `/instance/fetchInstances?instanceName=${encodeURIComponent(instanceName)}`
    )
    return Array.isArray(data) ? (data[0] ?? null) : null
  } catch {
    return null
  }
}

/** Gera/obtém o QR code para conectar a instância no WhatsApp. */
export async function fetchInstanceConnectQr(
  instanceName: string,
  number?: string
): Promise<EvolutionConnectResponse> {
  const enc = encodeURIComponent(instanceName)
  const qs = number ? `?number=${encodeURIComponent(number)}` : ''
  const res = await fetchWithTimeout(`${BASE_URL}/instance/connect/${enc}${qs}`, {
    headers: headers(),
  })
  if (!res.ok) throw new Error(`Evolution API ${res.status}: /instance/connect/${enc}`)
  const data = (await res.json()) as EvolutionConnectResponse
  return data ?? {}
}

/** Lista de chats recentes (contatos com mensagens). */
export async function fetchChats(instanceName: string): Promise<EvolutionChat[]> {
  try {
    return await fetchChatsStrict(instanceName)
  } catch {
    return []
  }
}

interface EvolutionContactRow {
  remoteJid?: string
  pushName?: string | null
  profilePicUrl?: string | null
  profilePictureUrl?: string | null
}

/** Mapa `remoteJid → { pushName, profilePicUrl }` da rota `findContacts`.
 *  Usado para enriquecer `findChats` (que devolve `pushName=null` p/ a maioria
 *  das linhas — Evolution só preenche em `findContacts`). */
export async function fetchEvolutionContactsMap(
  instanceName: string
): Promise<Map<string, { pushName?: string; profilePictureUrl?: string }>> {
  const enc = encodeURIComponent(instanceName)
  const out = new Map<string, { pushName?: string; profilePictureUrl?: string }>()
  let raw: unknown = null
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/chat/findContacts/${enc}`, {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify({}),
    })
    if (res.ok) raw = await res.json()
  } catch {
    return out
  }
  const list = Array.isArray(raw) ? raw : extractChatsFromPayload(raw)
  for (const row of list) {
    const r = row as EvolutionContactRow
    const jid = typeof r.remoteJid === 'string' ? r.remoteJid : ''
    if (!jid.includes('@')) continue
    const pushName = typeof r.pushName === 'string' && r.pushName.trim() ? r.pushName : undefined
    const pic =
      (typeof r.profilePicUrl === 'string' && r.profilePicUrl.trim() ? r.profilePicUrl : undefined) ??
      (typeof r.profilePictureUrl === 'string' && r.profilePictureUrl.trim() ? r.profilePictureUrl : undefined)
    if (!pushName && !pic) continue
    /* Mantém o primeiro com dados; sobrescrevemos só se vier algo melhor. */
    const prev = out.get(jid)
    out.set(jid, {
      pushName: prev?.pushName ?? pushName,
      profilePictureUrl: prev?.profilePictureUrl ?? pic,
    })
  }
  return out
}

/** Aplica nome/foto vindos de `findContacts` aos chats que vieram sem esses campos.
 *  Cadeia de fallback para o nome:
 *    1. `findContacts[chat.id]`
 *    2. `findContacts[chat.lastMessage.key.remoteJidAlt]` (BR PN salvo, irmão do `@lid`)
 *    3. `chat.lastMessage.pushName` quando a última msg é inbound (`fromMe=false` e ≠ "Você")
 *  Sem fallbacks de heurística por dígitos — evita falsos positivos entre contatos diferentes. */
export function enrichChatsWithContacts(
  chats: EvolutionChat[],
  contactsMap: Map<string, { pushName?: string; profilePictureUrl?: string }>
): EvolutionChat[] {
  return chats.map((c) => {
    const primary = contactsMap.get(c.id)
    const altJid = c.lastMessage?.key?.remoteJidAlt
    const alt = altJid ? contactsMap.get(altJid) : undefined

    const next: EvolutionChat = { ...c }
    if (!next.name?.trim() && !next.pushName?.trim()) {
      const fromContacts = primary?.pushName ?? alt?.pushName
      if (fromContacts) {
        next.pushName = fromContacts
      } else {
        /* Última msg inbound costuma trazer o nome que o WhatsApp do remetente expõe
         * — não é o "nome salvo" mas é melhor que o número cru. */
        const lmPush = c.lastMessage?.pushName?.trim()
        const lmFromMe = c.lastMessage?.key?.fromMe === true
        if (lmPush && !lmFromMe && lmPush.toLowerCase() !== 'você') {
          next.pushName = lmPush
        }
      }
    }
    if (!next.profilePictureUrl?.trim()) {
      const candidate = primary?.profilePictureUrl ?? alt?.profilePictureUrl
      if (candidate) next.profilePictureUrl = candidate
    }
    return next
  })
}

/** Lista de chats; erros HTTP propagam-se (feedback em sincronização / barra de progresso). */
export async function fetchChatsStrict(instanceName: string): Promise<EvolutionChat[]> {
  const enc = encodeURIComponent(instanceName)

  const tryNormalizeResponse = async (label: string, res: Response): Promise<EvolutionChat[]> => {
    if (!res.ok) return []
    const raw: unknown = await res.json()
    const extracted = extractChatsFromPayload(raw)
    const normalized = normalizeChatList(extracted)
    if (
      import.meta.env.DEV &&
      extracted.length > 0 &&
      normalized.length === 0
    ) {
      console.warn(
        `[Evolution API] ${label}: ${extracted.length} itens recebidos mas nenhum JID válido (id/remoteJid). Primeiro item:`,
        extracted[0]
      )
    }
    return normalized
  }

  // ── 1) findChats POST (Evolution v2 esperado) ────────────────────────────
  try {
    const res = await fetch(`${BASE_URL}/chat/findChats/${enc}`, {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify({}),
    })
    const list = await tryNormalizeResponse('findChats POST', res)
    if (list.length > 0) return list
  } catch {
    /* próximo método */
  }

  // ── 2) findChats GET — instâncias antigas ─────────────────────────────────
  try {
    const res = await fetch(`${BASE_URL}/chat/findChats/${enc}`, { headers: headers() })
    const list = await tryNormalizeResponse('findChats GET', res)
    if (list.length > 0) return list
  } catch {
    /* ignora */
  }

  // ── 3) findContacts POST — rota atual na Evolution API v2 ─────────────────-
  try {
    const res = await fetch(`${BASE_URL}/chat/findContacts/${enc}`, {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify({}),
    })
    const list = await tryNormalizeResponse('findContacts POST', res)
    if (list.length > 0) return list
    if (!res.ok) throw new Error(`Evolution findContacts POST ${res.status}`)
  } catch (e) {
    if (e instanceof Error && e.message.startsWith('Evolution findContacts POST')) throw e
  }

  // ── 4) findContacts GET — legado ───────────────────────────────────────────
  try {
    const res = await fetch(`${BASE_URL}/chat/findContacts/${enc}`, {
      headers: headers(),
    })
    const list = await tryNormalizeResponse('findContacts GET', res)
    if (list.length > 0) return list
  } catch {
    /* ignora */
  }

  if (import.meta.env.DEV) {
    console.warn(
      '[Evolution API] findChats/findContacts não devolveram conversas. Confira VITE_EVOLUTION_API_URL, apikey e o nome da instância.'
    )
  }
  return []
}

/** Corpo da Evolution: `offset` + `page` (não `limit` — ver channel.service fetchMessages). */
async function requestFindMessages(
  instanceName: string,
  remoteJid: string,
  take: number
): Promise<EvolutionMessage[]> {
  const payload = {
    where: { key: { remoteJid } },
    offset: Math.min(Math.max(take, 1), 300),
    page: 1,
  }
  const data = await post<Record<string, unknown>>(
    `/chat/findMessages/${encodeURIComponent(instanceName)}`,
    payload
  )
  const rows = extractMessagesRecords(data)
  const out: EvolutionMessage[] = []
  for (const row of rows) {
    const norm = normalizeEvolutionMessageRow(row)
    if (norm) out.push(norm)
  }
  return out
}

/** Mensagens de uma conversa (merge se o JID vier com/sem sufixo :device). */
export async function fetchMessages(
  instanceName: string,
  remoteJid: string,
  limit = 80
): Promise<EvolutionMessage[]> {
  try {
    let batch = await requestFindMessages(instanceName, remoteJid, limit)
    if (remoteJid.includes('@s.whatsapp.net')) {
      const bare = baseUserJid(remoteJid)
      if (bare !== remoteJid) {
        const extra = await requestFindMessages(instanceName, bare, limit)
        batch = mergeMessagesDedupe(batch, extra)
      }
    }
    const deduped = dedupeMessagesByWhatsAppId(batch)
    return deduped.sort((a, b) => a.messageTimestamp - b.messageTimestamp)
  } catch {
    return []
  }
}

/** Envia mensagem de texto (vários formatos de `number`, necessário quando a lista de chats diverge das keys). */
export async function sendTextMessage(
  instanceName: string,
  remoteJid: string,
  text: string
): Promise<SendTextResult> {
  const attempts = collectSendNumberAttempts(remoteJid)
  if (attempts.length === 0 || !attempts.some((a) => a.length > 0)) {
    return { ok: false, error: 'JID do destino inválido para envio.' }
  }

  let lastError = 'Falha ao enviar mensagem.'

  for (let i = 0; i < attempts.length; i++) {
    const number = attempts[i]
    try {
      const data = await post<SendTextResponse & Record<string, unknown>>(
        `/message/sendText/${encodeURIComponent(instanceName)}`,
        { number, text }
      )
      const k = data?.key as
        | { id?: string; remoteJid?: string; fromMe?: unknown }
        | undefined
      if (typeof k?.id === 'string' && k.id.length > 0) {
        return {
          ok: true,
          key: {
            id: k.id,
            remoteJid: typeof k.remoteJid === 'string' ? k.remoteJid : remoteJid,
            fromMe: coerceBool(k.fromMe ?? true),
          },
        }
      }
      lastError = 'Resposta incompleta da Evolution API ao enviar texto.'
      break
    } catch (e) {
      lastError = e instanceof Error ? e.message : String(e)
      if (i === attempts.length - 1 || !isRetryableSendError(lastError)) {
        break
      }
    }
  }

  const hint =
    /exists\s*:\s*false|"exists"\s*:\s*false/i.test(lastError)
      ? ' — O número/JID pode estar errado na lista de chats ou o contacto estar só em modo @lid/atualize a Evolution.'
      : ''
  return { ok: false, error: `${lastError}${hint}` }
}

function extractBodyFromProtoMessage(raw: Record<string, unknown>, depth = 0): string {
  if (depth > 12) return ''
  if (typeof raw.conversation === 'string') return raw.conversation

  const ext = raw.extendedTextMessage ?? raw.extended_text_message
  const extObj = typeof ext === 'object' && ext !== null ? (ext as Record<string, unknown>) : null
  if (typeof extObj?.text === 'string') return extObj.text

  const img = raw.imageMessage ?? raw.image_message
  const imgObj = typeof img === 'object' && img !== null ? (img as Record<string, unknown>) : null
  if (imgObj) {
    const cap =
      typeof imgObj.caption === 'string'
        ? imgObj.caption
        : typeof imgObj.Caption === 'string'
          ? (imgObj.Caption as string)
          : ''
    return cap.trim() !== '' ? cap : '[Imagem]'
  }

  const vid = raw.videoMessage ?? raw.video_message
  const vidObj = typeof vid === 'object' && vid !== null ? (vid as Record<string, unknown>) : null
  if (vidObj) {
    const cap =
      typeof vidObj.caption === 'string'
        ? vidObj.caption
        : ''
    return cap.trim() !== '' ? cap : '[Vídeo]'
  }

  const doc = raw.documentMessage ?? raw.document_message
  const docObj = typeof doc === 'object' && doc !== null ? (doc as Record<string, unknown>) : null
  if (docObj) {
    const title =
      typeof docObj.title === 'string'
        ? docObj.title
        : typeof docObj.fileName === 'string'
          ? docObj.fileName
          : ''
    return title.trim() !== '' ? title : '[Documento]'
  }

  if ((raw.audioMessage ?? raw.audio_message) !== undefined) return '🎤 Áudio'
  if ((raw.stickerMessage ?? raw.sticker_message) !== undefined) return '🎭 Sticker'

  const wrapperKeys = [
    'ephemeralMessage',
    'ephemeral_message',
    'viewOnceMessage',
    'view_once_message',
    'viewOnceMessageV2',
    'view_once_message_v2',
    'documentWithCaptionMessage',
    'document_with_caption_message',
    'buttonsMessage',
    'buttons_message',
    'templateMessage',
    'template_message',
    'editedMessage',
    'edited_message',
    'interactiveMessage',
    'interactive_message',
  ] as const

  for (const w of wrapperKeys) {
    const wrap = raw[w]
    const rec = typeof wrap === 'object' && wrap !== null ? (wrap as Record<string, unknown>) : null
    if (!rec?.message || typeof rec.message !== 'object' || rec.message === null)
      continue
    const nested = extractBodyFromProtoMessage(rec.message as Record<string, unknown>, depth + 1)
    if (nested !== '') return nested
    const nestedHydrated =
      typeof rec.hydratedContentText === 'string' ? rec.hydratedContentText : ''
    if (nestedHydrated.trim() !== '') return nestedHydrated
  }

  const listRsp = raw.listResponseMessage ?? raw.list_response_message
  const listObj =
    typeof listRsp === 'object' && listRsp !== null ? (listRsp as Record<string, unknown>) : null
  if (typeof listObj?.title === 'string' && listObj.title.trim() !== '') return listObj.title

  const btnRsp =
    raw.buttonsResponseMessage ??
    raw.templateButtonReplyMessage ??
    raw.buttons_response_message
  const btnObj =
    typeof btnRsp === 'object' && btnRsp !== null ? (btnRsp as Record<string, unknown>) : null
  if (typeof btnObj?.selectedDisplayText === 'string' && btnObj.selectedDisplayText.trim() !== '')
    return btnObj.selectedDisplayText as string

  const protocol = raw.protocolMessage ?? raw.protocol_message
  const protoObj =
    typeof protocol === 'object' && protocol !== null ? (protocol as Record<string, unknown>) : null
  if (
    protoObj &&
    protoObj.editedMessage &&
    typeof protoObj.editedMessage === 'object' &&
    protoObj.editedMessage !== null
  ) {
    const ne = extractBodyFromProtoMessage(
      protoObj.editedMessage as Record<string, unknown>,
      depth + 1
    )
    if (ne !== '') return ne
  }

  return ''
}

/** Extrai texto legível de uma mensagem da Evolution/Baileys. */
export function extractMessageText(msg: EvolutionMessage): string {
  const m = msg.message
  if (!m || typeof m !== 'object') return ''
  const r = extractBodyFromProtoMessage(m as Record<string, unknown>, 0)
  return r.trim() !== '' ? r : ''
}

/** Remove o sufixo @s.whatsapp.net / @g.us do JID. */
export function jidToPhone(jid: string): string {
  return jid
    .replace(/@s\.whatsapp\.net$/, '')
    .replace(/@g\.us$/, '')
    .replace(/@(lid|c\.us)$/, '')
}

/** Formata número WhatsApp para exibição. */
export function formatPhone(jid: string): string {
  const raw = jidToPhone(jid)
  if (raw.startsWith('55') && raw.length >= 12) {
    const ddd = raw.slice(2, 4)
    const rest = raw.slice(4)
    const part1 = rest.length === 9 ? rest.slice(0, 5) : rest.slice(0, 4)
    const part2 = rest.slice(part1.length)
    return `+55 (${ddd}) ${part1}-${part2}`
  }
  return `+${raw}`
}
