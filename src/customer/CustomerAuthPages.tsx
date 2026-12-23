import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft, ArrowRight, CheckCircle2, Globe, KeyRound, Loader2, Lock, Mail, MailCheck,
  MessageCircle, Package, Phone, RefreshCw, Send, Shield, User, XCircle, type LucideIcon,
} from 'lucide-react'
import {
  AuthAltLine,
  AuthFeedback,
  AuthField,
  AuthFootnote,
  AuthFormHeader,
  AuthLayout,
  AuthNotice,
  AuthPasswordField,
  AuthResult,
  AuthSubmitButton,
  type AuthBrandContent,
} from '../components/Auth/AuthLayout'
import { authLinkCls, authTopBarItemCls } from '../components/Auth/authStyles'
import { usePublicLang, useDocumentLang } from '../i18n/publicLang'
import { safeCustomerRedirect } from '../utils/permissions'
import { customerRequest } from './customerApi'
import { useCustomerAuthStore } from './customerAuthStore'
import { errorText, useCustomerT } from './customerI18n'
import type { SessionResponse } from './customerSession'

function usePageMeta(title: string) {
  useEffect(() => {
    const prev = document.title
    document.title = `${title} | SHIPPEC`
    let robots = document.querySelector('meta[name="robots"]') as HTMLMetaElement | null
    const created = !robots
    const prevContent = robots?.content
    if (!robots) {
      robots = document.createElement('meta')
      robots.name = 'robots'
      document.head.appendChild(robots)
    }
    robots.content = 'noindex, follow'
    return () => {
      document.title = prev
      if (created) robots?.remove()
      else if (robots && prevContent != null) robots.content = prevContent
    }
  }, [title])
}

/** Branding of the customer pages: same panel as the staff entrance, customer wording. */
function useCustomerBrand(): AuthBrandContent {
  const { t } = useCustomerT()
  return {
    platform: t('auth_brand_platform'),
    headline: [t('auth_brand_line1'), t('auth_brand_line2')],
    description: t('auth_brand_desc'),
    features: [
      { icon: Package, title: t('auth_feat_track_title'), desc: t('auth_feat_track_desc') },
      { icon: Shield, title: t('auth_feat_pay_title'), desc: t('auth_feat_pay_desc') },
      { icon: MessageCircle, title: t('auth_feat_support_title'), desc: t('auth_feat_support_desc') },
    ],
    mobileSubtitle: t('brand_tagline'),
    footer: t('auth_footer'),
  }
}

/**
 * Frame of the public customer auth pages: the shared authentication design
 * (components/Auth/AuthLayout — the staff entrance's look) + back to home and
 * the Arabic / English switch. No staff link, no staff state.
 */
export function AuthShell({ title, subtitle, icon, children, testId }: { title: string; subtitle?: string; icon: LucideIcon; children: ReactNode; testId: string }) {
  const { lang, t } = useCustomerT()
  const toggle = usePublicLang((s) => s.toggle)
  const brand = useCustomerBrand()
  useDocumentLang(lang)
  usePageMeta(title)
  const Back = lang === 'ar' ? ArrowRight : ArrowLeft
  return (
    <AuthLayout
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
      brand={brand}
      testId={testId}
      topBar={(
        <>
          <Link to="/" className={authTopBarItemCls} data-testid="auth-back-home">
            <Back className="w-4 h-4" aria-hidden />
            {t('back_home')}
          </Link>
          <button type="button" onClick={toggle} className={`${authTopBarItemCls} border border-white/25 lg:border-gray-200 dark:lg:border-slate-700`} data-testid="auth-lang-toggle" lang={lang === 'ar' ? 'en' : 'ar'}>
            <Globe className="w-3.5 h-3.5" aria-hidden />
            {t('lang_switch')}
          </button>
        </>
      )}
    >
      <AuthFormHeader icon={icon} title={title} subtitle={subtitle} />
      {children}
    </AuthLayout>
  )
}

function FormError({ message }: { message: string | null }) {
  if (!message) return null
  return <AuthFeedback tone="error" testId="customer-auth-error">{message}</AuthFeedback>
}

/* ───────────────────── resend the confirmation link ───────────────────── */

const RESEND_COOLDOWN_S = 120 // matches the server's per-account throttle

