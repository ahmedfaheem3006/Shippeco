import { useEffect, useId, useRef, useState } from 'react'
import { SmartLink as Link } from './routerSafe'
import { useSafeNavigate } from './routerSafeContext'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ChevronDown, FileText, LogOut, Package, Settings, User } from 'lucide-react'
import { useCustomerAuthStore } from './customerAuthStore'
import { useCustomerT } from './customerI18n'
import { customerLogout, initials, useRefreshCustomerProfile } from './customerSession'

/**
 * Customer controls for the public navbars.
 * Signed out → «تسجيل الدخول» + «إنشاء حساب»; signed in → avatar + name + dropdown.
 * Reacts to the store, so it updates immediately after login / register /
 * profile edits / logout (also from another tab) without a page refresh.
 */
export function CustomerMenu({ variant = 'dark', compact = false, onNavigate }: { variant?: 'dark' | 'light'; compact?: boolean; onNavigate?: () => void }) {
  const { lang, t } = useCustomerT()
  const customer = useCustomerAuthStore((s) => s.customer)
  const token = useCustomerAuthStore((s) => s.token)
  const navigate = useSafeNavigate()
  const reduce = useReducedMotion()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const menuId = useId()
  useRefreshCustomerProfile()

  useEffect(() => {
    if (!open) return
    const onDoc = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false) }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', onDoc)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('mousedown', onDoc); document.removeEventListener('keydown', onKey) }
  }, [open])

  const dark = variant === 'dark'

  if (!token || !customer) {
    return (
      <div className={`flex items-center gap-2 ${compact ? 'flex-col items-stretch w-full' : ''}`} data-testid="customer-guest-controls">
        <Link
          to="/login"
          onClick={onNavigate}
          className={`rounded-full px-4 py-2 text-sm font-bold text-center transition-colors ${dark ? 'text-white hover:bg-white/10' : 'text-slate-700 hover:bg-slate-100'}`}
          data-testid="nav-customer-login"
        >
          {t('login_title')}
        </Link>
        <Link
          to="/register"
          onClick={onNavigate}
          className="rounded-full bg-[#1463ff] px-4 py-2 text-sm font-bold text-white text-center shadow-md shadow-blue-600/30 transition hover:bg-[#0f55e0] hover:-translate-y-px active:translate-y-0"
          data-testid="nav-customer-register"
        >
          {t('register_title')}
        </Link>
      </div>
    )
  }

  const items = [
    { to: '/account', label: t('nav_account'), icon: User },
    { to: '/account/shipments', label: t('nav_shipments'), icon: Package },
    { to: '/account/invoices', label: t('nav_invoices'), icon: FileText },
    { to: '/account/settings', label: t('nav_settings'), icon: Settings },
  ]
  const logout = () => {
    setOpen(false)
    onNavigate?.()
    // Mark the destination so RequireCustomer (on /account/*) sends an
    // intentional logout to the homepage, not to /login?next=….
    customerLogout('/')
    navigate('/', { replace: true })
  }
  const firstName = customer.full_name.split(/\s+/)[0] || customer.full_name

  return (
    <div ref={ref} className={`relative ${compact ? 'w-full' : ''}`} data-testid="customer-account-menu">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        className={`flex items-center gap-2 rounded-full ps-1 pe-3 py-1 transition-colors ${dark ? 'text-white hover:bg-white/10' : 'text-slate-800 hover:bg-slate-100'} ${compact ? 'w-full' : ''}`}
        data-testid="customer-menu-button"
      >
        <span className="grid h-8 w-8 place-items-center rounded-full bg-gradient-to-br from-[#1463ff] to-[#38bdf8] text-xs font-extrabold text-white" aria-hidden>
          {initials(customer.full_name)}
        </span>
        <span className="max-w-[9rem] truncate text-sm font-bold" data-testid="customer-menu-name">{firstName}</span>
        <ChevronDown className={`h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            id={menuId}
            role="menu"
            initial={reduce ? false : { opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: 0.16 }}
            className={`absolute z-50 mt-2 w-60 overflow-hidden rounded-2xl border border-slate-100 bg-white py-1.5 text-slate-800 shadow-xl ${compact ? 'start-0' : lang === 'ar' ? 'left-0' : 'right-0'}`}
          >
            <div className="px-4 py-2.5 border-b border-slate-100">
              <p className="truncate text-sm font-bold">{customer.full_name}</p>
              <p className="truncate text-xs text-slate-500" dir="ltr">{customer.email}</p>
            </div>
            {items.map(({ to, label, icon: Icon }) => (
              <Link key={to} to={to} role="menuitem" onClick={() => { setOpen(false); onNavigate?.() }} className="flex items-center gap-3 px-4 py-2.5 text-sm font-semibold hover:bg-slate-50 focus:bg-slate-50 outline-none">
                <Icon className="h-4 w-4 text-slate-400" aria-hidden />
                {label}
              </Link>
            ))}
            <button type="button" role="menuitem" onClick={logout} className="flex w-full items-center gap-3 border-t border-slate-100 px-4 py-2.5 text-sm font-semibold text-red-600 hover:bg-red-50 focus:bg-red-50 outline-none" data-testid="customer-logout">
              <LogOut className="h-4 w-4" aria-hidden />
              {t('logout')}
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
