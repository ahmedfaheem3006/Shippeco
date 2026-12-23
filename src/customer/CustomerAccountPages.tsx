import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { motion, useReducedMotion } from 'framer-motion'
import toast from 'react-hot-toast'
import { AlertTriangle, CheckCircle2, CreditCard, FileText, Loader2, LogOut, MailWarning, MessageCircle, Package, RefreshCw, Settings, ShieldCheck, Truck, User } from 'lucide-react'
import shippecLogo from '../assets/shippec.jpeg'
import { CONTACT } from '../content/landingPageContent'
import { usePublicLang, useDocumentLang } from '../i18n/publicLang'
import { customerRequest, setCustomerSessionEndedHandler } from './customerApi'
import { useCustomerAuthStore, type CustomerProfile } from './customerAuthStore'
import { errorText, useCustomerT } from './customerI18n'
import { CustomerMenu } from './CustomerMenu'
import { customerLogout, type SessionResponse } from './customerSession'

/* ───────────────────────────── data helpers ───────────────────────────── */

type Pagination = { page: number; limit: number; total: number; pages: number }
type InvoiceRow = {
  id: number; invoice_number: string; invoice_date: string | null; awb: string | null; carrier: string | null
  total: string; paid_amount: string; remaining: string; payment_status: number; paid_date: string | null
  receiver: string | null; receiver_country: string | null; payment_url: string | null
}
type InvoicesResponse = {
  linked: boolean; invoices: InvoiceRow[]; pagination: Pagination
  totals: null | { invoices: number; paid: number; unpaid: number; total: string; paid_amount: string; outstanding: string }
}
type ShipmentRow = {
  invoice_id: number; invoice_number: string; awb: string; carrier: string | null; invoice_date: string | null
  receiver: string | null; receiver_country: string | null; normalized_status: string | null; current_description: string | null
  origin_city: string | null; origin_country_code: string | null; destination_city: string | null; destination_country_code: string | null
  estimated_delivery: string | null; delivered_at: string | null; last_event_at: string | null
}
type PaymentRow = { id: number; amount: string; payment_method: string | null; payment_date: string; invoice_id: number; invoice_number: string }

function useLoad<T>(path: string | null) {
  // `loading` is derived (the last answer belongs to an older request), so the
  // effect only sets state from async callbacks; reload() bumps the request.
  const [nonce, setNonce] = useState(0)
  const key = path ? `${path}#${nonce}` : null
  const [result, setResult] = useState<{ key: string; data: T | null; error: unknown } | null>(null)
  useEffect(() => {
    if (!path || !key) return
    let cancelled = false
    customerRequest<T>('GET', path).then(
      (data) => { if (!cancelled) setResult({ key, data, error: null }) },
      (error: unknown) => { if (!cancelled) setResult((prev) => ({ key, data: prev?.data ?? null, error })) },
    )
    return () => { cancelled = true }
  }, [path, key])
  const reload = useCallback(() => setNonce((n) => n + 1), [])
  const loading = !!key && result?.key !== key
  return { data: result?.data ?? null, error: loading ? null : result?.error ?? null, loading, reload }
}

function money(v: string | number | null | undefined, lang: 'ar' | 'en') {
  const n = Number(v ?? 0)
  return `${n.toLocaleString(lang === 'ar' ? 'ar-SA' : 'en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${lang === 'ar' ? 'ر.س' : 'SAR'}`
}
function date(v: string | null | undefined, lang: 'ar' | 'en') {
  if (!v) return '—'
  const d = new Date(v)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleDateString(lang === 'ar' ? 'ar-SA-u-ca-gregory' : 'en-GB', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'Asia/Riyadh' })
}

const STATUS_CLS: Record<number, string> = {
  0: 'bg-red-50 text-red-700 ring-red-200',
  1: 'bg-amber-50 text-amber-700 ring-amber-200',
  2: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  3: 'bg-slate-100 text-slate-600 ring-slate-200',
}
function StatusBadge({ status }: { status: number }) {
  const { t } = useCustomerT()
  const s = [0, 1, 2, 3].includes(status) ? status : 0
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold ring-1 ${STATUS_CLS[s]}`}>{t(`status_${s}`)}</span>
}

function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl border border-slate-200/70 bg-white shadow-sm ${className}`}>{children}</div>
}

