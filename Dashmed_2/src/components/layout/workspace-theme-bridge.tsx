import { useLayoutEffect, useState } from 'react'

import { useActiveWorkspaceSettings } from '@/hooks/use-workspaces'
import {
  contrastForegroundOnPrimary,
  normalizeHexColor,
  primaryForAppearance,
} from '@/lib/workspace-brand-colors'
import type { ThemeMode } from '@/types/database'

function effectiveIsDark(themeMode: ThemeMode, prefersDark: boolean): boolean {
  if (themeMode === 'dark') return true
  if (themeMode === 'light') return false
  return prefersDark
}

export function WorkspaceThemeBridge() {
  const settings = useActiveWorkspaceSettings()
  const [prefersDark, setPrefersDark] = useState(
    () => window.matchMedia('(prefers-color-scheme: dark)').matches
  )

  useLayoutEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => setPrefersDark(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  useLayoutEffect(() => {
    const root = document.documentElement

    if (!settings) {
      return () => {
        root.style.removeProperty('--primary')
        root.style.removeProperty('--primary-foreground')
        root.style.removeProperty('--ring')
        root.classList.remove('dark')
      }
    }

    const normalized =
      normalizeHexColor(settings.primary_color) ?? normalizeHexColor('#0c9762')
    const baseHex = normalized ?? '#0c9762'
    const dark = effectiveIsDark(settings.theme_mode, prefersDark)

    root.classList.toggle('dark', dark)
    const primary = primaryForAppearance(baseHex, dark)
    root.style.setProperty('--primary', primary)
    root.style.setProperty(
      '--primary-foreground',
      contrastForegroundOnPrimary(primary)
    )
    root.style.setProperty('--ring', primary)

    return () => {
      root.style.removeProperty('--primary')
      root.style.removeProperty('--primary-foreground')
      root.style.removeProperty('--ring')
      root.classList.remove('dark')
    }
  }, [settings, settings?.primary_color, settings?.theme_mode, prefersDark])

  return null
}
