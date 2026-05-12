import { Outlet } from 'react-router-dom'

import { Header } from './header'
import { Sidebar } from './sidebar'
import { WorkspaceThemeBridge } from './workspace-theme-bridge'

export function AppShell() {
  return (
    <div className="flex h-svh bg-background text-foreground">
      <WorkspaceThemeBridge />
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col bg-[radial-gradient(circle_at_top,_rgba(12,151,98,0.08),_transparent_35%)]">
        <Header />
        <main className="flex-1 overflow-y-auto">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
