import { create } from 'zustand'

/**
 * Public customer session — completely separate from the staff session
 * (useAuthStore / sessionStorage). Kept in localStorage so a customer stays
 * signed in across tabs and visits until the token expires (7 days) or they
 * log out; the server re-checks the account on every request.
 */
export type CustomerProfile = {
  id: number
  full_name: string
  email: string
  phone: string | null
  email_verified: boolean
  preferred_language: 'ar' | 'en'
  linked: boolean
  created_at: string
}

const SESSION_STORAGE_KEY = 'shippec_customer_token'
const PROFILE_KEY = 'shippec_customer_profile'

function load(): { token: string | null; customer: CustomerProfile | null } {
  if (typeof localStorage === 'undefined') return { token: null, customer: null }
  try {
    const token = localStorage.getItem(SESSION_STORAGE_KEY)
    const raw = localStorage.getItem(PROFILE_KEY)
    return token && raw ? { token, customer: JSON.parse(raw) as CustomerProfile } : { token: null, customer: null }
  } catch {
    return { token: null, customer: null }
  }
}

type State = {
  token: string | null
  customer: CustomerProfile | null
  setSession: (token: string, customer: CustomerProfile) => void
  setCustomer: (customer: CustomerProfile) => void
  /**
   * Where an intentional sign-out is heading (e.g. '/'), so RequireCustomer
   * follows it instead of bouncing to /login?next=… while the router's
   * (transition-wrapped) navigation is still pending. Short-lived on purpose.
   */
  signedOut: { to: string } | null
  /** Clears the session in this browser; `to` marks an intentional sign-out. */
  clear: (to?: string) => void
}

/** How long a sign-out destination is honoured (covers the render right after it). */
export const SIGNED_OUT_TTL_MS = 5000
let signedOutTimer: ReturnType<typeof setTimeout> | undefined

export const useCustomerAuthStore = create<State>((set) => ({
  ...load(),
  signedOut: null,
  setSession: (token, customer) => {
    try {
      localStorage.setItem(SESSION_STORAGE_KEY, token)
      localStorage.setItem(PROFILE_KEY, JSON.stringify(customer))
    } catch { /* storage unavailable: session lives in memory only */ }
    set({ token, customer, signedOut: null })
  },
  setCustomer: (customer) => {
    try { localStorage.setItem(PROFILE_KEY, JSON.stringify(customer)) } catch { /* ignore */ }
    set({ customer })
  },
  clear: (to) => {
    try {
      localStorage.removeItem(SESSION_STORAGE_KEY)
      localStorage.removeItem(PROFILE_KEY)
    } catch { /* ignore */ }
    if (signedOutTimer) clearTimeout(signedOutTimer)
    set({ token: null, customer: null, signedOut: to ? { to } : null })
    // Forget the destination shortly after, so a later visit to /account
    // without a session goes to /login?next=… as usual.
    if (to) signedOutTimer = setTimeout(() => useCustomerAuthStore.setState({ signedOut: null }), SIGNED_OUT_TTL_MS)
  },
}))

// Another tab logged in / out → follow it without a refresh.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === SESSION_STORAGE_KEY || e.key === PROFILE_KEY) useCustomerAuthStore.setState(load())
  })
}
