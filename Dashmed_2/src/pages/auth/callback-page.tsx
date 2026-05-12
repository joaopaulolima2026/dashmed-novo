import { useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Loader2 } from 'lucide-react'

import { DashmedTrademarkBanner } from '@/components/brand/dashmed-trademark'
import { useAuth } from '@/hooks/use-auth'
import {
  clearCalendarOAuthWorkspaceFlag,
  persistGoogleCalendarFromSession,
  resolveWorkspaceIdForCalendarPersist,
} from '@/lib/calendar-integration-persist'
import { supabase } from '@/lib/supabase'

/**
 * Página de aterrissagem após magic link / OAuth.
 * O client (detectSessionInUrl) processa o token; antes de redirecionar,
 * tentamos gravar tokens do Google Calendar — o `provider_token` costuma
 * existir só logo após o redirect e a página de destino pode montar tarde.
 */
export function CallbackPage() {
  const { status } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const next = params.get('next')

  useEffect(() => {
    if (status === 'loading') return

    if (status === 'unauthenticated') {
      navigate('/auth/login', { replace: true })
      return
    }

    if (status !== 'authenticated') return

    let cancelled = false

    async function afterSessionReady() {
      const workspaceId = resolveWorkspaceIdForCalendarPersist()

      const tryPersist = async () => {
        if (!workspaceId || cancelled) return
        const {
          data: { session },
        } = await supabase.auth.getSession()
        if (!session || cancelled) return
        await persistGoogleCalendarFromSession(session, workspaceId)
      }

      await tryPersist()
      await new Promise((r) => setTimeout(r, 280))
      if (!cancelled) await tryPersist()

      clearCalendarOAuthWorkspaceFlag()
      if (!cancelled) navigate(next ?? '/', { replace: true })
    }

    void afterSessionReady()
    return () => {
      cancelled = true
    }
  }, [status, navigate, next])

  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-6 bg-background p-6 text-muted-foreground">
      <DashmedTrademarkBanner className="w-full max-w-sm" />
      <div className="flex flex-col items-center gap-2">
        <Loader2 className="h-6 w-6 animate-spin" />
        <p className="text-sm text-foreground">Processando autenticação…</p>
      </div>
    </main>
  )
}
