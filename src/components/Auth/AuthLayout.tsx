/**
 * Shared look of every authentication page — the staff login (/emploginid) is
 * the approved design; the customer login, registration and account-recovery
 * pages render the same components.
 *
 * PRESENTATION ONLY: nothing here calls an API, reads a session store or knows
 * whether the visitor is staff or a customer. Each page keeps its own form
 * state, endpoint and redirects; these components only draw them.
 *
 * Direction: the components read the page direction from <AuthLayout dir> and
 * use physical classes for it (in RTL exactly the staff page's original
 * classes). Logical classes cannot be used for the field icons because the
 * e-mail / password inputs carry their own dir="ltr".
 */
import { createContext, useContext, useId, useState, type CSSProperties, type InputHTMLAttributes, type ReactNode } from 'react'
import { CheckCircle2, Eye, EyeOff, Globe, Package, RefreshCw, Truck, type LucideIcon } from 'lucide-react'
import shippecLogo from '../../assets/shippec.jpeg'
import { authInputClass, type AuthDir } from './authStyles'

export type { AuthDir } from './authStyles'

type IconType = LucideIcon

const DirContext = createContext<AuthDir>('rtl')
const useAuthDir = () => useContext(DirContext)
const isRtl = (d: AuthDir) => d === 'rtl'

export interface AuthBrandContent {
  /** Small line under «ShipPec» next to the logo (desktop panel). */
  platform: string
  /** Big two-line message: the second line carries the gradient accent. */
  headline: [string, string]
  description: string
  features: { icon: IconType; title: string; desc: string }[]
  /** Line under «ShipPec» in the phone header. */
  mobileSubtitle: string
  footer: string
}

const GRID_LG = `url("data:image/svg+xml,%3Csvg width='60' height='60' viewBox='0 0 60 60' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='none' fill-rule='evenodd'%3E%3Cg fill='%23ffffff' fill-opacity='1'%3E%3Cpath d='M36 34v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zm0-30V0h-2v4h-4v2h4v4h2V6h4V4h-4zM6 34v-4H4v4H0v2h4v4h2v-4h4v-2H6zM6 4V0H4v4H0v2h4v4h2V6h4V4H6z'/%3E%3C/g%3E%3C/g%3E%3C/svg%3E")`
const GRID_SM = `url("data:image/svg+xml,%3Csvg width='40' height='40' viewBox='0 0 40 40' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='none' fill-rule='evenodd'%3E%3Cg fill='%23ffffff' fill-opacity='1'%3E%3Cpath d='M20 18v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4z'/%3E%3C/g%3E%3C/g%3E%3C/svg%3E")`

