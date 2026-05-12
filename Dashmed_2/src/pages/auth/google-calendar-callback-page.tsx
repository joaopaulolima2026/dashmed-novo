import { useEffect } from 'react'
import { Loader2 } from 'lucide-react'

import { DashmedTrademarkBanner } from '@/components/brand/dashmed-trademark'

export function GoogleCalendarCallbackPage() {
  useEffect(() => {
    const url = new URL(window.location.href)
    const code = url.searchParams.get('code')
    const state = url.searchParams.get('state') ?? undefined
    const error = url.searchParams.get('error')
    const errorDescription = url.searchParams.get('error_description')

    const payload =
      code && !error
        ? { type: 'dashmed:google_calendar_oauth' as const, ok: true as const, code, state }
        : {
            type: 'dashmed:google_calendar_oauth' as const,
            ok: false as const,
            error: errorDescription ?? error ?? 'Falha no OAuth do Google.',
            state,
          }

    try {
      window.opener?.postMessage(payload, window.location.origin)
    } catch {
      /* ignore */
    }
    // Fecha o popup logo após enviar o resultado
    window.setTimeout(() => {
      try {
        window.close()
      } catch {
        /* ignore */
      }
    }, 120)
  }, [])

  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-6 bg-background p-6 text-muted-foreground">
      <DashmedTrademarkBanner className="w-full max-w-sm" />
      <div className="flex flex-col items-center gap-2">
        <Loader2 className="h-6 w-6 animate-spin" />
        <p className="text-sm text-foreground">Conectando Google Calendar…</p>
      </div>
    </main>
  )
}

