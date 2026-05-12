import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type AppThemeMode = 'light' | 'dark' | 'system'

interface AppThemeState {
  mode: AppThemeMode
  setMode: (mode: AppThemeMode) => void
  toggleLightDark: () => void
}

export const useAppThemeStore = create<AppThemeState>()(
  persist(
    (set, get) => ({
      mode: 'system',
      setMode: (mode) => set({ mode }),
      toggleLightDark: () =>
        set({
          mode: get().mode === 'dark' ? 'light' : 'dark',
        }),
    }),
    { name: 'dashmed:theme' }
  )
)