/** "Send the link again": the answer never says whether the e-mail has an account. */
function ResendVerification({ email }: { email: string }) {
  const { t } = useCustomerT()
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [wait, setWait] = useState(0)

  useEffect(() => {
    if (wait <= 0) return
    const id = window.setTimeout(() => setWait((w) => w - 1), 1000)
    return () => window.clearTimeout(id)
  }, [wait])

  const resend = async () => {
    if (busy || wait > 0) return
    setBusy(true)
    setError(null)
    try {
      const r = await customerRequest<{ ok: boolean; mail_configured: boolean }>('POST', '/customer-auth/resend-verification', { email: email.trim() }, { auth: false })
      setNote(r.mail_configured === false ? t('mail_unavailable') : t('resend_generic_done'))
      setWait(RESEND_COOLDOWN_S)
    } catch (err) {
      setError(errorText(t, err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-2 text-center">
      <button
        type="button"
        onClick={resend}
        disabled={busy || wait > 0 || !email.trim()}
        data-testid="customer-resend-verification"
        className="inline-flex items-center justify-center gap-2 rounded-xl border-2 border-indigo-200 dark:border-indigo-800/50 bg-white dark:bg-slate-900 px-4 py-2.5 text-sm font-bold text-indigo-700 dark:text-indigo-300 transition-colors hover:bg-indigo-50 dark:hover:bg-indigo-950/40 focus:outline-none focus:ring-4 focus:ring-indigo-500/20 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {busy ? <RefreshCw className="h-4 w-4 animate-spin" aria-hidden /> : <MailCheck className="h-4 w-4" aria-hidden />}
        {t('resend_verification')}
      </button>
      <div aria-live="polite" className="space-y-1">
        {note && <p className="text-xs font-medium leading-relaxed text-gray-600 dark:text-gray-300" data-testid="customer-resend-note">{note}</p>}
        {wait > 0 && <p className="text-xs font-medium text-gray-400">{t('resend_wait', { seconds: wait })}</p>}
        {error && <p className="text-xs font-semibold text-red-700 dark:text-red-400" role="alert">{error}</p>}
      </div>
    </div>
  )
}

/* ─────────────────────────────── /login ─────────────────────────────── */

export function CustomerLoginPage() {
  const { t } = useCustomerT()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const token = useCustomerAuthStore((s) => s.token)
  const setSession = useCustomerAuthStore((s) => s.setSession)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(params.get('expired') ? t('session_ended') : null)
  const [unverified, setUnverified] = useState(false)
  const next = safeCustomerRedirect(params.get('next'))

  if (token && !busy) return <Navigate to={next} replace />

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setError(null)
    setUnverified(false)
    try {
      const r = await customerRequest<SessionResponse>('POST', '/customer-auth/login', { email: email.trim(), password }, { auth: false })
      setSession(r.token, r.customer)
      navigate(next, { replace: true })
    } catch (err) {
      setUnverified((err as { code?: string })?.code === 'EMAIL_NOT_VERIFIED')
      setError(errorText(t, err))
      setBusy(false)
    }
  }

  return (
    <AuthShell icon={Lock} title={t('welcome_back')} subtitle={t('login_sub')} testId="customer-login-page">
      <form onSubmit={submit} className="space-y-4" noValidate>
        <AuthField label={t('email')} id="cl-email" icon={Mail}>
          {(f) => (
            <input id={f.id} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required className={f.inputClass({ ltrText: true })} dir="ltr" inputMode="email" placeholder="email@example.com" disabled={busy} />
          )}
        </AuthField>
        <AuthPasswordField
          label={t('password')}
          id="cl-password"
          icon={Lock}
          value={password}
          onValueChange={setPassword}
          autoComplete="current-password"
          required
          maxLength={128}
          placeholder="••••••••"
          disabled={busy}
          showLabel={t('show_password')}
          hideLabel={t('hide_password')}
        />
        <div className="flex justify-end">
          <Link to="/forgot-password" className={`text-xs ${authLinkCls}`} data-testid="customer-forgot-link">{t('forgot_link')}</Link>
        </div>
        <AuthSubmitButton busy={busy} busyLabel={t('working')} icon={Lock} testId="customer-login-submit">{t('submit_login')}</AuthSubmitButton>
        <AuthAltLine>
          {t('no_account')}{' '}
          <Link to={`/register${params.get('next') ? `?next=${encodeURIComponent(next)}` : ''}`} className={authLinkCls} data-testid="customer-register-link">{t('create_one')}</Link>
        </AuthAltLine>
      </form>
      <FormError message={error} />
      {unverified && (
        <AuthNotice icon={MailCheck} title={t('unverified_title')} testId="customer-login-unverified">
          <p className="mb-3 font-medium">{t('not_verified_hint')}</p>
          <ResendVerification email={email} />
        </AuthNotice>
      )}
      <AuthFootnote>{t('login_terms')}</AuthFootnote>
    </AuthShell>
  )
}

/* ────────────────────────────── /register ───────────────────────────── */

const PASSWORD_RE = /^(?=.*[A-Za-z\u0600-\u06FF])(?=.*\d).{8,128}$/

export function CustomerRegisterPage() {
  const { lang, t } = useCustomerT()
  const [params] = useSearchParams()
  const token = useCustomerAuthStore((s) => s.token)
  const [form, setForm] = useState({ full_name: '', email: '', phone: '', password: '', confirm: '' })
  const [touched, setTouched] = useState<Record<string, boolean>>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [serverFields, setServerFields] = useState<Record<string, string>>({})
  const [sentTo, setSentTo] = useState<string | null>(null)
  const next = safeCustomerRedirect(params.get('next'))

  if (token && !busy) return <Navigate to={next} replace />

  if (sentTo) {
    const loginHref = `/login${params.get('next') ? `?next=${encodeURIComponent(next)}` : ''}`
    return (
      <AuthShell icon={MailCheck} title={t('check_email_title')} testId="customer-register-page">
        <AuthResult icon={MailCheck} tone="success" testId="customer-register-check-email">
          <p className="text-sm font-medium leading-relaxed text-gray-700 dark:text-gray-300">{t('check_email_body', { email: sentTo })}</p>
          <p className="text-xs leading-relaxed text-gray-500 dark:text-gray-400">{t('check_email_spam')}</p>
          <ResendVerification email={sentTo} />
          <Link to={loginHref} className={`inline-block text-sm ${authLinkCls}`}>{t('go_login')}</Link>
        </AuthResult>
      </AuthShell>
    )
  }

  const set = (k: keyof typeof form) => (v: string) => {
    setForm((f) => ({ ...f, [k]: v }))
    setServerFields((s) => ({ ...s, [k]: '' }))
  }
  const local: Record<string, string> = {}
  if (!form.full_name.trim()) local.full_name = t('err_NAME_REQUIRED')
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) local.email = t('err_EMAIL_INVALID')
  if (form.phone.trim() && form.phone.replace(/\D/g, '').length < 8) local.phone = t('err_PHONE_INVALID')
  if (!PASSWORD_RE.test(form.password)) local.password = t('err_PASSWORD_WEAK')
  if (form.confirm !== form.password) local.confirm = t('passwords_mismatch')
  const fieldError = (k: string) => serverFields[k] || (touched[k] ? local[k] : undefined)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    setTouched({ full_name: true, email: true, phone: true, password: true, confirm: true })
    if (Object.keys(local).length) return
    setBusy(true)
    setError(null)
    try {
      // The answer is the same whether or not the e-mail already has an account.
      await customerRequest<{ verification_required: boolean }>('POST', '/customer-auth/register', {
        full_name: form.full_name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim() || undefined,
        password: form.password,
        language: lang,
      }, { auth: false })
      setForm((f) => ({ ...f, password: '', confirm: '' }))
      setSentTo(form.email.trim())
      setBusy(false)
    } catch (err) {
      const e2 = err as { code?: string; details?: { fields?: Record<string, string> } }
      const fields: Record<string, string> = {}
      for (const [k, code] of Object.entries(e2?.details?.fields || {})) fields[k] = errorText(t, { code })
      setServerFields(fields)
      setError(errorText(t, err))
      setBusy(false)
    }
  }

  const blur = (k: string) => () => setTouched((s) => ({ ...s, [k]: true }))
  const enter = 'animate-in slide-in-from-top-2 duration-300'

  return (
    <AuthShell icon={User} title={t('register_title')} subtitle={t('register_sub')} testId="customer-register-page">
      <form onSubmit={submit} className="space-y-4" noValidate>
        <AuthField label={t('full_name')} id="cr-name" icon={User} error={fieldError('full_name')} className={enter}>
          {(f) => (
            <input id={f.id} value={form.full_name} onChange={(e) => set('full_name')(e.target.value)} onBlur={blur('full_name')} autoComplete="name" required maxLength={120} placeholder={t('ph_name')} aria-invalid={f.invalid || undefined} aria-describedby={f.describedBy} className={f.inputClass()} disabled={busy} />
          )}
        </AuthField>
        <AuthField label={t('email')} id="cr-email" icon={Mail} error={fieldError('email')} className={enter} style={{ animationDelay: '50ms' }}>
          {(f) => (
            <input id={f.id} type="email" value={form.email} onChange={(e) => set('email')(e.target.value)} onBlur={blur('email')} autoComplete="email" required inputMode="email" dir="ltr" placeholder="email@example.com" aria-invalid={f.invalid || undefined} aria-describedby={f.describedBy} className={f.inputClass({ ltrText: true })} disabled={busy} />
          )}
        </AuthField>
        <AuthField label={t('phone_optional')} id="cr-phone" icon={Phone} error={fieldError('phone')} className={enter} style={{ animationDelay: '100ms' }}>
          {(f) => (
            <input id={f.id} type="tel" value={form.phone} onChange={(e) => set('phone')(e.target.value)} onBlur={blur('phone')} autoComplete="tel" inputMode="tel" dir="ltr" placeholder="+9665XXXXXXXX" aria-invalid={f.invalid || undefined} aria-describedby={f.describedBy} className={f.inputClass({ ltrText: true })} disabled={busy} />
          )}
        </AuthField>
        <AuthPasswordField
          label={t('password')}
          id="cr-password"
          icon={Lock}
          value={form.password}
          onValueChange={set('password')}
          onBlur={blur('password')}
          autoComplete="new-password"
          required
          maxLength={128}
          placeholder="••••••••"
          disabled={busy}
          error={fieldError('password')}
          hint={t('password_rules')}
          showLabel={t('show_password')}
          hideLabel={t('hide_password')}
          fieldClassName={enter}
          fieldStyle={{ animationDelay: '150ms' }}
        />
        <AuthPasswordField
          label={t('confirm_password')}
          id="cr-confirm"
          icon={Lock}
          value={form.confirm}
          onValueChange={set('confirm')}
          onBlur={blur('confirm')}
          autoComplete="new-password"
          required
          maxLength={128}
          placeholder="••••••••"
          disabled={busy}
          error={fieldError('confirm')}
          showLabel={t('show_password')}
          hideLabel={t('hide_password')}
          fieldClassName={enter}
          fieldStyle={{ animationDelay: '200ms' }}
        />
        <AuthSubmitButton busy={busy} busyLabel={t('working')} icon={ArrowRight} iconClassName={lang === 'ar' ? 'rotate-180' : undefined} testId="customer-register-submit">{t('submit_register')}</AuthSubmitButton>
        <AuthAltLine>
          {t('have_account')}{' '}
          <Link to="/login" className={authLinkCls} data-testid="customer-login-link">{t('sign_in_instead')}</Link>
        </AuthAltLine>
      </form>
      <FormError message={error} />
      <AuthFootnote>{t('register_terms')}</AuthFootnote>
    </AuthShell>
  )
}

