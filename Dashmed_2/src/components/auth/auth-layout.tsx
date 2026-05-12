import { Moon, Sun } from 'lucide-react'
import type { ReactNode } from 'react'

import { DashmedTrademarkBanner } from '@/components/brand/dashmed-trademark'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { useAppThemeStore } from '@/stores/app-theme-store'

interface AuthLayoutProps {
  title: string
  description?: string
  children: ReactNode
  footer?: ReactNode
}

export function AuthLayout({ title, description, children, footer }: AuthLayoutProps) {
  const mode = useAppThemeStore((s) => s.mode)
  const toggleLightDark = useAppThemeStore((s) => s.toggleLightDark)

  return (
    <main className="flex min-h-svh items-center justify-center bg-background p-4">
      <div className="w-full max-w-md space-y-6">
        <div className="flex items-center justify-between gap-3 text-foreground">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <DashmedTrademarkBanner className="w-full" />
          </div>

          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={toggleLightDark}
            aria-label={mode === 'dark' ? 'Ativar tema claro' : 'Ativar tema escuro'}
            title={mode === 'dark' ? 'Tema: escuro (clique para claro)' : 'Tema: claro (clique para escuro)'}
            className="h-9 w-9"
          >
            {mode === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </Button>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-xl">{title}</CardTitle>
            {description && <CardDescription>{description}</CardDescription>}
          </CardHeader>
          <CardContent className="space-y-4">{children}</CardContent>
        </Card>

        {footer && (
          <p className="text-center text-sm text-muted-foreground">{footer}</p>
        )}
      </div>
    </main>
  )
}