/** Desktop branding panel (hidden on phones). */
function AuthBrandPanel({ brand }: { brand: AuthBrandContent }) {
  return (
    <div className="hidden lg:flex lg:w-[55%] relative overflow-hidden bg-gradient-to-br from-indigo-950 via-indigo-900 to-slate-900" data-testid="auth-brand-panel">
      {/* Animated Background Elements */}
      <div className="absolute inset-0" aria-hidden>
        <div className="absolute inset-0 opacity-[0.03]" style={{ backgroundImage: GRID_LG }} />
        <div className="absolute top-1/4 -right-20 w-96 h-96 bg-indigo-500/10 rounded-full blur-3xl animate-pulse" />
        <div className="absolute bottom-1/4 -left-20 w-80 h-80 bg-sky-500/10 rounded-full blur-3xl animate-pulse" style={{ animationDelay: '2s' }} />
        <div className="absolute top-1/2 left-1/3 w-64 h-64 bg-purple-500/5 rounded-full blur-3xl animate-pulse" style={{ animationDelay: '4s' }} />
        <div className="absolute top-[15%] right-[10%] text-white/5 animate-bounce" style={{ animationDuration: '6s' }}>
          <Package size={80} />
        </div>
        <div className="absolute bottom-[20%] left-[15%] text-white/5 animate-bounce" style={{ animationDuration: '8s', animationDelay: '1s' }}>
          <Truck size={60} />
        </div>
        <div className="absolute top-[60%] right-[25%] text-white/5 animate-bounce" style={{ animationDuration: '7s', animationDelay: '3s' }}>
          <Globe size={50} />
        </div>
      </div>

      {/* Content */}
      <div className="relative z-10 flex flex-col justify-between w-full p-12 xl:p-16">
        <div>
          <div className="flex items-center gap-4 mb-2">
            <img
              src={shippecLogo}
              alt="Shippec"
              className="h-14 w-auto max-w-[180px] object-contain rounded-2xl p-1 bg-white/90 shadow-2xl ring-2 ring-white/10"
            />
            <div>
              <h2 className="text-2xl font-bold text-white tracking-tight">ShipPec</h2>
              <p className="text-indigo-300/70 text-sm font-medium">{brand.platform}</p>
            </div>
          </div>
        </div>

        <div className="space-y-8">
          <div>
            <p className="text-4xl xl:text-5xl font-black text-white leading-tight mb-4" data-testid="auth-brand-headline">
              {brand.headline[0]}
              <br />
              <span className="bg-gradient-to-l from-indigo-400 via-sky-400 to-cyan-400 bg-clip-text text-transparent">
                {brand.headline[1]}
              </span>
            </p>
            <p className="text-indigo-200/60 text-lg leading-relaxed max-w-md">{brand.description}</p>
          </div>

          <div className="space-y-3">
            {brand.features.map((feature, i) => (
              <div
                key={i}
                className="flex items-center gap-4 p-4 rounded-2xl bg-white/[0.04] border border-white/[0.06] backdrop-blur-sm hover:bg-white/[0.07] transition-all duration-300 group"
              >
                <div className="p-3 rounded-xl bg-gradient-to-br from-indigo-500/20 to-sky-500/20 text-indigo-300 group-hover:scale-110 transition-transform duration-300">
                  <feature.icon size={22} />
                </div>
                <div>
                  <h3 className="text-white font-bold text-sm">{feature.title}</h3>
                  <p className="text-indigo-300/50 text-xs leading-relaxed">{feature.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-3 text-indigo-400/40 text-xs">
          <span>{brand.footer}</span>
        </div>
      </div>
    </div>
  )
}

/** Phone header with the logo (hidden on desktop). */
function AuthMobileBrand({ brand }: { brand: AuthBrandContent }) {
  return (
    <div className="relative flex-shrink-0 lg:hidden">
      <div className="bg-gradient-to-br from-indigo-950 via-indigo-900 to-slate-900 px-6 pt-14 pb-12 text-center relative overflow-hidden" style={{ borderRadius: '0 0 2rem 2rem' }}>
        <div className="absolute top-0 -right-10 w-40 h-40 bg-indigo-500/20 rounded-full blur-3xl animate-pulse" aria-hidden />
        <div className="absolute bottom-0 -left-10 w-32 h-32 bg-sky-500/15 rounded-full blur-3xl animate-pulse" style={{ animationDelay: '1.5s' }} aria-hidden />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-24 h-24 bg-purple-500/10 rounded-full blur-2xl animate-pulse" style={{ animationDelay: '3s' }} aria-hidden />
        <div className="absolute inset-0 opacity-[0.04]" style={{ backgroundImage: GRID_SM }} aria-hidden />
        <div className="absolute top-4 right-6 text-white/[0.06] animate-bounce" style={{ animationDuration: '5s' }} aria-hidden>
          <Package size={28} />
        </div>
        <div className="absolute bottom-6 left-8 text-white/[0.06] animate-bounce" style={{ animationDuration: '7s', animationDelay: '1s' }} aria-hidden>
          <Truck size={24} />
        </div>
        <div className="relative z-10">
          <div className="relative inline-block mb-3">
            <div className="absolute -inset-2 bg-gradient-to-br from-indigo-500/30 to-sky-500/30 rounded-3xl blur-xl animate-pulse" />
            <img
              src={shippecLogo}
              alt="Shippec"
              className="relative h-16 w-auto max-w-[180px] object-contain rounded-2xl p-1 bg-white/90 shadow-2xl ring-2 ring-white/20"
            />
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight">ShipPec</h2>
          <p className="text-indigo-300/70 text-xs sm:text-sm mt-1 font-medium">{brand.mobileSubtitle}</p>
        </div>
      </div>
    </div>
  )
}

interface AuthLayoutProps {
  dir: AuthDir
  brand: AuthBrandContent
  /** Optional controls over the form column (e.g. back to home + language switch). */
  topBar?: ReactNode
  testId?: string
  children: ReactNode
}

/** Split screen: branding panel + form column (phone: header + form). */
export function AuthLayout({ dir, brand, topBar, testId, children }: AuthLayoutProps) {
  return (
    <DirContext.Provider value={dir}>
      <div className="min-h-screen flex flex-col lg:flex-row font-cairo" dir={dir} data-auth-layout="" data-testid={testId}>
        <AuthBrandPanel brand={brand} />

        <div className="flex-1 flex flex-col lg:flex-row lg:items-center lg:justify-center bg-gray-50 dark:bg-slate-950 relative overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-br from-gray-50 via-indigo-50/30 to-gray-50 dark:from-slate-950 dark:via-indigo-950/20 dark:to-slate-950" />

          {topBar && (
            <div className="absolute top-0 inset-x-0 z-20 flex items-center justify-between gap-3 px-4 sm:px-6 pt-4" data-testid="auth-top-bar">
              {topBar}
            </div>
          )}

          <AuthMobileBrand brand={brand} />

          <div className={`relative z-10 w-full max-w-[420px] mx-auto px-5 sm:px-6 lg:px-8 py-6 sm:py-8 flex-1 flex flex-col justify-center lg:flex-none ${topBar ? 'lg:py-20' : 'lg:py-0'}`}>
            {children}
          </div>
        </div>
      </div>
    </DirContext.Provider>
  )
}

/** Icon, title and subtitle above the form. */
export function AuthFormHeader({ icon: Icon, title, subtitle }: { icon: IconType; title: string; subtitle?: ReactNode }) {
  const dir = useAuthDir()
  return (
    <div className={`text-center ${isRtl(dir) ? 'lg:text-right' : 'lg:text-left'} mb-8`}>
      <div className="hidden lg:flex items-center gap-3 mb-6">
        <div className="p-3 bg-indigo-100 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 rounded-2xl">
          <Icon size={24} />
        </div>
        <div className="h-8 w-[1px] bg-gray-200 dark:bg-slate-700" />
      </div>
      <h1 className="text-2xl lg:text-3xl font-black text-gray-900 dark:text-white mb-2">{title}</h1>
      {subtitle && <p className="text-gray-500 dark:text-gray-400 text-sm font-medium">{subtitle}</p>}
    </div>
  )
}

interface AuthFieldProps {
  label: ReactNode
  /** id of the input (label htmlFor); a generated one is used when omitted. */
  id: string
  icon: IconType
  error?: string
  hint?: string
  className?: string
  style?: CSSProperties
  children: (field: { id: string; describedBy?: string; invalid: boolean; inputClass: (opts?: { withToggle?: boolean; ltrText?: boolean }) => string }) => ReactNode
  /** Extra element inside the input box (the password eye button). */
  trailing?: ReactNode
}

/** Label + icon + input (+ error / hint). The input itself is rendered by the page (render prop). */
export function AuthField({ label, id, icon: Icon, error, hint, className = '', style, children, trailing }: AuthFieldProps) {
  const dir = useAuthDir()
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined
  return (
    <div className={`space-y-1.5 ${className}`} style={style}>
      <label htmlFor={id} className={`text-xs font-bold text-gray-600 dark:text-gray-400 ${isRtl(dir) ? 'mr-1' : 'ml-1'}`}>{label}</label>
      <div className="relative group">
        <div className={`absolute inset-y-0 ${isRtl(dir) ? 'right-0 pr-4' : 'left-0 pl-4'} flex items-center pointer-events-none text-gray-400 group-focus-within:text-indigo-500 transition-colors`}>
          <Icon size={18} />
        </div>
        {children({ id, describedBy, invalid: !!error, inputClass: (opts) => authInputClass(dir, opts) })}
        {trailing}
      </div>
      {error ? (
        <p id={`${id}-error`} role="alert" className={`text-xs font-semibold text-red-600 dark:text-red-400 animate-in fade-in slide-in-from-top-1 ${isRtl(dir) ? 'mr-1' : 'ml-1'}`}>{error}</p>
      ) : hint ? (
        <p id={`${id}-hint`} className={`text-xs text-gray-400 dark:text-gray-500 ${isRtl(dir) ? 'mr-1' : 'ml-1'}`}>{hint}</p>
      ) : null}
    </div>
  )
}

interface AuthPasswordFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'className' | 'onChange' | 'value' | 'children'> {
  label: ReactNode
  id?: string
  icon: IconType
  value: string
  onValueChange: (v: string) => void
  error?: string
  hint?: string
  showLabel: string
  hideLabel: string
  fieldClassName?: string
  fieldStyle?: CSSProperties
}

/** Password input with the eye button (show / hide). */
export function AuthPasswordField({ label, id, icon, value, onValueChange, error, hint, showLabel, hideLabel, fieldClassName, fieldStyle, ...input }: AuthPasswordFieldProps) {
  const dir = useAuthDir()
  const generated = useId()
  const inputId = id || `auth-pw-${generated.replace(/:/g, '')}`
  const [show, setShow] = useState(false)
  return (
    <AuthField
      label={label}
      id={inputId}
      icon={icon}
      error={error}
      hint={hint}
      className={fieldClassName}
      style={fieldStyle}
      trailing={(
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          aria-label={show ? hideLabel : showLabel}
          aria-pressed={show}
          aria-controls={inputId}
          className={`absolute inset-y-0 ${isRtl(dir) ? 'left-0 pl-4' : 'right-0 pr-4'} flex items-center text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors rounded-xl focus-visible:outline-none focus-visible:text-indigo-500`}
        >
          {show ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      )}
    >
      {(f) => (
        <input
          {...input}
          id={f.id}
          type={show ? 'text' : 'password'}
          value={value}
          onChange={(e) => onValueChange(e.target.value)}
          dir="ltr"
          aria-invalid={f.invalid || undefined}
          aria-describedby={f.describedBy}
          className={f.inputClass({ withToggle: true, ltrText: true })}
        />
      )}
    </AuthField>
  )
}

interface AuthSubmitButtonProps {
  busy: boolean
  busyLabel: string
  icon: IconType
  iconClassName?: string
  disabled?: boolean
  type?: 'button' | 'submit'
  onClick?: () => void
  testId?: string
  children: ReactNode
}

/** Gradient primary button with the shine sweep and the loading spinner. */
export function AuthSubmitButton({ busy, busyLabel, icon: Icon, iconClassName, disabled, type = 'submit', onClick, testId, children }: AuthSubmitButtonProps) {
  return (
    <div className="pt-2">
      <button
        className="w-full relative overflow-hidden bg-gradient-to-l from-indigo-600 to-indigo-700 hover:from-indigo-500 hover:to-indigo-600 text-white font-bold py-4 px-6 rounded-xl flex items-center justify-center gap-2.5 focus:ring-4 focus:ring-indigo-500/30 transition-all disabled:opacity-60 disabled:cursor-not-allowed shadow-xl shadow-indigo-600/25 hover:shadow-indigo-500/40 active:scale-[0.98] text-[15px] group"
        type={type}
        data-testid={testId}
        disabled={disabled || busy}
        aria-busy={busy || undefined}
        onClick={onClick}
      >
        <div className="absolute inset-0 bg-gradient-to-l from-transparent via-white/10 to-transparent translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-700 motion-reduce:hidden" />
        {busy ? <RefreshCw className="animate-spin" size={20} /> : <Icon size={18} className={iconClassName} />}
        <span className="relative">{busy ? busyLabel : children}</span>
      </button>
    </div>
  )
}

/** Result message below the form (error: red with a pulsing dot; success: green with a check). */
export function AuthFeedback({ tone, children, testId }: { tone: 'error' | 'success'; children: ReactNode; testId?: string }) {
  const ok = tone === 'success'
  return (
    <div
      role={ok ? 'status' : 'alert'}
      data-testid={testId}
      className={`mt-6 p-4 rounded-xl text-sm font-bold border flex items-center gap-3 animate-in slide-in-from-bottom-2 duration-300 ${
        ok
          ? 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800/30'
          : 'bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-400 border-red-200 dark:border-red-800/30'
      }`}
    >
      {ok ? <CheckCircle2 size={18} className="flex-shrink-0" /> : <div className="w-2 h-2 rounded-full bg-red-500 animate-pulse flex-shrink-0" />}
      <span>{children}</span>
    </div>
  )
}

/** Amber notice (pending approval, unconfirmed e-mail …). */
export function AuthNotice({ icon: Icon, title, children, testId }: { icon: IconType; title: string; children: ReactNode; testId?: string }) {
  return (
    <div className="mt-4 p-4 rounded-xl bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/30 text-amber-700 dark:text-amber-400 text-xs font-bold leading-relaxed animate-in fade-in duration-500" data-testid={testId}>
      <div className="flex items-center gap-2 mb-2">
        <Icon size={16} />
        <span className="text-sm">{title}</span>
      </div>
      {children}
    </div>
  )
}

/** Centered secondary line under the button (switch between sign-in / sign-up, staff note). */
export function AuthAltLine({ children, testId }: { children: ReactNode; testId?: string }) {
  return (
    <p className="text-center text-xs text-gray-500 dark:text-gray-400 pt-2" data-testid={testId}>
      {children}
    </p>
  )
}

/** Fine print at the bottom of the form column. */
export function AuthFootnote({ children }: { children: ReactNode }) {
  return (
    <div className="text-center mt-6 mb-6 sm:mt-8 sm:mb-8 lg:mb-0 pb-[env(safe-area-inset-bottom)]">
      <p className="text-[11px] text-gray-400 dark:text-gray-600">{children}</p>
    </div>
  )
}

/** Big centred icon + text for the result states (check your e-mail, link sent, confirmed …). */
export function AuthResult({ icon: Icon, tone, children, testId }: { icon: IconType; tone: 'success' | 'warning' | 'error' | 'working'; children: ReactNode; testId?: string }) {
  const color = { success: 'text-emerald-500', warning: 'text-amber-500', error: 'text-red-500', working: 'text-indigo-500 animate-spin' }[tone]
  return (
    <div className="space-y-5 text-center animate-in fade-in slide-in-from-bottom-2" data-testid={testId} aria-live="polite">
      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-white dark:bg-slate-900 border-2 border-gray-100 dark:border-slate-800 shadow-sm">
        <Icon size={30} className={color} />
      </div>
      {children}
    </div>
  )
}
