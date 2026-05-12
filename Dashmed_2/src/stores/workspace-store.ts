import { create } from 'zustand'
import { persist } from 'zustand/middleware'

import type { Workspace, WorkspaceRole, WorkspaceSettings } from '@/types/database'

export interface WorkspaceWithRole extends Workspace {
  role: WorkspaceRole
}

interface WorkspaceState {
  workspaces: WorkspaceWithRole[]
  settingsByWorkspaceId: Partial<Record<string, WorkspaceSettings>>
  activeWorkspaceId: string | null
  loading: boolean
  setWorkspaces: (workspaces: WorkspaceWithRole[]) => void
  replaceWorkspaceSettings: (rows: WorkspaceSettings[]) => void
  patchWorkspaceSettings: (
    workspaceId: string,
    patch: Partial<WorkspaceSettings>
  ) => void
  setActiveWorkspace: (id: string) => void
  setLoading: (loading: boolean) => void
  reset: () => void
}

export const useWorkspaceStore = create<WorkspaceState>()(
  persist(
    (set, get) => ({
      workspaces: [],
      settingsByWorkspaceId: {},
      activeWorkspaceId: null,
      loading: true,
      setWorkspaces: (workspaces) => {
        const current = get().activeWorkspaceId
        const stillValid =
          current && workspaces.some((w) => w.id === current)
            ? current
            : (workspaces[0]?.id ?? null)
        set({
          workspaces,
          activeWorkspaceId: stillValid,
          loading: false,
        })
      },
      replaceWorkspaceSettings: (rows) => {
        const settingsByWorkspaceId: Partial<Record<string, WorkspaceSettings>> =
          {}
        for (const row of rows) {
          settingsByWorkspaceId[row.workspace_id] = row
        }
        set({ settingsByWorkspaceId })
      },
      patchWorkspaceSettings: (workspaceId, patch) => {
        const prev = get().settingsByWorkspaceId[workspaceId]
        if (!prev) return
        set({
          settingsByWorkspaceId: {
            ...get().settingsByWorkspaceId,
            [workspaceId]: { ...prev, ...patch },
          },
        })
      },
      setActiveWorkspace: (activeWorkspaceId) => set({ activeWorkspaceId }),
      setLoading: (loading) => set({ loading }),
      // loading: true — evita flash para onboarding no 1.º render autenticado
      // (reset corre antes de loadWorkspaces no efeito; loading false faria
      // RequireWorkspace redirecionar com lista ainda vazia).
      reset: () =>
        set({
          workspaces: [],
          settingsByWorkspaceId: {},
          activeWorkspaceId: null,
          loading: true,
        }),
    }),
    {
      name: 'dashmed:workspace',
      partialize: (state) => ({ activeWorkspaceId: state.activeWorkspaceId }),
    }
  )
)

export const selectActiveWorkspace = (state: WorkspaceState) =>
  state.workspaces.find((w) => w.id === state.activeWorkspaceId) ?? null

export const selectActiveWorkspaceSettings = (state: WorkspaceState) =>
  state.activeWorkspaceId
    ? (state.settingsByWorkspaceId[state.activeWorkspaceId] ?? null)
    : null
