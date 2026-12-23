import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { motion, useReducedMotion } from 'framer-motion'
import { ArrowLeft, ArrowRight, CheckCircle2, Eye, EyeOff, Loader2, MailCheck, XCircle } from 'lucide-react'
import shippecLogo from '../assets/shippec.jpeg'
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

/** Shared frame of the public auth pages: brand, language switch, back to home. */
export function AuthShell({ title, subtitle, children, testId }: { title: string; subtitle?: string; children: ReactNode; testId: string }) {
  const { lang, t } = useCustomerT()
  const toggle = usePublicLang((s) => s.toggle)
  const reduce = useReducedMotion()
  useDocumentLang(lang)
  usePageMeta(title)
  const Back = lang === 'ar' ? ArrowRight : ArrowLeft
  return (
    <div dir={lang === 'ar' ? 'rtl' : 'ltr'} className="min-h-screen bg-gradient-to-br from-[#06142e] via-[#0b2350] to-[#0d3a7a] flex flex-col" data-testid={testId}>
      <header className="flex items-center justify-between px-4 sm:px-8 py-4">
        <Link to="/" className="flex items-center gap-2 text-white/90 hover:text-white text-sm font-semibold transition-colors">
          <Back className="w-4 h-4" aria-hidden />
          {t('back_home')}
        </Link>
        <button type="button" onClick={toggle} className="rounded-full border border-white/25 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/10 transition-colors" data-testid="auth-lang-toggle">
          {t('lang_switch')}
        </button>
      </header>
      <main className="flex-1 flex items-center justify-center px-4 pb-10">
        <motion.div
          initial={reduce ? false : { opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="w-full max-w-md rounded-3xl bg-white shadow-[0_30px_80px_-20px_rgba(3,12,35,0.6)] p-6 sm:p-8"
        >
          <div className="flex flex-col items-center text-center mb-6">
            <img src={shippecLogo} alt="شيب بيك SHIPPEC" width={132} height={60} className="h-14 w-auto object-contain" />
            <h1 className="mt-4 text-2xl font-extrabold text-slate-900">{title}</h1>
            {subtitle && <p className="mt-1.5 text-sm text-slate-500 leading-relaxed">{subtitle}</p>}
          </div>
          {children}
        </motion.div>
      </main>
      <p className="pb-6 text-center text-xs text-white/50">{t('brand_tagline')}</p>
    </div>
  )
}

function Field({ label, id, error, hint, children }: { label: string; id: string; error?: string; hint?: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-semibold text-slate-700">{label}</label>
      {children}
      {error ? (
        <motion.p initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} id={`${id}-error`} className="text-xs font-semibold text-red-600" role="alert">{error}</motion.p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs text-slate-400">{hint}</p>
      ) : null}
    </div>
  )
}

const inputCls = 'w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-[15px] text-slate-900 outline-none transition focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-500/15 aria-[invalid=true]:border-red-400'

function PasswordInput({ id, value, onChange, autoComplete, invalid, describedBy }: { id: string; value: string; onChange: (v: string) => void; autoComplete: string; invalid?: boolean; describedBy?: string }) {
  const { t } = useCustomerT()
  const [show, setShow] = useState(false)
  return (
    <div className="relative">
      <input
        id={id}
        type={show ? 'text' : 'password'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete={autoComplete}
        required
        maxLength={128}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        className={`${inputCls} pe-11`}
        dir="ltr"
      />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        className="absolute inset-y-0 end-0 flex items-center px-3 text-slate-400 hover:text-slate-600"
        aria-label={show ? t('hide_password') : t('show_password')}
      >
        {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
      </button>
    </div>
  )
}

function SubmitButton({ busy, children, testId }: { busy: boolean; children: ReactNode; testId: string }) {
  const { t } = useCustomerT()
  return (
    <motion.button
      whileTap={busy ? undefined : { scale: 0.98 }}
      type="submit"
      disabled={busy}
      data-testid={testId}
      className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#1463ff] px-4 py-3.5 text-[15px] font-bold text-white shadow-lg shadow-blue-600/25 transition hover:bg-[#0f55e0] disabled:cursor-wait disabled:opacity-70"
    >
      {busy && <Loader2 className="w-4 h-4 animate-spin" aria-hidden />}
      {busy ? t('working') : children}
    </motion.button>
  )
}

function FormError({ message }: { message: string | null }) {
  if (!message) return null
  return (
    <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} role="alert" data-testid="customer-auth-error" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-semibold text-red-700">
      {message}
    </motion.div>
  )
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
        className="inline-flex items-center justify-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm font-bold text-blue-700 transition-colors hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
        {t('resend_verification')}
      </button>
      <div aria-live="polite" className="space-y-1">
        {note && <p className="text-xs leading-relaxed text-slate-600" data-testid="customer-resend-note">{note}</p>}
        {wait > 0 && <p className="text-xs text-slate-400">{t('resend_wait', { seconds: wait })}</p>}
        {error && <p className="text-xs font-semibold text-red-700" role="alert">{error}</p>}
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
    <AuthShell title={t('login_title')} subtitle={t('login_sub')} testId="customer-login-page">
      <form onSubmit={submit} className="space-y-4" noValidate>
        <FormError message={error} />
        {unverified && (
          <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-4" data-testid="customer-login-unverified">
            <p className="text-sm leading-relaxed text-amber-900">{t('not_verified_hint')}</p>
            <ResendVerification email={email} />
          </div>
        )}
        <Field label={t('email')} id="cl-email">
          <input id="cl-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required className={inputCls} dir="ltr" inputMode="email" />
        </Field>
        <Field label={t('password')} id="cl-password">
          <PasswordInput id="cl-password" value={password} onChange={setPassword} autoComplete="current-password" />
        </Field>
        <div className="flex justify-end">
          <Link to="/forgot-password" className="text-sm font-semibold text-blue-600 hover:text-blue-700">{t('forgot_link')}</Link>
        </div>
        <SubmitButton busy={busy} testId="customer-login-submit">{t('submit_login')}</SubmitButton>
        <p className="text-center text-sm text-slate-500">
          {t('no_account')}{' '}
          <Link to={`/register${params.get('next') ? `?next=${encodeURIComponent(next)}` : ''}`} className="font-bold text-blue-600 hover:text-blue-700">{t('create_one')}</Link>
        </p>
      </form>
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
      <AuthShell title={t('check_email_title')} testId="customer-register-page">
        <div className="space-y-5 text-center" data-testid="customer-register-check-email" aria-live="polite">
          <MailCheck className="mx-auto h-12 w-12 text-emerald-500" aria-hidden />
          <p className="text-sm leading-relaxed text-slate-700">{t('check_email_body', { email: sentTo })}</p>
          <p className="text-xs leading-relaxed text-slate-500">{t('check_email_spam')}</p>
          <ResendVerification email={sentTo} />
          <Link to={loginHref} className="inline-block font-bold text-blue-600 hover:text-blue-700">{t('go_login')}</Link>
        </div>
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

  return (
    <AuthShell title={t('register_title')} subtitle={t('register_sub')} testId="customer-register-page">
      <form onSubmit={submit} className="space-y-4" noValidate>
        <FormError message={error} />
        <Field label={t('full_name')} id="cr-name" error={fieldError('full_name')}>
          <input id="cr-name" value={form.full_name} onChange={(e) => set('full_name')(e.target.value)} onBlur={blur('full_name')} autoComplete="name" required maxLength={120} aria-invalid={!!fieldError('full_name') || undefined} className={inputCls} />
        </Field>
        <Field label={t('email')} id="cr-email" error={fieldError('email')}>
          <input id="cr-email" type="email" value={form.email} onChange={(e) => set('email')(e.target.value)} onBlur={blur('email')} autoComplete="email" required inputMode="email" dir="ltr" aria-invalid={!!fieldError('email') || undefined} className={inputCls} />
        </Field>
        <Field label={t('phone_optional')} id="cr-phone" error={fieldError('phone')}>
          <input id="cr-phone" type="tel" value={form.phone} onChange={(e) => set('phone')(e.target.value)} onBlur={blur('phone')} autoComplete="tel" inputMode="tel" dir="ltr" placeholder="+9665XXXXXXXX" aria-invalid={!!fieldError('phone') || undefined} className={inputCls} />
        </Field>
        <Field label={t('password')} id="cr-password" error={fieldError('password')} hint={t('password_rules')}>
          <span onBlur={blur('password')}>
            <PasswordInput id="cr-password" value={form.password} onChange={set('password')} autoComplete="new-password" invalid={!!fieldError('password')} describedBy="cr-password-hint" />
          </span>
        </Field>
        <Field label={t('confirm_password')} id="cr-confirm" error={fieldError('confirm')}>
          <span onBlur={blur('confirm')}>
            <PasswordInput id="cr-confirm" value={form.confirm} onChange={set('confirm')} autoComplete="new-password" invalid={!!fieldError('confirm')} />
          </span>
        </Field>
        <SubmitButton busy={busy} testId="customer-register-submit">{t('submit_register')}</SubmitButton>
        <p className="text-center text-sm text-slate-500">
          {t('have_account')}{' '}
          <Link to="/login" className="font-bold text-blue-600 hover:text-blue-700">{t('sign_in_instead')}</Link>
        </p>
      </form>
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
    <AuthShell title={t('forgot_title')} subtitle={done ? undefined : t('forgot_sub')} testId="customer-forgot-page">
      {done ? (
        <div className="space-y-5 text-center" data-testid="forgot-done">
          <MailCheck className={`mx-auto w-12 h-12 ${done.mail_configured ? 'text-emerald-500' : 'text-amber-500'}`} aria-hidden />
          <p className="text-sm leading-relaxed text-slate-600">{done.mail_configured ? t('forgot_sent') : t('forgot_mail_unavailable')}</p>
          <Link to="/login" className="inline-block font-bold text-blue-600 hover:text-blue-700">{t('go_login')}</Link>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          <FormError message={error} />
          <Field label={t('email')} id="cf-email">
            <input id="cf-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required dir="ltr" inputMode="email" className={inputCls} />
          </Field>
          <SubmitButton busy={busy} testId="customer-forgot-submit">{t('forgot_submit')}</SubmitButton>
          <p className="text-center text-sm"><Link to="/login" className="font-bold text-blue-600 hover:text-blue-700">{t('go_login')}</Link></p>
        </form>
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
    <AuthShell title={t('reset_title')} testId="customer-reset-page">
      {done ? (
        <div className="space-y-5 text-center" data-testid="reset-done">
          <CheckCircle2 className="mx-auto w-12 h-12 text-emerald-500" aria-hidden />
          <p className="text-sm text-slate-600">{t('reset_done')}</p>
          <Link to="/login" className="inline-block font-bold text-blue-600 hover:text-blue-700">{t('go_login')}</Link>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          <FormError message={error} />
          <Field label={t('new_password')} id="rp-password" hint={t('password_rules')}>
            <PasswordInput id="rp-password" value={password} onChange={setPassword} autoComplete="new-password" describedBy="rp-password-hint" />
          </Field>
          <Field label={t('confirm_password')} id="rp-confirm">
            <PasswordInput id="rp-confirm" value={confirm} onChange={setConfirm} autoComplete="new-password" />
          </Field>
          <SubmitButton busy={busy} testId="customer-reset-submit">{t('reset_submit')}</SubmitButton>
          {!tokenParam && <p className="text-center text-sm"><Link to="/forgot-password" className="font-bold text-blue-600">{t('forgot_title')}</Link></p>}
        </form>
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

  return (
    <AuthShell title={t('verify_title')} testId="customer-verify-page">
      <div className="space-y-5 text-center" aria-live="polite">
        {state === 'working' && (<><Loader2 className="mx-auto w-10 h-10 animate-spin text-blue-500" aria-hidden /><p className="text-sm text-slate-600">{t('verifying')}</p></>)}
        {state === 'ok' && (<><CheckCircle2 className="mx-auto w-12 h-12 text-emerald-500" aria-hidden /><p className="text-sm text-slate-600" data-testid="verify-ok">{t('verified')}</p></>)}
        {state === 'error' && (<><XCircle className="mx-auto w-12 h-12 text-red-500" aria-hidden /><p className="text-sm font-semibold text-red-700" data-testid="verify-error">{error}</p></>)}
        {state !== 'working' && (
          <Link to={signedIn ? '/account' : '/login'} className="inline-block font-bold text-blue-600 hover:text-blue-700">{signedIn ? t('go_account') : t('go_login')}</Link>
        )}
      </div>
    </AuthShell>
  )
}
