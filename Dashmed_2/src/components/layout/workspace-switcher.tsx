import { Check, ChevronsUpDown } from 'lucide-react'

import { WorkspaceBrandMark } from '@/components/brand/workspace-brand-mark'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  useActiveWorkspace,
  useActiveWorkspaceSettings,
} from '@/hooks/use-workspaces'
import { dashboardLogoSrc } from '@/lib/dashmed-brand'
import { cn } from '@/lib/utils'
import { useWorkspaceStore } from '@/stores/workspace-store'

export function WorkspaceSwitcher() {
  const workspaces = useWorkspaceStore((s) => s.workspaces)
  const activeId = useWorkspaceStore((s) => s.activeWorkspaceId)
  const settingsByWorkspaceId = useWorkspaceStore((s) => s.settingsByWorkspaceId)
  const setActiveWorkspace = useWorkspaceStore((s) => s.setActiveWorkspace)

  const active = useActiveWorkspace()
  const settings = useActiveWorkspaceSettings()

  const label = settings?.brand_name?.trim() || active?.name || 'Workspace'

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className={cn(
            'h-10 max-w-[14rem] justify-between gap-2 border-border px-2.5 font-semibold lg:max-w-[18rem]'
          )}
          disabled={!active}
        >
          <span className="flex min-w-0 items-center gap-2.5">
            <WorkspaceBrandMark
              src={dashboardLogoSrc(settings?.logo_url)}
              size="md"
            />
            <span className="truncate tracking-tight">{label}</span>
          </span>
          <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 opacity-70" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-[var(--radix-dropdown-menu-trigger-width)] min-w-56">
        <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
          Trocar workspace
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {workspaces.map((w) => {
          const ws = settingsByWorkspaceId[w.id]
          const rowLabel = ws?.brand_name?.trim() || w.name
          const rowLogoSrc = dashboardLogoSrc(ws?.logo_url)
          const selected = w.id === activeId
          return (
            <DropdownMenuItem
              key={w.id}
              className={cn(selected && 'bg-primary/10 text-primary')}
              onSelect={() => setActiveWorkspace(w.id)}
            >
              <Check
                className={cn(
                  'h-4 w-4 shrink-0 transition-opacity',
                  selected ? 'opacity-100' : 'opacity-0'
                )}
              />
              <WorkspaceBrandMark src={rowLogoSrc} size="sm" />
              <div className="flex min-w-0 flex-col">
                <span className="truncate font-medium">{rowLabel}</span>
                <span className="truncate text-xs text-muted-foreground">
                  {w.role === 'owner' ? 'Dono' : w.role === 'admin' ? 'Administrador' : 'Membro'}
                </span>
              </div>
            </DropdownMenuItem>
          )
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
