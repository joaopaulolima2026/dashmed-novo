import { Navigate } from 'react-router-dom'

import { useActiveWorkspace } from '@/hooks/use-workspaces'

/** Bloqueia rotas IA quando o workspace ativo não tem `ai_enabled=true`. */
export function RequireAi({ children }: { children: React.ReactNode }) {
  const workspace = useActiveWorkspace()
  if (workspace && !workspace.ai_enabled) {
    return <Navigate to="/" replace />
  }
  return <>{children}</>
}
