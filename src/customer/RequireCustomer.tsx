import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useCustomerAuthStore } from './customerAuthStore'

/** Customer-only routes: no customer session → /login?next=<this page>. */
export function RequireCustomer({ children }: { children: ReactNode }) {
  const token = useCustomerAuthStore((s) => s.token)
  const signedOut = useCustomerAuthStore((s) => s.signedOut)
  const location = useLocation()
  if (!token) {
    // Intentional sign-out: go where the user asked (homepage), not to login.
    if (signedOut) {
      return <Navigate to={signedOut.to} replace />
    }
    const next = `${location.pathname}${location.search}`
    return <Navigate to={`/login?next=${encodeURIComponent(next)}`} replace />
  }
  return <>{children}</>
}
