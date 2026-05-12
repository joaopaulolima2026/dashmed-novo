import { useCallback, useEffect, useState } from 'react'

import { supabase } from '@/lib/supabase'
import type { Profile, WorkspaceRole, WorkspaceMember } from '@/types/database'

export interface MemberWithProfile extends WorkspaceMember {
  profile: Profile | null
}

export function useWorkspaceMembers(workspaceId: string | null | undefined) {
  const [members, setMembers] = useState<MemberWithProfile[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    if (!workspaceId) {
      setMembers([])
      setLoading(false)
      setError(null)
      return
    }
    setLoading(true)
    setError(null)

    const { data: memRows, error: memErr } = await supabase
      .from('workspace_members')
      .select('workspace_id, user_id, role, invited_by, invited_at, joined_at')
      .eq('workspace_id', workspaceId)

    if (memErr || !memRows) {
      setError(memErr?.message ?? 'Erro ao listar membros.')
      setMembers([])
      setLoading(false)
      return
    }

    const rows = memRows as WorkspaceMember[]
    const ids = rows.map((r) => r.user_id)
    let profileById: Record<string, Profile> = {}

    if (ids.length > 0) {
      const { data: profiles, error: profErr } = await supabase
        .from('profiles')
        .select('*')
        .in('id', ids)

      if (profErr) {
        console.error('[useWorkspaceMembers] profiles:', profErr)
      }

      profileById = Object.fromEntries(
        ((profiles ?? []) as Profile[]).map((p) => [p.id, p])
      )
    }

    const merged = rows.map((m) => ({
      ...m,
      profile: profileById[m.user_id] ?? null,
    }))
    merged.sort((a, b) => {
      const ar = rankRole(a.role)
      const br = rankRole(b.role)
      if (ar !== br) return ar - br
      const an = a.profile?.full_name ?? ''
      const bn = b.profile?.full_name ?? ''
      return an.localeCompare(bn, 'pt-BR')
    })

    setMembers(merged)
    setLoading(false)
  }, [workspaceId])

  useEffect(() => {
    /**
     * Carregar membros do workspace ativo ao montar / quando o ID muda.
     * ESLint recomenda TanStack Query; aqui fazemos bypass explícito.
     */
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch Supabase síncrono no arranque
    void reload()
  }, [reload])

  return { members, loading, error, reload }
}

function rankRole(r: WorkspaceRole): number {
  if (r === 'owner') return 0
  if (r === 'admin') return 1
  return 2
}
