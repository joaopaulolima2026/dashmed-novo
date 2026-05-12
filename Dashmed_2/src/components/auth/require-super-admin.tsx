import { Link } from 'react-router-dom'
import { ShieldAlert } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { useIsSuperAdmin } from '@/hooks/use-super-admin'
import { useAuthStore } from '@/stores/auth-store'

export function RequireSuperAdmin({ children }: { children: React.ReactNode }) {
  const ok = useIsSuperAdmin()
  if (ok) return <>{children}</>
  return <SuperAdminAccessDenied />
}

function SuperAdminAccessDenied() {
  const user = useAuthStore((s) => s.user)
  const email = user?.email?.trim() ?? '(sem email na sessão)'

  return (
    <div className="mx-auto max-w-lg space-y-4 p-6 text-foreground md:p-10">
      <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400">
        <ShieldAlert className="h-8 w-8 shrink-0" aria-hidden />
        <h1 className="text-xl font-semibold tracking-tight">Super-admin — acesso negado</h1>
      </div>
      <p className="text-sm text-muted-foreground">
        A rota <span className="font-mono text-xs">/super-admin</span> existe, mas só aparece no menu
        para emails listados em <span className="font-mono text-xs">VITE_SUPER_ADMIN_EMAILS</span>.
        Sessão atual: <span className="font-mono text-xs">{email}</span>
      </p>
      <ul className="list-disc space-y-2 pl-5 text-sm text-muted-foreground">
        <li>
          No <strong>.env</strong> do front (e no Lovable, nas env vars):{' '}
          <code className="rounded bg-muted px-1 py-0.5 font-mono text-xs">
            VITE_SUPER_ADMIN_EMAILS=seu@email.com
          </code>{' '}
          (vários: separados por vírgula).
        </li>
        <li>
          No Supabase, secret da Edge Function <span className="font-mono text-xs">super-admin</span>:{' '}
          <code className="rounded bg-muted px-1 py-0.5 font-mono text-xs">
            SUPER_ADMIN_EMAILS
          </code>{' '}
          com o <strong>mesmo</strong> conjunto de emails.
        </li>
        <li>
          A senha da conta é só no <strong>Supabase Auth</strong> — não se configura no código do app.
        </li>
      </ul>
      <Button asChild variant="default" className="w-full sm:w-auto">
        <Link to="/" replace>
          Voltar ao início
        </Link>
      </Button>
    </div>
  )
}
