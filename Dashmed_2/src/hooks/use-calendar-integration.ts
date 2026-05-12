import type { Session } from '@supabase/supabase-js'
import { useCallback, useEffect, useState } from 'react'

import {
  clearCalendarOAuthWorkspaceFlag,
  persistGoogleCalendarFromSession,
  CALENDAR_OAUTH_WORKSPACE_KEY,
} from '@/lib/calendar-integration-persist'
import { supabase } from '@/lib/supabase'
import type { CalendarIntegration } from '@/types/database'
import { useActiveWorkspace } from '@/hooks/use-workspaces'
import { useAuth } from '@/hooks/use-auth'

const GOOGLE_CALENDAR_SCOPES = [
  'https://www.googleapis.com/auth/calendar',
  'https://www.googleapis.com/auth/calendar.events',
].join(' ')

const GOOGLE_OAUTH_CALLBACK_PATH = '/auth/google-calendar/callback'

export function useCalendarIntegration() {
  const workspace = useActiveWorkspace()
  const { user } = useAuth()
  const [integration, setIntegration] = useState<CalendarIntegration | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    if (!workspace || !user) {
      setIntegration(null)
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)
    const { data, error: dbErr } = await supabase
      .from('calendar_integrations')
      .select('*')
      .eq('workspace_id', workspace.id)
      .eq('user_id', user.id)
      .eq('provider', 'google')
      .maybeSingle()
    if (dbErr) {
      setError(dbErr.message)
      setLoading(false)
      return
    }
    setIntegration((data as CalendarIntegration | null) ?? null)
    setLoading(false)
  }, [workspace?.id, user?.id])

  useEffect(() => {
    void reload()
  }, [reload])

  /**
   * Conecta Google Calendar SEM trocar o usuário do Supabase.
   * Faz OAuth code flow em popup e troca o `code` por tokens via Edge Function.
   */
  async function connectGoogle(): Promise<{ ok: boolean; error?: string }> {
    if (!workspace) return { ok: false, error: 'Sem workspace ativo.' }

    const functionUrl = `${import.meta.env.VITE_SUPABASE_URL as string}/functions/v1/google-calendar-oauth`
    const redirectUri = `${window.location.origin}${GOOGLE_OAUTH_CALLBACK_PATH}`
    const state = crypto.randomUUID()
    const {
      data: { session },
    } = await supabase.auth.getSession()
    const token = session?.access_token
    if (!token) return { ok: false, error: 'Sessão expirada. Faça login novamente.' }

    const startRes = await fetch(functionUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        action: 'start',
        redirect_uri: redirectUri,
        scopes: GOOGLE_CALENDAR_SCOPES,
        state,
      }),
    })
    const startJson = (await startRes.json().catch(() => null)) as
      | { auth_url?: string; error?: string }
      | null
    if (!startRes.ok || !startJson?.auth_url) {
      return { ok: false, error: startJson?.error ?? `HTTP ${startRes.status}` }
    }

    const popup = window.open(startJson.auth_url, 'dashmed_google_calendar_oauth', 'popup=yes,width=520,height=720')
    if (!popup) return { ok: false, error: 'Popup bloqueado. Habilite popups e tente novamente.' }

    return await new Promise((resolve) => {
      let done = false
      const timeout = window.setTimeout(() => {
        if (done) return
        done = true
        window.removeEventListener('message', onMessage)
        try {
          popup.close()
        } catch {
          /* ignore */
        }
        resolve({ ok: false, error: 'Tempo excedido ao conectar o Google Calendar.' })
      }, 120_000)

      const onMessage = async (ev: MessageEvent) => {
        if (ev.origin !== window.location.origin) return
        const data = ev.data as
          | { type: 'dashmed:google_calendar_oauth'; ok: true; code: string; state: string }
          | { type: 'dashmed:google_calendar_oauth'; ok: false; error: string; state?: string }
          | null
        if (!data || data.type !== 'dashmed:google_calendar_oauth') return
        if (data.state && data.state !== state) return

        window.clearTimeout(timeout)
        window.removeEventListener('message', onMessage)
        done = true
        try {
          popup.close()
        } catch {
          /* ignore */
        }

        if (!data.ok) {
          resolve({ ok: false, error: data.error })
          return
        }

        const res = await fetch(functionUrl, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            action: 'exchange',
            code: data.code,
            redirect_uri: redirectUri,
            workspace_id: workspace.id,
          }),
        })
        const json = (await res.json().catch(() => null)) as { error?: string } | null
        if (!res.ok) {
          resolve({ ok: false, error: json?.error ?? `HTTP ${res.status}` })
          return
        }

        await reload()
        resolve({ ok: true })
      }

      window.addEventListener('message', onMessage)
    })
  }

  /** Fluxo antigo (provider_token) mantido para compatibilidade, sem efeito no novo. */
  useEffect(() => {
    if (!workspace || !user) return

    async function persistFromSession(session: Session | null) {
      if (!session?.provider_token) return false

      const result = await persistGoogleCalendarFromSession(session, workspace!.id)
      if (!result.ok) {
        setError(result.error)
        return false
      }
      if (!result.saved) return false
      clearCalendarOAuthWorkspaceFlag()
      await reload()
      return true
    }

    // 1) Tenta capturar imediatamente da sessão atual (caso de redirect OAuth)
    void supabase.auth.getSession().then(({ data }) => {
      void persistFromSession(data.session)
    })

    // 2) E também escuta eventos futuros (refresh, link novo)
    const { data: sub } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (
        event !== 'SIGNED_IN' &&
        event !== 'TOKEN_REFRESHED' &&
        event !== 'USER_UPDATED' &&
        event !== 'INITIAL_SESSION'
      ) {
        return
      }
      await persistFromSession(session)
    })
    return () => {
      sub.subscription.unsubscribe()
    }
  }, [workspace?.id, user?.id, reload])

  async function disconnect(): Promise<void> {
    if (!integration || !workspace) return
    // Apaga localmente todos os eventos vinculados ao Google (pull e push).
    // O usuário mantém os eventos no próprio Google Calendar — só limpa o Dashmed.
    await supabase
      .from('medical_appointments')
      .delete()
      .eq('workspace_id', workspace.id)
      .not('google_event_id', 'is', null)
    await supabase
      .from('medical_meetings')
      .delete()
      .eq('workspace_id', workspace.id)
      .not('google_event_id', 'is', null)
    await supabase.from('calendar_integrations').delete().eq('id', integration.id)
    await reload()
  }

  async function setCalendarId(calendarId: string): Promise<{ ok: boolean; error?: string }> {
    if (!integration) return { ok: false, error: 'Sem integração ativa.' }
    const { error: upErr } = await supabase
      .from('calendar_integrations')
      .update({ google_calendar_id: calendarId })
      .eq('id', integration.id)
    if (upErr) return { ok: false, error: upErr.message }
    await reload()
    return { ok: true }
  }

  return { integration, loading, error, reload, connectGoogle, disconnect, setCalendarId }
}
