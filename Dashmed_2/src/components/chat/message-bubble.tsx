import {
  Check,
  CheckCheck,
  Clock,
  Download,
  FileText,
  Loader2,
  Pause,
  Play,
  RefreshCw,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { Button } from '@/components/ui/button'
import { extractMessageText, type EvolutionMessage } from '@/lib/evolution-api'
import {
  base64ToDataUrl,
  fetchMediaBase64,
  getMessageCaption,
  getMessageMediaKind,
  getMessageMediaMeta,
} from '@/lib/evolution-media'
import { cn } from '@/lib/utils'

interface MessageBubbleProps {
  msg: EvolutionMessage
  instanceName: string
  formatTimestamp: (ts: number) => string
}

/** Cache em memória pra evitar baixar a mesma mídia toda vez que a lista atualiza. */
const mediaCache = new Map<string, { url: string; mimetype: string; fileName?: string }>()

function cacheKey(msg: EvolutionMessage): string {
  return `${msg.key.id}:${msg.key.remoteJid}:${String(msg.key.fromMe)}`
}

export function MessageBubble({ msg, instanceName, formatTimestamp }: MessageBubbleProps) {
  const fromMe = msg.key.fromMe
  const kind = getMessageMediaKind(msg)
  const caption = getMessageCaption(msg)
  const text = extractMessageText(msg)

  return (
    <div className={cn('flex', fromMe ? 'justify-end' : 'justify-start')}>
      <div
        className={cn(
          'max-w-[72%] overflow-hidden rounded-2xl text-sm leading-snug',
          fromMe
            ? 'rounded-tr-sm bg-primary text-primary-foreground'
            : 'rounded-tl-sm bg-muted text-foreground'
        )}
      >
        {!fromMe && msg.pushName && (
          <p className="mb-0 px-3.5 pt-2 text-[10px] font-medium text-primary opacity-80">
            {msg.pushName}
          </p>
        )}

        {(kind === 'image' || kind === 'sticker') && (
          <MediaImage msg={msg} instanceName={instanceName} kind={kind} />
        )}
        {kind === 'video' && <MediaVideo msg={msg} instanceName={instanceName} />}
        {kind === 'audio' && <MediaAudio msg={msg} instanceName={instanceName} fromMe={fromMe} />}
        {kind === 'document' && <MediaDocument msg={msg} instanceName={instanceName} />}

        {(text || caption) && (
          <p className="whitespace-pre-wrap break-words px-3.5 py-2">
            {text || caption}
          </p>
        )}

        {/* Quando é áudio/sticker sem caption, sem texto, ainda mostra o timestamp embaixo. */}
        <div
          className={cn(
            'flex items-center justify-end gap-1 px-3.5 pb-1.5 pt-0 text-[10px]',
            fromMe ? 'text-primary-foreground/70' : 'text-muted-foreground'
          )}
        >
          <span>{formatTimestamp(msg.messageTimestamp)}</span>
          {fromMe && <DeliveryStatus status={msg.status} />}
        </div>
      </div>
    </div>
  )
}

// ─── Indicador de entrega (estilo WhatsApp) ──────────────────────────────────

/** Mapeia o `status` do Baileys/Evolution para os ticks padrão do WhatsApp.
 *  - PENDING            → relógio (ainda não saiu do servidor)
 *  - SERVER_ACK / SENT  → 1 tick (entregue ao servidor)
 *  - DELIVERY_ACK       → 2 ticks cinza (entregue ao destinatário)
 *  - READ / PLAYED      → 2 ticks azuis (lido) */
function DeliveryStatus({ status }: { status?: string }) {
  const s = (status ?? '').toUpperCase()
  if (s === 'READ' || s === 'PLAYED') {
    return <CheckCheck className="h-3.5 w-3.5 text-sky-400" aria-label="Lido" />
  }
  if (s === 'DELIVERY_ACK' || s === 'DELIVERED') {
    return <CheckCheck className="h-3.5 w-3.5 opacity-80" aria-label="Entregue" />
  }
  if (s === 'SERVER_ACK' || s === 'SENT') {
    return <Check className="h-3.5 w-3.5 opacity-80" aria-label="Enviado" />
  }
  /* PENDING ou desconhecido — mostra relógio até receber primeiro ack. */
  return <Clock className="h-3 w-3 opacity-70" aria-label="Enviando" />
}

// ─── Helpers que carregam mídia sob demanda ──────────────────────────────────

function useLazyMedia(msg: EvolutionMessage, instanceName: string) {
  const key = cacheKey(msg)
  const cached = mediaCache.get(key)
  const [url, setUrl] = useState<string | null>(cached?.url ?? null)
  const [mimetype, setMimetype] = useState<string>(cached?.mimetype ?? '')
  const [fileName, setFileName] = useState<string | undefined>(cached?.fileName)
  const [loading, setLoading] = useState<boolean>(!cached)
  const [error, setError] = useState<string | null>(null)
  const triedRef = useRef(false)

  async function load() {
    setLoading(true)
    setError(null)
    const data = await fetchMediaBase64(instanceName, msg)
    if (!data) {
      setLoading(false)
      setError('Não foi possível carregar a mídia.')
      return
    }
    const dataUrl = base64ToDataUrl(data.base64, data.mimetype)
    mediaCache.set(key, { url: dataUrl, mimetype: data.mimetype, fileName: data.fileName })
    setUrl(dataUrl)
    setMimetype(data.mimetype)
    setFileName(data.fileName)
    setLoading(false)
  }

  useEffect(() => {
    if (cached) return
    if (triedRef.current) return
    triedRef.current = true
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  return { url, mimetype, fileName, loading, error, retry: load }
}

interface MediaProps {
  msg: EvolutionMessage
  instanceName: string
}

function MediaSpinner({ tint }: { tint?: string }) {
  return (
    <div className={cn('flex h-40 w-60 items-center justify-center', tint)}>
      <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
    </div>
  )
}

function MediaError({ retry }: { retry: () => void }) {
  return (
    <div className="flex h-32 w-60 flex-col items-center justify-center gap-2 bg-black/20 p-3 text-center text-xs">
      <p>Falha ao carregar mídia.</p>
      <Button size="sm" variant="outline" onClick={() => void retry()}>
        <RefreshCw className="mr-1 h-3 w-3" />
        Tentar de novo
      </Button>
    </div>
  )
}

function MediaImage({ msg, instanceName, kind }: MediaProps & { kind: 'image' | 'sticker' }) {
  const { url, loading, error, retry } = useLazyMedia(msg, instanceName)
  if (loading) return <MediaSpinner />
  if (error || !url) return <MediaError retry={retry} />
  return (
    <a href={url} target="_blank" rel="noreferrer">
      <img
        src={url}
        alt=""
        className={cn(
          'block max-h-80 w-full object-cover',
          kind === 'sticker' && 'max-h-40 w-40 object-contain bg-black/5 p-2'
        )}
      />
    </a>
  )
}

function MediaVideo({ msg, instanceName }: MediaProps) {
  const { url, mimetype, loading, error, retry } = useLazyMedia(msg, instanceName)
  if (loading) return <MediaSpinner />
  if (error || !url) return <MediaError retry={retry} />
  return (
    <video controls preload="metadata" className="block max-h-80 w-full bg-black">
      <source src={url} type={mimetype} />
    </video>
  )
}

function formatAudioTime(s: number): string {
  if (!Number.isFinite(s) || s < 0) return '0:00'
  const m = Math.floor(s / 60)
  const sec = Math.floor(s % 60)
  return `${m}:${String(sec).padStart(2, '0')}`
}

function MediaAudio({
  msg,
  instanceName,
  fromMe,
}: MediaProps & { fromMe: boolean }) {
  const { url, loading, error, retry } = useLazyMedia(msg, instanceName)
  const audioRef = useRef<HTMLAudioElement>(null)
  const [playing, setPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)

  function togglePlay() {
    const a = audioRef.current
    if (!a) return
    if (a.paused) {
      void a.play().catch(() => {})
    } else {
      a.pause()
    }
  }

  function handleSeek(e: React.MouseEvent<HTMLDivElement>) {
    const a = audioRef.current
    if (!a || !duration || !Number.isFinite(duration)) return
    const rect = e.currentTarget.getBoundingClientRect()
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width))
    a.currentTime = ratio * duration
    setCurrentTime(a.currentTime)
  }

  if (loading) {
    return (
      <div className="flex items-center gap-2 px-3.5 py-2.5 text-xs">
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
        <span className={cn(fromMe ? 'text-primary-foreground/80' : 'text-muted-foreground')}>
          Carregando áudio…
        </span>
      </div>
    )
  }
  if (error || !url) {
    return (
      <div className="flex items-center gap-2 px-3.5 py-2.5">
        <Play className="h-3.5 w-3.5 opacity-50" />
        <Button size="sm" variant="ghost" onClick={() => void retry()}>
          Tentar de novo
        </Button>
      </div>
    )
  }

  const progress = duration > 0 ? (currentTime / duration) * 100 : 0

  return (
    <div className="flex min-w-[15rem] items-center gap-2.5 px-3 py-2.5">
      <audio
        ref={audioRef}
        src={url}
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false)
          setCurrentTime(0)
        }}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration
          if (Number.isFinite(d)) setDuration(d)
        }}
        onDurationChange={(e) => {
          const d = e.currentTarget.duration
          if (Number.isFinite(d)) setDuration(d)
        }}
        className="hidden"
      />
      <button
        type="button"
        onClick={togglePlay}
        className={cn(
          'flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors',
          fromMe
            ? 'bg-primary-foreground/20 text-primary-foreground hover:bg-primary-foreground/30'
            : 'bg-primary text-primary-foreground hover:bg-primary/90'
        )}
        aria-label={playing ? 'Pausar áudio' : 'Reproduzir áudio'}
      >
        {playing ? (
          <Pause className="h-4 w-4 fill-current" />
        ) : (
          <Play className="ml-0.5 h-4 w-4 fill-current" />
        )}
      </button>
      <div className="min-w-0 flex-1">
        <div
          className={cn(
            'h-1 cursor-pointer rounded-full',
            fromMe ? 'bg-primary-foreground/25' : 'bg-foreground/15'
          )}
          onClick={handleSeek}
        >
          <div
            className={cn(
              'h-full rounded-full transition-[width] duration-100 ease-linear',
              fromMe ? 'bg-primary-foreground/85' : 'bg-primary'
            )}
            style={{ width: `${progress}%` }}
          />
        </div>
        <p
          className={cn(
            'mt-1 text-[10px] tabular-nums',
            fromMe ? 'text-primary-foreground/70' : 'text-muted-foreground'
          )}
        >
          {formatAudioTime(currentTime)}
          {duration > 0 && ` / ${formatAudioTime(duration)}`}
        </p>
      </div>
    </div>
  )
}

function MediaDocument({ msg, instanceName }: MediaProps) {
  const meta = getMessageMediaMeta(msg)
  const { url, fileName, loading, error, retry } = useLazyMedia(msg, instanceName)
  const displayName = fileName || meta.fileName || 'documento'

  if (loading) {
    return (
      <div className="flex items-center gap-2 px-3.5 py-2.5 text-xs">
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
        Baixando…
      </div>
    )
  }
  if (error || !url) return <MediaError retry={retry} />
  return (
    <a
      href={url}
      download={displayName}
      target="_blank"
      rel="noreferrer"
      className="flex items-center gap-2 px-3.5 py-2.5 underline-offset-2 hover:underline"
    >
      <FileText className="h-4 w-4 shrink-0" />
      <span className="truncate text-xs">{displayName}</span>
      <Download className="h-3.5 w-3.5 shrink-0 opacity-70" />
    </a>
  )
}
