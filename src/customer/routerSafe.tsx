import { useContext, type AnchorHTMLAttributes, type MouseEvent, type ReactNode } from 'react'
import { NavigationBridgeContext } from './routerSafeContext'

/** <a href> that navigates client-side when the SPA router is available. */
export function SmartLink({ to, children, onClick, ...rest }: { to: string; children: ReactNode } & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'>) {
  const navigate = useContext(NavigationBridgeContext)
  const handle = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e)
    if (e.defaultPrevented || !navigate) return
    // Keep the browser's behaviour for new-tab / modified clicks.
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || rest.target === '_blank') return
    e.preventDefault()
    navigate(to)
  }
  return <a href={to} onClick={handle} {...rest}>{children}</a>
}
