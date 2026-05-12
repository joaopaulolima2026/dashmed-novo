import type { Session, User } from '@supabase/supabase-js'
import { create } from 'zustand'

type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated'

interface AuthState {
  status: AuthStatus
  session: Session | null
  user: User | null
  setSession: (session: Session | null) => void
  reset: () => void
}

export const useAuthStore = create<AuthState>((set) => ({
  status: 'loading',
  session: null,
  user: null,
  setSession: (session) =>
    set({
      session,
      user: session?.user ?? null,
      status: session ? 'authenticated' : 'unauthenticated',
    }),
  reset: () => set({ session: null, user: null, status: 'unauthenticated' }),
}))
