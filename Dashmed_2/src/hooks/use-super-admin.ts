import { useAuthStore } from '@/stores/auth-store'

const ADMIN_EMAILS = ((import.meta.env.VITE_SUPER_ADMIN_EMAILS as string | undefined) ?? '')
  .split(',')
  .map((s) => s.trim().toLowerCase())
  .filter(Boolean)

/** Match exato por email do usuário logado contra `VITE_SUPER_ADMIN_EMAILS` (CSV).
 *  Frontend só usa pra mostrar/esconder UI — o gate de verdade é o JWT-check
 *  na Edge Function `super-admin`. */
export function useIsSuperAdmin(): boolean {
  const user = useAuthStore((s) => s.user)
  const email = user?.email?.trim().toLowerCase()
  if (!email) return false
  return ADMIN_EMAILS.includes(email)
}
