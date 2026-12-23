import { useCallback, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { NavigationBridgeContext, type NavigateFn } from './routerSafeContext'

/** Gives router-free components (landing page, customer menu) client-side navigation inside the SPA. */
export function NavigationBridge({ children }: { children: ReactNode }) {
  const nav = useNavigate()
  const navigate = useCallback<NavigateFn>((to, opts) => nav(to, { replace: opts?.replace }), [nav])
  return <NavigationBridgeContext.Provider value={navigate}>{children}</NavigationBridgeContext.Provider>
}
