import {
  Bot,
  Calendar,
  ChevronsLeft,
  ChevronsRight,
  ContactRound,
  LayoutDashboard,
  MessageSquare,
  Settings,
  ShieldCheck,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import { NavLink } from 'react-router-dom'

import { WorkspaceBrandMark } from '@/components/brand/workspace-brand-mark'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { useIsSuperAdmin } from '@/hooks/use-super-admin'
import {
  useActiveWorkspace,
  useActiveWorkspaceSettings,
} from '@/hooks/use-workspaces'
import { dashboardLogoSrc } from '@/lib/dashmed-brand'
import { cn } from '@/lib/utils'
import { useUIStore } from '@/stores/ui-store'

interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  end?: boolean
}

const PRIMARY_ITEMS: NavItem[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/conversas', label: 'Conversas', icon: MessageSquare },
  { to: '/agenda', label: 'Agenda', icon: Calendar },
  { to: '/financeiro', label: 'Financeiro', icon: Wallet },
  { to: '/clientes', label: 'Clientes', icon: ContactRound },
  { to: '/equipe', label: 'Equipe', icon: Users },
]

const AI_ITEM: NavItem = { to: '/ia', label: 'IA', icon: Bot }

const SECONDARY_ITEMS: NavItem[] = [
  { to: '/configuracoes', label: 'Configurações', icon: Settings },
]

const SUPER_ADMIN_ITEM: NavItem = {
  to: '/super-admin',
  label: 'Super-admin',
  icon: ShieldCheck,
}

export function Sidebar() {
  const collapsed = useUIStore((s) => s.sidebarCollapsed)
  const toggle = useUIStore((s) => s.toggleSidebar)
  const workspace = useActiveWorkspace()
  const settings = useActiveWorkspaceSettings()
  const isSuperAdmin = useIsSuperAdmin()
  const brandTitle =
    settings?.brand_name?.trim() || workspace?.name || 'Dashmed'

  return (
    <aside
      className={cn(
        'm-3 flex h-[calc(100svh-1.5rem)] shrink-0 flex-col rounded-3xl border border-border/70 bg-card/80 backdrop-blur transition-[width] duration-200 ease-out',
        collapsed ? 'w-16' : 'w-60'
      )}
    >
      <div
        className={cn(
          'flex min-h-[4rem] items-center border-b border-border/70 px-3 py-2',
          collapsed ? 'justify-center' : 'justify-start gap-3'
        )}
      >
        <WorkspaceBrandMark
          src={dashboardLogoSrc(settings?.logo_url)}
          size={collapsed ? 'md' : 'lg'}
        />
        {!collapsed && (
          <span className="truncate font-semibold tracking-tight">
            {brandTitle}
          </span>
        )}
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto p-2.5">
        {PRIMARY_ITEMS.map((item) => (
          <NavItemLink key={item.to} item={item} collapsed={collapsed} />
        ))}
        <NavItemLink item={AI_ITEM} collapsed={collapsed} />

        <Separator className="my-2" />

        {SECONDARY_ITEMS.map((item) => (
          <NavItemLink key={item.to} item={item} collapsed={collapsed} />
        ))}
        {isSuperAdmin && (
          <NavItemLink item={SUPER_ADMIN_ITEM} collapsed={collapsed} />
        )}
      </nav>

      <div className="border-t border-border/70 p-2.5">
        <Button
          variant="ghost"
          size={collapsed ? 'icon' : 'sm'}
          onClick={toggle}
          className={cn('w-full rounded-xl', collapsed ? 'h-10 w-10' : 'justify-start')}
          aria-label={collapsed ? 'Expandir menu' : 'Colapsar menu'}
        >
          {collapsed ? (
            <ChevronsRight className="h-4 w-4" />
          ) : (
            <>
              <ChevronsLeft className="h-4 w-4" />
              <span>Colapsar</span>
            </>
          )}
        </Button>
      </div>
    </aside>
  )
}

function NavItemLink({ item, collapsed }: { item: NavItem; collapsed: boolean }) {
  const Icon = item.icon
  return (
    <NavLink
      to={item.to}
      end={item.end}
      title={collapsed ? item.label : undefined}
      className={({ isActive }) =>
        cn(
          'flex items-center gap-3 rounded-xl px-2.5 py-2.5 text-sm font-medium transition-all duration-200',
          isActive
            ? 'bg-primary/20 text-primary shadow-[inset_2px_0_0_0_#0c9762]'
            : 'text-muted-foreground hover:bg-accent/15 hover:text-foreground',
          collapsed && 'justify-center px-0'
        )
      }
    >
      <Icon className="h-4 w-4 shrink-0" />
      {!collapsed && <span className="truncate">{item.label}</span>}
    </NavLink>
  )
}
