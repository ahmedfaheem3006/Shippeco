import { createContext, useCallback, useContext } from 'react'

/**
 * The public homepage is also rendered at build time WITHOUT a router and
 * without bundling react-router (scripts/prerender.mjs → renderToStaticMarkup).
 * Components it shows therefore never import react-router: inside the SPA,
 * App.tsx provides client-side navigation through this context
 * (NavigationBridge.tsx); in the prerendered HTML links are plain <a href>.
 */
export type NavigateFn = (to: string, opts?: { replace?: boolean }) => void
export const NavigationBridgeContext = createContext<NavigateFn | null>(null)

/** navigate(path) that also works outside a router (falls back to a page load). */
export function useSafeNavigate(): NavigateFn {
  const navigate = useContext(NavigationBridgeContext)
  return useCallback<NavigateFn>((to, opts) => {
    if (navigate) navigate(to, opts)
    else if (typeof window !== 'undefined') window.location.assign(to)
  }, [navigate])
}
