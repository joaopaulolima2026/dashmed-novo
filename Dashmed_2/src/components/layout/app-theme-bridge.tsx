import { useLayoutEffect, useState } from 'react'

import { useActiveWorkspaceSettings } from '@/hooks/use-workspaces'
import { useAppThemeStore } from '@/stores/app-theme-store'

function prefersDarkFromMediaQuery(): boolean {
  return window.matchMedia('(prefers-color-scheme: dark)').matches
}

export function AppThemeBridge() {
  const workspaceSettings = useActiveWorkspaceSettings()
  const mode = useAppThemeStore((s) => s.mode)

  const [prefersDark, setPrefersDark] = useState(prefersDarkFromMediaQuery)

  useLayoutEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => setPrefersDark(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  useLayoutEffect(() => {
    // Quando existe tema do workspace, ele manda (WorkspaceThemeBridge).
    if (workspaceSettings) return

    const root = document.documentElement
    const dark = mode === 'dark' || (mode === 'system' && prefersDark)
    root.classList.toggle('dark', dark)

    return () => {
      // Em rotas públicas, ao desmontar, volta pro default (claro).
      root.classList.remove('dark')
    }
  }, [workspaceSettings, mode, prefersDark])

  return null
}

