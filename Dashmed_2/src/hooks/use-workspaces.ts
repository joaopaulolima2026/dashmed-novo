import { useEffect } from 'react'

import { supabase } from '@/lib/supabase'
import { useAuthStore } from '@/stores/auth-store'
import {
  selectActiveWorkspaceSettings,
  useWorkspaceStore,
  type WorkspaceWithRole,
} from '@/stores/workspace-store'
import type { Workspace, WorkspaceRole, WorkspaceSettings } from '@/types/database'

interface MemberRow {
  workspace_id: string
  role: WorkspaceRole
}

export async function loadWorkspaces(userId: string) {
  const { setWorkspaces, replaceWorkspaceSettings, setLoading } =
    useWorkspaceStore.getState()
  setLoading(true)

  const [membersRes, ownedRes] = await Promise.all([
    supabase
      .from('workspace_members')
      .select('workspace_id, role')
      .eq('user_id', userId),
    supabase.from('workspaces').select('*').eq('owner_id', userId),
  ])

  if (membersRes.error) {
    console.error('[loadWorkspaces] members:', membersRes.error)
  }
  if (ownedRes.error) {
    console.error('[loadWorkspaces] owned workspaces:', ownedRes.error)
  }

  const members = (membersRes.data ?? []) as MemberRow[]
  const ownedRows = (ownedRes.data ?? []) as Workspace[]

  if (membersRes.error && ownedRes.error) {
    replaceWorkspaceSettings([])
    setWorkspaces([])
    return
  }

  const workspaceById = new Map<string, Workspace>()
  for (const w of ownedRows) {
    workspaceById.set(w.id, w)
  }

  const roleByWorkspace = new Map<string, WorkspaceRole>(
    members.map((m) => [m.workspace_id, m.role])
  )
  for (const w of ownedRows) {
    if (!roleByWorkspace.has(w.id)) {
      roleByWorkspace.set(w.id, 'owner')
    }
  }

  const memberOnlyIds = members
    .map((m) => m.workspace_id)
    .filter((id) => !workspaceById.has(id))

  if (memberOnlyIds.length > 0) {
    const { data: wsData, error: wsErr } = await supabase
      .from('workspaces')
      .select('*')
      .in('id', memberOnlyIds)
      .order('created_at', { ascending: true })

    if (wsErr) {
      console.error('[loadWorkspaces] workspaces (member-only):', wsErr)
      replaceWorkspaceSettings([])
      setWorkspaces([])
      return
    }
    for (const w of wsData ?? []) {
      workspaceById.set(w.id, w as Workspace)
    }
  }

  const workspaces = [...workspaceById.values()].sort(
    (a, b) =>
      new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
  )

  if (workspaces.length === 0) {
    replaceWorkspaceSettings([])
    setWorkspaces([])
    return
  }

  const ids = workspaces.map((w) => w.id)

  const { data: settingsData, error: settingsErr } = await supabase
    .from('workspace_settings')
    .select('*')
    .in('workspace_id', ids)

  if (settingsErr) {
    console.error('[loadWorkspaces] settings:', settingsErr)
  }

  const result: WorkspaceWithRole[] = workspaces.map((w) => ({
    ...w,
    role: roleByWorkspace.get(w.id) ?? 'member',
  }))

  replaceWorkspaceSettings(
    (settingsData ?? []) as WorkspaceSettings[]
  )
  setWorkspaces(result)
}

export function useWorkspacesSync() {
  const userId = useAuthStore((s) => s.user?.id ?? null)
  const reset = useWorkspaceStore((s) => s.reset)

  useEffect(() => {
    if (!userId) {
      reset()
      return
    }
    loadWorkspaces(userId)
  }, [userId, reset])
}

export function useActiveWorkspace() {
  const workspaces = useWorkspaceStore((s) => s.workspaces)
  const activeId = useWorkspaceStore((s) => s.activeWorkspaceId)
  return workspaces.find((w) => w.id === activeId) ?? null
}

export function useActiveWorkspaceSettings() {
  return useWorkspaceStore(selectActiveWorkspaceSettings)
}