function LoadError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const { t } = useCustomerT()
  return (
    <Card className="p-6 text-center" >
      <AlertTriangle className="mx-auto h-8 w-8 text-amber-500" aria-hidden />
      <p className="mt-2 text-sm font-semibold text-slate-700" role="alert">{errorText(t, error) || t('load_error')}</p>
      <button type="button" onClick={onRetry} className="mt-4 inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-sm font-bold text-white hover:bg-slate-800">
        <RefreshCw className="h-4 w-4" aria-hidden />{t('retry')}
      </button>
    </Card>
  )
}

function Skeleton({ rows = 4 }: { rows?: number }) {
  return (
    <Card className="p-4 space-y-3" >
      {Array.from({ length: rows }).map((_, i) => <div key={i} className="h-10 animate-pulse rounded-xl bg-slate-100" />)}
    </Card>
  )
}

function Empty({ icon: Icon, text }: { icon: typeof Package; text: string }) {
  return (
    <Card className="p-10 text-center">
      <Icon className="mx-auto h-10 w-10 text-slate-300" aria-hidden />
      <p className="mt-3 text-sm font-semibold text-slate-500">{text}</p>
    </Card>
  )
}

function NotLinked() {
  const { t } = useCustomerT()
  return (
    <Card className="p-6 sm:p-8" >
      <div className="flex flex-col sm:flex-row items-start gap-4" data-testid="customer-not-linked">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-blue-50 text-blue-600"><ShieldCheck className="h-6 w-6" aria-hidden /></span>
        <div className="space-y-2">
          <h2 className="text-lg font-extrabold text-slate-900">{t('not_linked_title')}</h2>
          <p className="text-sm leading-relaxed text-slate-600">{t('not_linked_body')}</p>
          <a href={CONTACT.whatsappLink} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-2 rounded-xl bg-[#25D366] px-4 py-2.5 text-sm font-bold text-white hover:brightness-95">
            <MessageCircle className="h-4 w-4" aria-hidden />{t('contact_whatsapp')}
          </a>
        </div>
      </div>
    </Card>
  )
}

function Pager({ p, onPage }: { p: Pagination; onPage: (n: number) => void }) {
  const { t } = useCustomerT()
  if (p.pages <= 1) return null
  return (
    <div className="flex items-center justify-between gap-3 pt-3 text-sm">
      <button type="button" disabled={p.page <= 1} onClick={() => onPage(p.page - 1)} className="rounded-lg border border-slate-200 px-3 py-1.5 font-semibold disabled:opacity-40">{t('prev')}</button>
      <span className="text-slate-500" dir="ltr">{p.page} / {p.pages}</span>
      <button type="button" disabled={p.page >= p.pages} onClick={() => onPage(p.page + 1)} className="rounded-lg border border-slate-200 px-3 py-1.5 font-semibold disabled:opacity-40">{t('next')}</button>
    </div>
  )
}

/* ─────────────────────────────── layout ─────────────────────────────── */

export function CustomerAccountLayout() {
  const { lang, t } = useCustomerT()
  const toggle = usePublicLang((s) => s.toggle)
  const navigate = useNavigate()
  const location = useLocation()
  const reduce = useReducedMotion()
  useDocumentLang(lang)

  useEffect(() => {
    const prev = document.title
    document.title = `${t('nav_account')} | SHIPPEC`
    const robots = document.createElement('meta')
    robots.name = 'robots'
    robots.content = 'noindex, nofollow'
    document.head.appendChild(robots)
    return () => { document.title = prev; robots.remove() }
  }, [t])

  useEffect(() => {
    setCustomerSessionEndedHandler(() => {
      navigate(`/login?expired=1&next=${encodeURIComponent(location.pathname)}`, { replace: true })
    })
    return () => setCustomerSessionEndedHandler(null)
  }, [navigate, location.pathname])

  const tabs = [
    { to: '/account', end: true, label: t('nav_account'), icon: User },
    { to: '/account/shipments', label: t('nav_shipments'), icon: Package },
    { to: '/account/invoices', label: t('nav_invoices'), icon: FileText },
    { to: '/account/settings', label: t('nav_settings'), icon: Settings },
  ]

  return (
    <div dir={lang === 'ar' ? 'rtl' : 'ltr'} className="min-h-screen bg-slate-50" data-testid="customer-account-layout">
      <header className="sticky top-0 z-40 bg-[#06142e]/95 backdrop-blur supports-[backdrop-filter]:bg-[#06142e]/80">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="flex h-10 items-center rounded-xl bg-white px-2">
              <img src={shippecLogo} alt="شيب بيك SHIPPEC" width={80} height={36} className="h-7 w-auto object-contain" />
            </span>
          </Link>
          <div className="flex items-center gap-2">
            <button type="button" onClick={toggle} className="rounded-full border border-white/25 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/10">{t('lang_switch')}</button>
            <CustomerMenu variant="dark" />
          </div>
        </div>
        <nav className="mx-auto max-w-6xl overflow-x-auto px-2" aria-label={t('nav_account')}>
          <ul className="flex gap-1 min-w-max">
            {tabs.map(({ to, end, label, icon: Icon }) => (
              <li key={to}>
                <NavLink
                  to={to}
                  end={end}
                  className={({ isActive }) => `flex items-center gap-2 border-b-2 px-3.5 py-3 text-sm font-bold transition-colors ${isActive ? 'border-[#38bdf8] text-white' : 'border-transparent text-white/60 hover:text-white'}`}
                >
                  <Icon className="h-4 w-4" aria-hidden />{label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </header>
      <motion.main
        key={location.pathname}
        initial={reduce ? false : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
        className="mx-auto max-w-6xl px-4 py-6 sm:py-8 space-y-6"
      >
        <VerifyBanner />
        <Outlet />
      </motion.main>
    </div>
  )
}

function VerifyBanner() {
  const { t } = useCustomerT()
  const customer = useCustomerAuthStore((s) => s.customer)
  const [busy, setBusy] = useState(false)
  if (!customer || customer.email_verified) return null
  const resend = async () => {
    if (busy) return
    setBusy(true)
    try {
      const r = await customerRequest<{ status: string }>('POST', '/customer/verify-email/resend')
      if (r.status === 'sent' || r.status === 'already_verified') toast.success(t('verification_sent'))
      else if (r.status === 'mail_not_configured') toast.error(t('forgot_mail_unavailable'))
      else toast.error(t('err_GENERIC'))
    } catch (e) {
      toast.error(errorText(t, e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3" data-testid="customer-verify-banner">
      <p className="flex items-center gap-2 text-sm font-semibold text-amber-800"><MailWarning className="h-4 w-4 shrink-0" aria-hidden />{t('verify_banner')}</p>
      <button type="button" onClick={resend} disabled={busy} className="inline-flex items-center gap-2 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-700 disabled:opacity-60">
        {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />}{t('resend_verification')}
      </button>
    </div>
  )
}

/* ─────────────────────────────── /account ────────────────────────────── */

export function AccountOverviewPage() {
  const { lang, t } = useCustomerT()
  const customer = useCustomerAuthStore((s) => s.customer)
  const [params] = useSearchParams()
  const { data, error, loading, reload } = useLoad<InvoicesResponse>('/customer/invoices?limit=5')
  const welcome = params.get('welcome') === '1'

  return (
    <div className="space-y-6" data-testid="customer-overview">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">{t('hello', { name: customer?.full_name.split(/\s+/)[0] || '' })}</h1>
        {welcome && <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-emerald-700"><CheckCircle2 className="h-4 w-4" aria-hidden />{t('account_created')}</p>}
      </div>
      {loading && !data ? <Skeleton rows={3} /> : error ? <LoadError error={error} onRetry={reload} /> : data && !data.linked ? <NotLinked /> : data ? (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              { label: t('card_invoices'), value: String(data.totals?.invoices ?? 0), icon: FileText, tone: 'text-blue-600 bg-blue-50' },
              { label: t('card_unpaid'), value: String(data.totals?.unpaid ?? 0), icon: AlertTriangle, tone: 'text-red-600 bg-red-50' },
              { label: t('card_outstanding'), value: money(data.totals?.outstanding, lang), icon: CreditCard, tone: 'text-amber-600 bg-amber-50' },
              { label: t('card_paid'), value: money(data.totals?.paid_amount, lang), icon: CheckCircle2, tone: 'text-emerald-600 bg-emerald-50' },
            ].map((c) => (
              <Card key={c.label} className="p-4">
                <span className={`grid h-9 w-9 place-items-center rounded-xl ${c.tone}`}><c.icon className="h-4.5 w-4.5" aria-hidden /></span>
                <p className="mt-3 text-xs font-semibold text-slate-500">{c.label}</p>
                <p className="mt-0.5 text-lg font-extrabold text-slate-900 tabular-nums">{c.value}</p>
              </Card>
            ))}
          </div>
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-slate-900">{t('recent_invoices')}</h2>
              <Link to="/account/invoices" className="text-sm font-bold text-blue-600 hover:text-blue-700">{t('view_all')}</Link>
            </div>
            {data.invoices.length ? <InvoiceList rows={data.invoices} /> : <Empty icon={FileText} text={t('empty_invoices')} />}
          </section>
        </>
      ) : null}
    </div>
  )
}

function InvoiceList({ rows }: { rows: InvoiceRow[] }) {
  const { lang, t } = useCustomerT()
  return (
    <Card className="overflow-hidden">
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs font-bold text-slate-500">
            <tr>
              {[t('col_invoice'), t('col_date'), t('col_awb'), t('col_total'), t('col_remaining'), t('col_status'), ''].map((h, i) => <th key={i} className="px-4 py-3 text-start">{h}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((r) => (
              <tr key={r.id} data-testid={`customer-invoice-row-${r.id}`}>
                <td className="px-4 py-3 font-bold text-slate-900">{r.invoice_number}</td>
                <td className="px-4 py-3 text-slate-600">{date(r.invoice_date, lang)}</td>
                <td className="px-4 py-3 font-mono text-slate-700" dir="ltr">{r.awb || '—'}</td>
                <td className="px-4 py-3 tabular-nums">{money(r.total, lang)}</td>
                <td className="px-4 py-3 tabular-nums font-semibold">{money(r.remaining, lang)}</td>
                <td className="px-4 py-3"><StatusBadge status={r.payment_status} /></td>
                <td className="px-4 py-3 text-end">{r.payment_url && Number(r.remaining) > 0 && <PayButton href={r.payment_url} />}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="md:hidden divide-y divide-slate-100">
        {rows.map((r) => (
          <li key={r.id} className="p-4 space-y-2" data-testid={`customer-invoice-card-${r.id}`}>
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-slate-900">{r.invoice_number}</span>
              <StatusBadge status={r.payment_status} />
            </div>
            <div className="grid grid-cols-2 gap-y-1 text-xs text-slate-500">
              <span>{t('col_date')}: {date(r.invoice_date, lang)}</span>
              <span dir="ltr" className="text-end font-mono">{r.awb || '—'}</span>
              <span>{t('col_total')}: <b className="text-slate-800">{money(r.total, lang)}</b></span>
              <span className="text-end">{t('col_remaining')}: <b className="text-slate-800">{money(r.remaining, lang)}</b></span>
            </div>
            {r.payment_url && Number(r.remaining) > 0 && <PayButton href={r.payment_url} block />}
          </li>
        ))}
      </ul>
    </Card>
  )
}

function PayButton({ href, block }: { href: string; block?: boolean }) {
  const { t } = useCustomerT()
  return (
    <Link to={href} className={`inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#1463ff] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#0f55e0] ${block ? 'w-full py-2' : ''}`}>
      <CreditCard className="h-3.5 w-3.5" aria-hidden />{t('pay_now')}
    </Link>
  )
}

/* ─────────────────────────── /account/invoices ───────────────────────── */

export function AccountInvoicesPage() {
  const { lang, t } = useCustomerT()
  const [status, setStatus] = useState<'all' | 'unpaid' | 'paid'>('all')
  const [page, setPage] = useState(1)
  const [payPage, setPayPage] = useState(1)
  const inv = useLoad<InvoicesResponse>(`/customer/invoices?page=${page}&limit=20${status === 'all' ? '' : `&status=${status}`}`)
  const pays = useLoad<{ linked: boolean; payments: PaymentRow[]; pagination: Pagination }>(`/customer/payments?page=${payPage}&limit=10`)

  return (
    <div className="space-y-8" data-testid="customer-invoices">
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-extrabold text-slate-900">{t('nav_invoices')}</h1>
          <div className="inline-flex rounded-xl bg-white p-1 ring-1 ring-slate-200" role="tablist">
            {(['all', 'unpaid', 'paid'] as const).map((s) => (
              <button key={s} type="button" role="tab" aria-selected={status === s} onClick={() => { setStatus(s); setPage(1) }} className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${status === s ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>
                {t(`filter_${s}`)}
              </button>
            ))}
          </div>
        </div>
        {inv.loading && !inv.data ? <Skeleton /> : inv.error ? <LoadError error={inv.error} onRetry={inv.reload} /> : inv.data && !inv.data.linked ? <NotLinked /> : inv.data ? (
          <>
            {inv.data.invoices.length ? <InvoiceList rows={inv.data.invoices} /> : <Empty icon={FileText} text={t('empty_invoices')} />}
            <Pager p={inv.data.pagination} onPage={setPage} />
          </>
        ) : null}
      </section>
      {pays.data?.linked && (
        <section className="space-y-3">
          <h2 className="text-lg font-extrabold text-slate-900">{t('payment_history')}</h2>
          {pays.data.payments.length ? (
            <Card className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-xs font-bold text-slate-500">
                  <tr>{[t('col_date'), t('col_invoice'), t('col_amount'), t('col_method')].map((h) => <th key={h} className="px-4 py-3 text-start">{h}</th>)}</tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pays.data.payments.map((p) => (
                    <tr key={p.id}>
                      <td className="px-4 py-3 text-slate-600">{date(p.payment_date, lang)}</td>
                      <td className="px-4 py-3 font-bold">{p.invoice_number}</td>
                      <td className="px-4 py-3 tabular-nums font-semibold text-emerald-700">{money(p.amount, lang)}</td>
                      <td className="px-4 py-3 text-slate-600">{p.payment_method || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          ) : <Empty icon={CreditCard} text={t('empty_payments')} />}
          <Pager p={pays.data.pagination} onPage={setPayPage} />
        </section>
      )}
    </div>
  )
}

/* ────────────────────────── /account/shipments ───────────────────────── */

export function AccountShipmentsPage() {
  const { lang, t } = useCustomerT()
  const [page, setPage] = useState(1)
  const { data, error, loading, reload } = useLoad<{ linked: boolean; shipments: ShipmentRow[]; pagination: Pagination }>(`/customer/shipments?page=${page}&limit=20`)
  const place = (city: string | null, cc: string | null) => [city, cc].filter(Boolean).join(', ') || '—'

  return (
    <div className="space-y-3" data-testid="customer-shipments">
      <h1 className="text-2xl font-extrabold text-slate-900">{t('nav_shipments')}</h1>
      {loading && !data ? <Skeleton /> : error ? <LoadError error={error} onRetry={reload} /> : data && !data.linked ? <NotLinked /> : data ? (
        <>
          {data.shipments.length ? (
            <div className="grid gap-3 md:grid-cols-2">
              {data.shipments.map((s) => {
                const delivered = s.normalized_status === 'delivered' || !!s.delivered_at
                return (
                  <Card key={`${s.invoice_id}-${s.awb}`} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-mono text-base font-extrabold text-slate-900" dir="ltr">{s.awb}</p>
                        <p className="text-xs text-slate-500">{s.invoice_number} · {date(s.invoice_date, lang)}</p>
                      </div>
                      <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ring-1 ${delivered ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : s.normalized_status ? 'bg-blue-50 text-blue-700 ring-blue-200' : 'bg-slate-100 text-slate-500 ring-slate-200'}`}>
                        {delivered ? <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> : <Truck className="h-3.5 w-3.5" aria-hidden />}
                        {delivered ? t('delivered') : s.normalized_status ? t('in_transit') : t('no_tracking')}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs text-slate-500">
                      <span>{t('col_route')}: <b className="text-slate-700" dir="ltr">{place(s.origin_city, s.origin_country_code)} → {place(s.destination_city, s.destination_country_code)}</b></span>
                      <span className="text-end">{t('col_receiver')}: <b className="text-slate-700">{s.receiver || '—'}</b></span>
                    </div>
                    {s.current_description && <p className="rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600" dir="ltr">{s.current_description}</p>}
                    <a
                      href={`https://www.dhl.com/sa-${lang}/home/tracking/tracking-express.html?submit=1&tracking-id=${encodeURIComponent(s.awb)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-600 hover:text-blue-700"
                    >
                      <Truck className="h-3.5 w-3.5" aria-hidden />{t('track')}
                    </a>
                  </Card>
                )
              })}
            </div>
          ) : <Empty icon={Package} text={t('empty_shipments')} />}
          <Pager p={data.pagination} onPage={setPage} />
        </>
      ) : null}
    </div>
  )
}

/* ─────────────────────────── /account/settings ───────────────────────── */

export function AccountSettingsPage() {
  const { t } = useCustomerT()
  const customer = useCustomerAuthStore((s) => s.customer)
  const setCustomer = useCustomerAuthStore((s) => s.setCustomer)
  const setSession = useCustomerAuthStore((s) => s.setSession)
  const setLang = usePublicLang((s) => s.setLang)
  const navigate = useNavigate()
  const [profile, setProfile] = useState({ full_name: customer?.full_name || '', phone: customer?.phone || '', preferred_language: customer?.preferred_language || 'ar' })
  const [savingProfile, setSavingProfile] = useState(false)
  const [profileError, setProfileError] = useState<string | null>(null)
  const [pw, setPw] = useState({ current: '', next: '', confirm: '' })
  const [savingPw, setSavingPw] = useState(false)
  const [pwError, setPwError] = useState<string | null>(null)
  const [loggingOut, setLoggingOut] = useState(false)

  const saveProfile = async (e: FormEvent) => {
    e.preventDefault()
    if (savingProfile) return
    setSavingProfile(true)
    setProfileError(null)
    try {
      const me = await customerRequest<CustomerProfile>('PUT', '/customer/me', {
        full_name: profile.full_name.trim(),
        phone: profile.phone.trim() || null,
        preferred_language: profile.preferred_language,
      })
      setCustomer(me) // navbar name updates immediately
      setLang(me.preferred_language)
      toast.success(t('saved'))
    } catch (err) {
      setProfileError(errorText(t, err))
    } finally {
      setSavingProfile(false)
    }
  }

  const savePassword = async (e: FormEvent) => {
    e.preventDefault()
    if (savingPw) return
    if (pw.next !== pw.confirm) { setPwError(t('passwords_mismatch')); return }
    setSavingPw(true)
    setPwError(null)
    try {
      const r = await customerRequest<SessionResponse>('PUT', '/customer/password', { current_password: pw.current, new_password: pw.next })
      setSession(r.token, r.customer) // this device keeps working with the fresh token
      setPw({ current: '', next: '', confirm: '' })
      toast.success(t('password_changed'))
    } catch (err) {
      setPwError(errorText(t, err))
    } finally {
      setSavingPw(false)
    }
  }

  const logoutAll = async () => {
    if (loggingOut) return
    setLoggingOut(true)
    try {
      await customerRequest('POST', '/customer/logout-all')
    } catch { /* the local sign-out below still happens */ }
    customerLogout('/login')
    navigate('/login', { replace: true })
  }

  if (!customer) return null
  const input = 'w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none transition focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-500/15'

  return (
    <div className="space-y-6 max-w-2xl" data-testid="customer-settings">
      <h1 className="text-2xl font-extrabold text-slate-900">{t('nav_settings')}</h1>

      <Card className="p-5 sm:p-6">
        <h2 className="mb-4 flex items-center gap-2 text-base font-extrabold text-slate-900"><User className="h-4 w-4 text-slate-400" aria-hidden />{t('profile')}</h2>
        <form onSubmit={saveProfile} className="space-y-4">
          {profileError && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">{profileError}</p>}
          <label className="block space-y-1.5">
            <span className="text-sm font-semibold text-slate-700">{t('full_name')}</span>
            <input value={profile.full_name} onChange={(e) => setProfile({ ...profile, full_name: e.target.value })} required maxLength={120} className={input} data-testid="settings-full-name" />
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-semibold text-slate-700">{t('email')}</span>
            <input value={customer.email} readOnly disabled dir="ltr" className={`${input} opacity-70`} />
            <span className="block text-xs text-slate-400">{t('email_readonly')}</span>
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-semibold text-slate-700">{t('phone_optional')}</span>
            <input value={profile.phone} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} type="tel" dir="ltr" className={input} />
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-semibold text-slate-700">{t('language')}</span>
            <select value={profile.preferred_language} onChange={(e) => setProfile({ ...profile, preferred_language: e.target.value as 'ar' | 'en' })} className={input}>
              <option value="ar">العربية</option>
              <option value="en">English</option>
            </select>
          </label>
          <button type="submit" disabled={savingProfile} className="inline-flex items-center gap-2 rounded-xl bg-[#1463ff] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#0f55e0] disabled:opacity-60" data-testid="settings-save-profile">
            {savingProfile && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}{t('save')}
          </button>
        </form>
      </Card>

      <Card className="p-5 sm:p-6">
        <h2 className="mb-4 flex items-center gap-2 text-base font-extrabold text-slate-900"><ShieldCheck className="h-4 w-4 text-slate-400" aria-hidden />{t('change_password')}</h2>
        <form onSubmit={savePassword} className="space-y-4">
          {pwError && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">{pwError}</p>}
          {([['current', 'current_password', 'current-password'], ['next', 'new_password', 'new-password'], ['confirm', 'confirm_password', 'new-password']] as const).map(([k, label, ac]) => (
            <label key={k} className="block space-y-1.5">
              <span className="text-sm font-semibold text-slate-700">{t(label)}</span>
              <input type="password" value={pw[k]} onChange={(e) => setPw({ ...pw, [k]: e.target.value })} autoComplete={ac} required maxLength={128} dir="ltr" className={input} />
            </label>
          ))}
          <p className="text-xs text-slate-400">{t('password_rules')}</p>
          <button type="submit" disabled={savingPw} className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-60">
            {savingPw && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}{t('change_password')}
          </button>
        </form>
      </Card>

      <Card className="p-5 sm:p-6">
        <h2 className="mb-2 flex items-center gap-2 text-base font-extrabold text-slate-900"><LogOut className="h-4 w-4 text-slate-400" aria-hidden />{t('security')}</h2>
        <p className="mb-4 text-sm text-slate-500">{t('logout_all_hint')}</p>
        <button type="button" onClick={logoutAll} disabled={loggingOut} className="inline-flex items-center gap-2 rounded-xl border border-red-200 px-4 py-2.5 text-sm font-bold text-red-600 hover:bg-red-50 disabled:opacity-60" data-testid="settings-logout-all">
          {loggingOut && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}{t('logout_all')}
        </button>
      </Card>
    </div>
  )
}
