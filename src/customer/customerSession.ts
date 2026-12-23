import { useCallback, useEffect } from 'react'
import { customerRequest } from './customerApi'
import { useCustomerAuthStore, type CustomerProfile } from './customerAuthStore'

export type SessionResponse = { token: string; customer: CustomerProfile; verification?: 'sent' | 'mail_not_configured' | 'failed' }

/**
 * Signs the customer out in this browser (the token simply stops being sent).
 * `to` is where the caller is navigating, so a protected page being left does
 * not redirect to /login first.
 */
export function customerLogout(to?: string) {
  useCustomerAuthStore.getState().clear(to)
}

/**
 * Re-reads /customer/me once per mount while signed in, so a profile changed
 * elsewhere (other device, admin linking the account) shows up, and a
 * disabled / revoked account is signed out (customerRequest clears on 401).
 */
export function useRefreshCustomerProfile() {
  const token = useCustomerAuthStore((s) => s.token)
  const setCustomer = useCustomerAuthStore((s) => s.setCustomer)
  const refresh = useCallback(async () => {
    if (!useCustomerAuthStore.getState().token) return
    try {
      const me = await customerRequest<CustomerProfile>('GET', '/customer/me')
      setCustomer(me)
    } catch { /* 401 already cleared the session; network errors keep the cached profile */ }
  }, [setCustomer])
  useEffect(() => { if (token) void refresh() }, [token, refresh])
  return refresh
}

export function initials(name: string | undefined | null): string {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return '؟'
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase()
}
