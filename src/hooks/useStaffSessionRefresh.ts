import { useEffect } from 'react'
import { api } from '../utils/apiClient'
import { useAuthStore } from './useAuthStore'

/**
 * Re-reads the signed-in staff member's role and effective permissions from
 * GET /auth/me when the ERP opens and whenever the tab regains focus, so a
 * role / permission change made by an administrator shows in the sidebar and
 * route guards without signing out. (The Backend already enforces the new
 * permissions on every request; this only keeps the UI in step.)
 * A disabled / revoked account answers 401 → apiClient signs out.
 */
export function useStaffSessionRefresh() {
  const token = useAuthStore((s) => s.token)
  const patchUser = useAuthStore((s) => s.patchUser)

  useEffect(() => {
    if (!token) return
    let last = 0
    const refresh = async () => {
      const now = Date.now()
      if (now - last < 15_000) return
      last = now
      try {
        const me = await api.get<{ role?: string; full_name?: string; status?: string; permissions?: string[] }>('/auth/me')
        if (me && Array.isArray(me.permissions)) {
          patchUser({
            permissions: me.permissions,
            ...(me.role ? { role: me.role as never } : {}),
            ...(me.full_name ? { name: me.full_name } : {}),
          })
        }
      } catch { /* network hiccup: keep the cached session */ }
    }
    void refresh()
    const onFocus = () => { if (document.visibilityState === 'visible') void refresh() }
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onFocus)
    return () => {
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onFocus)
    }
  }, [token, patchUser])
}
