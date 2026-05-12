import { Loader2 } from 'lucide-react'
import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'

import { useWorkspaceStore } from '@/stores/workspace-store'

export function RequireWorkspace({ children }: { children: ReactNode }) {
  const workspaces = useWorkspaceStore((s) => s.workspaces)
  const loading = useWorkspaceStore((s) => s.loading)

  if (loading) {
    return (
      <div className="flex min-h-svh items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    )
  }

  if (workspaces.length === 0) {
    return <Navigate to="/onboarding/create-workspace" replace />
  }

  return <>{children}</>
}
