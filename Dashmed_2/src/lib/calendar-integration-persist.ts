import type { Session } from '@supabase/supabase-js'

import { supabase } from '@/lib/supabase'

const WORKSPACE_PERSIST_KEY = 'dashmed:workspace'
/** Definido em `connectGoogle` antes do redirect OAuth. */
export const CALENDAR_OAUTH_WORKSPACE_KEY = 'dashmed:calendar_oauth_workspace'

type PartialPersistedWorkspaceState = {
  state?: { activeWorkspaceId?: string | null }
}

/**
 * Workspace ativo persistido pelo zustand (sem depender do store montado).
 */
export function readPersistedActiveWorkspaceId(): string | null {
  try {
    const raw = localStorage.getItem(WORKSPACE_PERSIST_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as PartialPersistedWorkspaceState
    const id = parsed.state?.activeWorkspaceId
    return typeof id === 'string' && id.length > 0 ? id : null
  } catch {
    return null
  }
}

/**
 * Preferência: workspace escolhido no momento em que o usuário clicou em
 * conectar Google (evita corrida se o persist do zustand ainda não hidratou).
 */
export function resolveWorkspaceIdForCalendarPersist(): string | null {
  try {
    const fromSession = sessionStorage.getItem(CALENDAR_OAUTH_WORKSPACE_KEY)
    if (fromSession && fromSession.length > 0) return fromSession
  } catch {
    /* private mode / storage indisponível */
  }
  return readPersistedActiveWorkspaceId()
}

export function clearCalendarOAuthWorkspaceFlag(): void {
  try {
    sessionStorage.removeItem(CALENDAR_OAUTH_WORKSPACE_KEY)
  } catch {
    /* ignore */
  }
}

/**
 * Grava tokens do Google Calendar na tabela `calendar_integrations`.
 * Sem `provider_token` na sessão, retorna `saved: false` (não é erro).
 */
export async function persistGoogleCalendarFromSession(
  session: Session,
  workspaceId: string
): Promise<{ ok: true; saved: boolean } | { ok: false; error: string }> {
  const providerToken = session.provider_token
  if (!providerToken) return { ok: true, saved: false }

  const googleIdentity = session.user.identities?.find((i) => i.provider === 'google')
  const email =
    (googleIdentity?.identity_data as { email?: string } | undefined)?.email ?? null
  const expiresAt = new Date(Date.now() + 55 * 60 * 1000).toISOString()

  const payload = {
    workspace_id: workspaceId,
    user_id: session.user.id,
    provider: 'google' as const,
    access_token: providerToken,
    refresh_token: session.provider_refresh_token ?? null,
    expires_at: expiresAt,
    email,
  }

  const { error: upErr } = await supabase
    .from('calendar_integrations')
    .upsert(payload, { onConflict: 'workspace_id,user_id,provider' })

  if (upErr) return { ok: false, error: upErr.message }
  return { ok: true, saved: true }
}
