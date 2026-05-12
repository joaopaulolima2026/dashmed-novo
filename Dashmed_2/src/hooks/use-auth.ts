import { useEffect } from 'react'

import { supabase } from '@/lib/supabase'
import { useAuthStore } from '@/stores/auth-store'

/**
 * Sincroniza o store de auth com o Supabase. Deve ser chamado UMA vez no topo
 * da árvore (App.tsx). Resolve o status inicial e escuta mudanças de sessão.
 */
export function useAuthSync() {
  const setSession = useAuthStore((s) => s.setSession)

  useEffect(() => {
    let mounted = true

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (mounted) setSession(session)
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (mounted) setSession(session)
    })

    return () => {
      mounted = false
      subscription.unsubscribe()
    }
  }, [setSession])
}

export function useAuth() {
  return useAuthStore()
}
