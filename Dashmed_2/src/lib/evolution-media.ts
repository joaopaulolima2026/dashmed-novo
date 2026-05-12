import type { EvolutionMessage } from '@/lib/evolution-api'

const BASE_URL = (import.meta.env.VITE_EVOLUTION_API_URL as string).replace(/\/$/, '')
const API_KEY = import.meta.env.VITE_EVOLUTION_API_KEY as string

function headers(): HeadersInit {
  return { apikey: API_KEY, 'Content-Type': 'application/json' }
}

export type MessageMediaKind = 'image' | 'audio' | 'video' | 'document' | 'sticker' | 'text'

/** Identifica que tipo de mídia (se houver) está nesta mensagem. */
export function getMessageMediaKind(msg: EvolutionMessage): MessageMediaKind {
  const m = msg.message
  if (!m) return 'text'
  if ('imageMessage' in m && m.imageMessage) return 'image'
  if ('videoMessage' in m && m.videoMessage) return 'video'
  if ('audioMessage' in m && m.audioMessage) return 'audio'
  if ('stickerMessage' in m && m.stickerMessage) return 'sticker'
  if ('documentMessage' in m && m.documentMessage) return 'document'
  return 'text'
}

/** Caption embutida em image/video, ou title do documento. */
export function getMessageCaption(msg: EvolutionMessage): string {
  const m = msg.message
  if (!m) return ''
  type WithCaption = { caption?: string }
  type WithTitle = { title?: string; fileName?: string }
  const im = (m as { imageMessage?: WithCaption }).imageMessage
  if (im?.caption) return im.caption
  const vm = (m as { videoMessage?: WithCaption }).videoMessage
  if (vm?.caption) return vm.caption
  const dm = (m as { documentMessage?: WithTitle }).documentMessage
  if (dm?.title || dm?.fileName) return dm.title ?? dm.fileName ?? ''
  return ''
}

/** Mimetype/fileName se disponíveis no payload da mensagem. */
export function getMessageMediaMeta(msg: EvolutionMessage): {
  mimetype?: string
  fileName?: string
} {
  const m = msg.message
  if (!m) return {}
  type Media = { mimetype?: string; fileName?: string; title?: string }
  const candidates = [
    (m as { imageMessage?: Media }).imageMessage,
    (m as { videoMessage?: Media }).videoMessage,
    (m as { audioMessage?: Media }).audioMessage,
    (m as { documentMessage?: Media }).documentMessage,
    (m as { stickerMessage?: Media }).stickerMessage,
  ].filter(Boolean) as Media[]
  for (const c of candidates) {
    if (c.mimetype || c.fileName || c.title) {
      return { mimetype: c.mimetype, fileName: c.fileName ?? c.title }
    }
  }
  return {}
}

export interface MediaBase64Result {
  base64: string
  mimetype: string
  mediaType: string
  fileName?: string
}

/** Busca o conteúdo da mídia em base64 (cliente baixa via Evolution → Whatsapp). */
export async function fetchMediaBase64(
  instanceName: string,
  message: EvolutionMessage
): Promise<MediaBase64Result | null> {
  try {
    const res = await fetch(
      `${BASE_URL}/chat/getBase64FromMediaMessage/${encodeURIComponent(instanceName)}`,
      {
        method: 'POST',
        headers: headers(),
        body: JSON.stringify({
          message: { key: message.key },
          convertToMp4: false,
        }),
      }
    )
    if (!res.ok) return null
    const data = (await res.json()) as Partial<MediaBase64Result>
    if (!data.base64) return null
    return {
      base64: data.base64,
      mimetype: data.mimetype ?? 'application/octet-stream',
      mediaType: data.mediaType ?? 'unknown',
      fileName: data.fileName,
    }
  } catch {
    return null
  }
}

/** Converte base64 em data URL pra usar em <img>/<audio>/<video>. */
export function base64ToDataUrl(b64: string, mimetype: string): string {
  // Alguns retornos vêm já com prefixo, normaliza
  if (b64.startsWith('data:')) return b64
  return `data:${mimetype};base64,${b64}`
}

/** Lê um File como base64 puro (sem o prefixo data:...). */
export function fileToBase64(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const result = reader.result as string
      const comma = result.indexOf(',')
      resolve(comma === -1 ? result : result.slice(comma + 1))
    }
    reader.onerror = () => reject(reader.error ?? new Error('Falha ao ler arquivo'))
    reader.readAsDataURL(file)
  })
}

function jidToNumber(jid: string): string {
  return jid.replace(/@s\.whatsapp\.net$/, '').replace(/@g\.us$/, '').replace(/@(lid|c\.us)$/, '')
}

export type SendMediaResult =
  | { ok: true }
  | { ok: false; error: string }

async function postSend(path: string, body: unknown): Promise<SendMediaResult> {
  try {
    const res = await fetch(`${BASE_URL}${path}`, {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify(body),
    })
    if (!res.ok) {
      const text = await res.text().catch(() => '')
      return { ok: false, error: `Evolution ${res.status}: ${text.slice(0, 200)}` }
    }
    return { ok: true }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  }
}

/** Envia imagem, vídeo ou documento via Evolution sendMedia. */
export async function sendMediaFile(
  instanceName: string,
  remoteJid: string,
  file: File,
  caption?: string
): Promise<SendMediaResult> {
  const number = jidToNumber(remoteJid)
  if (!number) return { ok: false, error: 'JID inválido.' }

  const base64 = await fileToBase64(file).catch(() => null)
  if (!base64) return { ok: false, error: 'Falha ao ler o arquivo.' }

  const mime = file.type || 'application/octet-stream'
  const mediatype: 'image' | 'video' | 'document' =
    mime.startsWith('image/') ? 'image' :
    mime.startsWith('video/') ? 'video' : 'document'

  return postSend(
    `/message/sendMedia/${encodeURIComponent(instanceName)}`,
    {
      number,
      mediatype,
      media: base64,
      mimetype: mime,
      fileName: file.name,
      ...(caption ? { caption } : {}),
    }
  )
}

/** Envia áudio (PTT — push-to-talk) via Evolution sendWhatsAppAudio. */
export async function sendAudioBlob(
  instanceName: string,
  remoteJid: string,
  blob: Blob
): Promise<SendMediaResult> {
  const number = jidToNumber(remoteJid)
  if (!number) return { ok: false, error: 'JID inválido.' }

  const base64 = await fileToBase64(blob).catch(() => null)
  if (!base64) return { ok: false, error: 'Falha ao ler o áudio.' }

  return postSend(
    `/message/sendWhatsAppAudio/${encodeURIComponent(instanceName)}`,
    { number, audio: base64, encoding: true }
  )
}
