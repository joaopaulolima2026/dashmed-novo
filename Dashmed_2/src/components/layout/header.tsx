import { ChevronDown, LogOut, Moon, Sun, User } from 'lucide-react'
import { Link } from 'react-router-dom'

import { WorkspaceBrandMark } from '@/components/brand/workspace-brand-mark'
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useAuth } from '@/hooks/use-auth'
import {
  useActiveWorkspace,
  useActiveWorkspaceSettings,
} from '@/hooks/use-workspaces'
import { WorkspaceSwitcher } from '@/components/layout/workspace-switcher'
import { dashboardLogoSrc } from '@/lib/dashmed-brand'
import { supabase } from '@/lib/supabase'
import { useWorkspaceStore } from '@/stores/workspace-store'
import type { ThemeMode } from '@/types/database'

export function Header() {
  const { user } = useAuth()
  const workspace = useActiveWorkspace()
  const settings = useActiveWorkspaceSettings()
  const patchWorkspaceSettings = useWorkspaceStore((s) => s.patchWorkspaceSettings)

  const initials = (user?.email ?? '?')
    .slice(0, 2)
    .toUpperCase()

  const canToggleTheme = !!workspace && !!settings
  const isDark = settings?.theme_mode === 'dark'

  async function handleToggleTheme() {
    if (!workspace || !settings) return

    const prev = settings.theme_mode
    const next: ThemeMode = prev === 'dark' ? 'light' : 'dark'

    patchWorkspaceSettings(workspace.id, { theme_mode: next })

    const { data, error } = await supabase
      .from('workspace_settings')
      .update({ theme_mode: next })
      .eq('workspace_id', workspace.id)
      .select()
      .single()

    if (error || !data) {
      patchWorkspaceSettings(workspace.id, { theme_mode: prev })
    } else {
      patchWorkspaceSettings(workspace.id, data)
    }
  }

  return (
    <header className="mx-3 mt-3 flex h-16 shrink-0 items-center justify-between rounded-2xl border border-border/70 bg-card/70 px-4 backdrop-blur">
      <div className="flex min-w-0 flex-1 items-center gap-2 text-sm sm:gap-3">
        <WorkspaceSwitcher />
        {workspace && (
          <span className="hidden rounded-full border border-border/70 bg-muted/40 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground sm:inline">
            {workspace.role === 'owner'
              ? 'Dono'
              : workspace.role === 'admin'
                ? 'Admin'
                : 'Membro'}
          </span>
        )}
      </div>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="sm" className="gap-2 rounded-full px-2">
            <Avatar className="h-7 w-7">
              <AvatarImage src={user?.user_metadata?.avatar_url} alt="" />
              <AvatarFallback>{initials}</AvatarFallback>
            </Avatar>
            <span className="hidden max-w-48 truncate text-sm sm:inline">{user?.email}</span>
            <ChevronDown className="h-3.5 w-3.5 text-white" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-[12rem]">
          <DropdownMenuLabel className="font-normal">
            <div className="flex items-start gap-2">
              {workspace && (
                <WorkspaceBrandMark
                  src={dashboardLogoSrc(settings?.logo_url)}
                  size="sm"
                  className="mt-0.5"
                />
              )}
              <div className="flex min-w-0 flex-col">
                <span className="text-sm font-medium">{user?.email}</span>
                {workspace && (
                  <span className="text-xs text-muted-foreground">
                    {settings?.brand_name?.trim() || workspace.name}
                  </span>
                )}
              </div>
            </div>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            disabled={!canToggleTheme}
            onSelect={() => void handleToggleTheme()}
            className="cursor-pointer"
          >
            {isDark ? <Sun /> : <Moon />}
            {isDark ? 'Tema claro' : 'Tema escuro'}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link to="/configuracoes" className="cursor-pointer">
              <User />
              Perfil & Configurações
            </Link>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onSelect={() => supabase.auth.signOut()}
            className="cursor-pointer text-destructive focus:text-destructive"
          >
            <LogOut />
            Sair
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  )
}