/* ─────────────────────────── /forgot-password ────────────────────────── */

export function ForgotPasswordPage() {
  const { t } = useCustomerT()
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<null | { mail_configured: boolean }>(null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { setError(t('err_EMAIL_INVALID')); return }
    setBusy(true)
    setError(null)
    try {
      const r = await customerRequest<{ ok: boolean; mail_configured: boolean }>('POST', '/customer-auth/forgot-password', { email: email.trim() }, { auth: false })
      setDone({ mail_configured: r.mail_configured !== false })
    } catch (err) {
      setError(errorText(t, err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthShell icon={KeyRound} title={t('forgot_title')} subtitle={done ? undefined : t('forgot_sub')} testId="customer-forgot-page">
      {done ? (
        <AuthResult icon={MailCheck} tone={done.mail_configured ? 'success' : 'warning'} testId="forgot-done">
          <p className="text-sm font-medium leading-relaxed text-gray-600 dark:text-gray-300">{done.mail_configured ? t('forgot_sent') : t('forgot_mail_unavailable')}</p>
          <Link to="/login" className={`inline-block text-sm ${authLinkCls}`}>{t('go_login')}</Link>
        </AuthResult>
      ) : (
        <>
          <form onSubmit={submit} className="space-y-4" noValidate>
            <AuthField label={t('email')} id="cf-email" icon={Mail}>
              {(f) => (
                <input id={f.id} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required dir="ltr" inputMode="email" placeholder="email@example.com" className={f.inputClass({ ltrText: true })} disabled={busy} />
              )}
            </AuthField>
            <AuthSubmitButton busy={busy} busyLabel={t('working')} icon={Send} testId="customer-forgot-submit">{t('forgot_submit')}</AuthSubmitButton>
            <AuthAltLine><Link to="/login" className={authLinkCls}>{t('go_login')}</Link></AuthAltLine>
          </form>
          <FormError message={error} />
        </>
      )}
    </AuthShell>
  )
}

/* ─────────────────────────── /reset-password ─────────────────────────── */

export function ResetPasswordPage() {
  const { t } = useCustomerT()
  const [params] = useSearchParams()
  const tokenParam = params.get('token') || ''
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(tokenParam ? null : t('reset_missing_token'))
  const [done, setDone] = useState(false)
  const clearSession = useCustomerAuthStore((s) => s.clear)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy || !tokenParam) return
    if (!PASSWORD_RE.test(password)) { setError(t('err_PASSWORD_WEAK')); return }
    if (password !== confirm) { setError(t('passwords_mismatch')); return }
    setBusy(true)
    setError(null)
    try {
      await customerRequest('POST', '/customer-auth/reset-password', { token: tokenParam, password }, { auth: false })
      clearSession() // every session of the account was revoked server-side
      setDone(true)
    } catch (err) {
      setError(errorText(t, err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthShell icon={KeyRound} title={t('reset_title')} testId="customer-reset-page">
      {done ? (
        <AuthResult icon={CheckCircle2} tone="success" testId="reset-done">
          <p className="text-sm font-medium text-gray-600 dark:text-gray-300">{t('reset_done')}</p>
          <Link to="/login" className={`inline-block text-sm ${authLinkCls}`}>{t('go_login')}</Link>
        </AuthResult>
      ) : (
        <>
          <form onSubmit={submit} className="space-y-4" noValidate>
            <AuthPasswordField
              label={t('new_password')}
              id="rp-password"
              icon={Lock}
              value={password}
              onValueChange={setPassword}
              autoComplete="new-password"
              required
              maxLength={128}
              placeholder="••••••••"
              disabled={busy}
              hint={t('password_rules')}
              showLabel={t('show_password')}
              hideLabel={t('hide_password')}
            />
            <AuthPasswordField
              label={t('confirm_password')}
              id="rp-confirm"
              icon={Lock}
              value={confirm}
              onValueChange={setConfirm}
              autoComplete="new-password"
              required
              maxLength={128}
              placeholder="••••••••"
              disabled={busy}
              showLabel={t('show_password')}
              hideLabel={t('hide_password')}
            />
            <AuthSubmitButton busy={busy} busyLabel={t('working')} icon={KeyRound} testId="customer-reset-submit">{t('reset_submit')}</AuthSubmitButton>
            {!tokenParam && <AuthAltLine><Link to="/forgot-password" className={authLinkCls}>{t('forgot_title')}</Link></AuthAltLine>}
          </form>
          <FormError message={error} />
        </>
      )}
    </AuthShell>
  )
}

/* ──────────────────────────── /verify-email ──────────────────────────── */

export function VerifyEmailPage() {
  const { t } = useCustomerT()
  const [params] = useSearchParams()
  const tokenParam = params.get('token') || ''
  const signedIn = useCustomerAuthStore((s) => !!s.token)
  const customer = useCustomerAuthStore((s) => s.customer)
  const setCustomer = useCustomerAuthStore((s) => s.setCustomer)
  const [state, setState] = useState<'working' | 'ok' | 'error'>(tokenParam ? 'working' : 'error')
  const [error, setError] = useState<string>(tokenParam ? '' : t('err_TOKEN_INVALID'))
  const ran = useRef(false)

  useEffect(() => {
    if (!tokenParam || ran.current) return
    ran.current = true // the token is single-use: never send it twice (StrictMode double effects)
    customerRequest('POST', '/customer-auth/verify-email', { token: tokenParam }, { auth: false })
      .then(() => {
        setState('ok')
        if (customer) setCustomer({ ...customer, email_verified: true })
      })
      .catch((err) => { setError(errorText(t, err)); setState('error') })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tokenParam])

  const icon = state === 'working' ? Loader2 : state === 'ok' ? CheckCircle2 : XCircle
  const tone = state === 'working' ? 'working' : state === 'ok' ? 'success' : 'error'
  return (
    <AuthShell icon={MailCheck} title={t('verify_title')} testId="customer-verify-page">
      <AuthResult icon={icon} tone={tone}>
        {state === 'working' && <p className="text-sm font-medium text-gray-600 dark:text-gray-300">{t('verifying')}</p>}
        {state === 'ok' && <p className="text-sm font-medium text-gray-600 dark:text-gray-300" data-testid="verify-ok">{t('verified')}</p>}
        {state === 'error' && <p className="text-sm font-semibold text-red-700 dark:text-red-400" data-testid="verify-error">{error}</p>}
        {state !== 'working' && (
          <Link to={signedIn ? '/account' : '/login'} className={`inline-block text-sm ${authLinkCls}`}>{signedIn ? t('go_account') : t('go_login')}</Link>
        )}
      </AuthResult>
    </AuthShell>
  )
}
