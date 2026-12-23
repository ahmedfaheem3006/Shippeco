import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import {
  Activity, AlertCircle, ArrowRight, Ban, CalendarDays, CheckCircle2, ChevronLeft, ChevronRight, Eye, KeyRound, Link2, Link2Off,
  Loader2, Lock, LogOut, Plus, RefreshCw, Search, Shield, ShieldCheck, Unlock, UserCheck, UserCog, UserPlus, Users, X,
} from 'lucide-react'
import { Dialog } from '../components/shared/Dialog'
import { useAuthStore } from '../hooks/useAuthStore'
import { useAsyncResource } from '../hooks/useAsyncResource'
import { can } from '../utils/permissions'
import { ApiError } from '../utils/apiClient'
import {
  userManagementService as svc,
  type AccountFilters, type AccountRow, type AccountsOverview, type ActivityEvent, type CatalogPermission, type CustomerDetails,
  type LinkableClient, type Pagination, type PermissionCatalog, type StaffDetails, type StaffRole,
} from '../services/userManagementService'

/* ─────────────────────────────── helpers ─────────────────────────────── */

const ROLE_AR: Record<string, string> = { admin: 'مدير النظام', manager: 'مدير', accountant: 'محاسب', employee: 'موظف', viewer: 'مشاهد', customer: 'عميل مسجّل' }
const ROLE_CLS: Record<string, string> = {
  admin: 'bg-purple-50 text-purple-700 ring-purple-200 dark:bg-purple-900/20 dark:text-purple-300 dark:ring-purple-800/40',
  manager: 'bg-indigo-50 text-indigo-700 ring-indigo-200 dark:bg-indigo-900/20 dark:text-indigo-300 dark:ring-indigo-800/40',
  accountant: 'bg-teal-50 text-teal-700 ring-teal-200 dark:bg-teal-900/20 dark:text-teal-300 dark:ring-teal-800/40',
  employee: 'bg-sky-50 text-sky-700 ring-sky-200 dark:bg-sky-900/20 dark:text-sky-300 dark:ring-sky-800/40',
  viewer: 'bg-gray-100 text-gray-700 ring-gray-200 dark:bg-slate-700 dark:text-gray-300 dark:ring-slate-600',
  customer: 'bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-900/20 dark:text-amber-300 dark:ring-amber-800/40',
}
const STATUS_AR: Record<string, string> = { active: 'نشط', disabled: 'موقوف', pending: 'بانتظار الموافقة', rejected: 'مرفوض' }
const STATUS_CLS: Record<string, string> = {
  active: 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-900/20 dark:text-emerald-300 dark:ring-emerald-800/40',
  disabled: 'bg-red-50 text-red-700 ring-red-200 dark:bg-red-900/20 dark:text-red-300 dark:ring-red-800/40',
  pending: 'bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-900/20 dark:text-amber-300 dark:ring-amber-800/40',
  rejected: 'bg-gray-100 text-gray-600 ring-gray-200 dark:bg-slate-700 dark:text-gray-300 dark:ring-slate-600',
}
const ACTION_AR: Record<string, string> = {
  login: 'تسجيل دخول موظف', login_failed: 'محاولة دخول فاشلة (موظف)', password_changed: 'غيّر كلمة المرور',
  staff_account_created: 'إنشاء حساب موظف', staff_account_updated: 'تعديل بيانات موظف', staff_role_changed: 'تغيير الدور',
  staff_permissions_changed: 'تعديل الصلاحيات', staff_account_enabled: 'تفعيل الحساب', staff_account_disabled: 'إيقاف الحساب',
  staff_password_reset: 'إعادة تعيين كلمة المرور', staff_sessions_revoked: 'إنهاء الجلسات', staff_account_unlocked: 'فك قفل الحساب',
  staff_account_deleted: 'حذف حساب موظف', approve: 'موافقة على حساب', reject: 'رفض حساب',
  customer_registered: 'تسجيل عميل جديد', customer_login: 'تسجيل دخول عميل', customer_login_failed: 'محاولة دخول فاشلة (عميل)',
  customer_password_reset: 'استعادة كلمة مرور العميل', customer_password_changed: 'غيّر العميل كلمة المرور',
  customer_email_verified: 'تأكيد بريد العميل', customer_profile_updated: 'تعديل بيانات العميل', customer_logout_all: 'خروج العميل من كل الأجهزة',
  customer_account_enabled: 'تفعيل حساب عميل', customer_account_disabled: 'إيقاف حساب عميل',
  customer_client_linked: 'ربط الحساب بسجل عميل', customer_client_unlinked: 'فك ربط سجل العميل', customer_sessions_revoked: 'إنهاء جلسات العميل',
  customer_password_reset_requested: 'طلب استعادة كلمة المرور',
}

const fmtDate = (v: string | null | undefined, withTime = false) => {
  if (!v) return '—'
  const d = new Date(v)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleString('ar-SA-u-ca-gregory', {
    year: 'numeric', month: 'short', day: 'numeric', timeZone: 'Asia/Riyadh',
    ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  })
}
const errMsg = (e: unknown) => (e instanceof Error ? e.message : 'حدث خطأ غير متوقع')
const PASSWORD_RE = /^(?=.*[A-Za-z\u0600-\u06FF])(?=.*\d).{8,128}$/
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function Badge({ cls, children }: { cls: string; children: ReactNode }) {
  return <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ${cls}`}>{children}</span>
}
const panel = 'bg-white dark:bg-slate-800 rounded-2xl border border-gray-200 dark:border-slate-700 shadow-sm'
const inputCls = 'w-full rounded-xl border border-gray-200 dark:border-slate-600 bg-gray-50 dark:bg-slate-900 px-3 py-2 text-sm text-gray-900 dark:text-white outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20'
const btn = 'inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-bold transition disabled:opacity-50 disabled:cursor-not-allowed'

function useDebounced<T>(value: T, ms = 300) {
  const [v, setV] = useState(value)
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t) }, [value, ms])
  return v
}

/* ─────────────────────────────── page ─────────────────────────────── */

type Tab = 'all' | 'staff' | 'customer' | 'roles' | 'activity'

export function UsersManagementPage() {
  const navigate = useNavigate()
  const me = useAuthStore((s) => s.user)
  const canManage = can(me, 'users.manage')
  const [tab, setTab] = useState<Tab>('all')
  const [catalog, setCatalog] = useState<PermissionCatalog | null>(null)
  const [selected, setSelected] = useState<{ type: 'staff' | 'customer'; id: number } | null>(null)
  const [creating, setCreating] = useState(false)
  const [listVersion, setListVersion] = useState(0)

  const overviewRes = useAsyncResource<AccountsOverview>(svc.overview)
  const overview = overviewRes.data
  const overviewError = overviewRes.error ? errMsg(overviewRes.error) : null
  const loadOverview = overviewRes.reload
  useEffect(() => { svc.catalog().then(setCatalog).catch(() => setCatalog(null)) }, [])

  const changed = useCallback(() => {
    setListVersion((v) => v + 1)
    loadOverview()
  }, [loadOverview])

  const tabs: { key: Tab; label: string; icon: typeof Users }[] = [
    { key: 'all', label: 'كل الحسابات', icon: Users },
    { key: 'staff', label: 'الموظفون', icon: UserCog },
    { key: 'customer', label: 'العملاء المسجّلون', icon: UserCheck },
    { key: 'roles', label: 'الأدوار والصلاحيات', icon: Shield },
    { key: 'activity', label: 'نشاط الحسابات', icon: Activity },
  ]

  return (
    <div className="flex flex-col gap-6 p-4 md:p-6" dir="rtl" data-testid="users-management-page">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button type="button" onClick={() => navigate('/settings')} className="rounded-xl p-2 text-gray-500 hover:bg-gray-100 dark:hover:bg-slate-700" aria-label="العودة للإعدادات">
            <ArrowRight size={20} />
          </button>
          <div>
            <p className="text-xs font-bold text-gray-400">الإعدادات</p>
            <h1 className="text-2xl font-extrabold text-gray-900 dark:text-white">إدارة المستخدمين</h1>
          </div>
        </div>
        {canManage && (
          <button type="button" onClick={() => setCreating(true)} className={`${btn} bg-indigo-600 text-white hover:bg-indigo-700 shadow-sm`} data-testid="create-staff-button">
            <UserPlus size={16} /> إنشاء حساب موظف
          </button>
        )}
      </div>

      <SummaryCards overview={overview} error={overviewError} onRetry={loadOverview} />

      <div className="overflow-x-auto">
        <div className="inline-flex min-w-max gap-1 rounded-2xl bg-gray-100 dark:bg-slate-800 p-1" role="tablist">
          {tabs.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              onClick={() => setTab(key)}
              data-testid={`users-tab-${key}`}
              className={`flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition ${tab === key ? 'bg-white dark:bg-slate-700 text-indigo-700 dark:text-white shadow-sm' : 'text-gray-500 hover:text-gray-800 dark:hover:text-gray-200'}`}
            >
              <Icon size={15} /> {label}
            </button>
          ))}
        </div>
      </div>

      {(tab === 'all' || tab === 'staff' || tab === 'customer') && (
        <AccountsList key={tab} type={tab} version={listVersion} onOpen={(type, id) => setSelected({ type, id })} />
      )}
      {tab === 'roles' && <RolesMatrix catalog={catalog} />}
      {tab === 'activity' && <ActivityTab />}

      {selected && (
        <DetailsDialog
          target={selected}
          catalog={catalog}
          canManage={canManage}
          meId={me?.id ? Number(me.id) : undefined}
          meRole={me?.role}
          onClose={() => setSelected(null)}
          onChanged={changed}
        />
      )}
      {creating && catalog && (
        <CreateStaffDialog
          catalog={catalog}
          meRole={me?.role}
          onClose={() => setCreating(false)}
          onCreated={(u) => { setCreating(false); changed(); setSelected({ type: 'staff', id: u.id }) }}
        />
      )}
    </div>
  )
}

/* ───────────────────────────── summary cards ───────────────────────────── */

function SummaryCards({ overview, error, onRetry }: { overview: AccountsOverview | null; error: string | null; onRetry: () => void }) {
  if (error && !overview) {
    return (
      <div className={`${panel} flex items-center justify-between gap-3 p-4 text-sm font-bold text-red-600`} role="alert">
        <span className="flex items-center gap-2"><AlertCircle size={16} /> تعذّر تحميل الإحصاءات: {error}</span>
        <button type="button" onClick={onRetry} className={`${btn} bg-gray-100 dark:bg-slate-700 text-gray-700 dark:text-gray-200`}><RefreshCw size={14} /> إعادة المحاولة</button>
      </div>
    )
  }
  const o = overview
  const cards: { label: string; value: number | undefined; icon: typeof Users; tone: string; hint?: string; testId: string }[] = [
    { label: 'إجمالي الحسابات', value: o?.total_accounts, icon: Users, tone: 'text-indigo-600 bg-indigo-50 dark:bg-indigo-900/20', testId: 'total' },
    { label: 'حسابات العملاء المسجّلة', value: o?.customers.total, icon: UserCheck, tone: 'text-amber-600 bg-amber-50 dark:bg-amber-900/20', hint: o ? `${o.customers.linked} مرتبط بسجل عميل` : undefined, testId: 'customers' },
    { label: 'حسابات الموظفين', value: o?.staff.total, icon: UserCog, tone: 'text-sky-600 bg-sky-50 dark:bg-sky-900/20', testId: 'staff' },
    { label: 'مديرو النظام', value: o?.staff.admins, icon: ShieldCheck, tone: 'text-purple-600 bg-purple-50 dark:bg-purple-900/20', testId: 'admins' },
    { label: 'حسابات نشطة', value: o?.active_accounts, icon: CheckCircle2, tone: 'text-emerald-600 bg-emerald-50 dark:bg-emerald-900/20', testId: 'active' },
    { label: 'حسابات موقوفة', value: o?.disabled_accounts, icon: Ban, tone: 'text-red-600 bg-red-50 dark:bg-red-900/20', hint: o?.staff.pending ? `${o.staff.pending} بانتظار الموافقة` : undefined, testId: 'disabled' },
    { label: 'تسجيلات اليوم', value: o?.customers.new_today, icon: CalendarDays, tone: 'text-teal-600 bg-teal-50 dark:bg-teal-900/20', testId: 'today' },
    { label: 'تسجيلات هذا الأسبوع', value: o?.customers.new_week, icon: CalendarDays, tone: 'text-teal-600 bg-teal-50 dark:bg-teal-900/20', hint: 'من الأحد', testId: 'week' },
    { label: 'تسجيلات هذا الشهر', value: o?.customers.new_month, icon: CalendarDays, tone: 'text-teal-600 bg-teal-50 dark:bg-teal-900/20', testId: 'month' },
    { label: 'سجلات عملاء بلا حساب إلكتروني', value: o?.clients_without_account, icon: Users, tone: 'text-gray-600 bg-gray-100 dark:bg-slate-700', hint: 'عملاء الفواتير غير المسجّلين', testId: 'clients-without' },
  ]
  return (
    <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3" data-testid="users-summary">
      {cards.map((c) => (
        <div key={c.label} className={`${panel} p-4`} data-testid={`users-card-${c.testId}`}>
          <div className="flex items-start justify-between gap-2">
            <p className="text-xs font-bold text-gray-500 dark:text-gray-400 leading-snug">{c.label}</p>
            <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-xl ${c.tone}`}><c.icon size={16} /></span>
          </div>
          {c.value === undefined ? (
            <div className="mt-2 h-7 w-16 animate-pulse rounded-lg bg-gray-100 dark:bg-slate-700" />
          ) : (
            <p className="mt-1 text-2xl font-extrabold text-gray-900 dark:text-white tabular-nums" data-testid={`users-card-${c.testId}-value`}>{c.value.toLocaleString('en-US')}</p>
          )}
          {c.hint && <p className="mt-0.5 text-[11px] text-gray-400">{c.hint}</p>}
        </div>
      ))}
    </div>
  )
}

/* ───────────────────────────── accounts list ───────────────────────────── */

function AccountsList({ type, version, onOpen }: { type: 'all' | 'staff' | 'customer'; version: number; onOpen: (t: 'staff' | 'customer', id: number) => void }) {
  const [q, setQ] = useState('')
  const [role, setRole] = useState('')
  const [status, setStatus] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const dq = useDebounced(q)
  // The page belongs to one set of filters: changing a filter starts at page 1.
  const filterKey = JSON.stringify([dq, role, status, from, to])
  const [pageState, setPageState] = useState({ filterKey, page: 1 })
  const page = pageState.filterKey === filterKey ? pageState.page : 1
  const setPage = (fn: (p: number) => number) => setPageState({ filterKey, page: fn(page) })

  const fetchPage = useCallback(() => svc.list({
    type, q: dq.trim() || undefined, role: role || undefined, status: status || undefined,
    from: from || undefined, to: to || undefined, page, limit: 25,
  } satisfies AccountFilters), [type, dq, role, status, from, to, page])
  // `version` bumps after any change made in the details dialog → re-read.
  const list = useAsyncResource(fetchPage, version)
  const rows: AccountRow[] | null = list.data?.accounts ?? null
  const pagination: Pagination | null = list.data?.pagination ?? null
  const loading = list.loading
  const error = list.error ? errMsg(list.error) : null

  const roleOptions = type === 'customer' ? [] : ['admin', 'manager', 'accountant', 'employee', 'viewer']
  const anyFilter = q || role || status || from || to

  return (
    <div className={`${panel} overflow-hidden`}>
      <div className="flex flex-wrap items-end gap-3 border-b border-gray-100 dark:border-slate-700 p-4">
        <label className="relative flex-1 min-w-[220px]">
          <span className="sr-only">بحث</span>
          <Search size={16} className="pointer-events-none absolute top-1/2 -translate-y-1/2 right-3 text-gray-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث بالاسم أو البريد أو الجوال أو رقم الحساب" className={`${inputCls} pr-9`} data-testid="users-search" />
        </label>
        {type === 'all' && (
          <select value={role} onChange={(e) => setRole(e.target.value)} className={`${inputCls} w-auto`} aria-label="الدور">
            <option value="">كل الأدوار</option>
            <option value="customer">عميل مسجّل</option>
            {roleOptions.map((r) => <option key={r} value={r}>{ROLE_AR[r]}</option>)}
          </select>
        )}
        {type === 'staff' && (
          <select value={role} onChange={(e) => setRole(e.target.value)} className={`${inputCls} w-auto`} aria-label="الدور" data-testid="users-role-filter">
            <option value="">كل الأدوار</option>
            {roleOptions.map((r) => <option key={r} value={r}>{ROLE_AR[r]}</option>)}
          </select>
        )}
        <select value={status} onChange={(e) => setStatus(e.target.value)} className={`${inputCls} w-auto`} aria-label="الحالة" data-testid="users-status-filter">
          <option value="">كل الحالات</option>
          <option value="active">نشط</option>
          <option value="disabled">موقوف</option>
          {type !== 'customer' && <option value="pending">بانتظار الموافقة</option>}
        </select>
        <label className="flex items-center gap-1.5 text-xs font-bold text-gray-500">من
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={`${inputCls} w-auto`} />
        </label>
        <label className="flex items-center gap-1.5 text-xs font-bold text-gray-500">إلى
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className={`${inputCls} w-auto`} />
        </label>
        {anyFilter && (
          <button type="button" onClick={() => { setQ(''); setRole(''); setStatus(''); setFrom(''); setTo('') }} className={`${btn} text-gray-500 hover:bg-gray-100 dark:hover:bg-slate-700`}>
            <X size={14} /> مسح
          </button>
        )}
      </div>

      {error && (
        <div className="flex items-center justify-between gap-3 bg-red-50 dark:bg-red-900/20 px-4 py-3 text-sm font-bold text-red-700 dark:text-red-300" role="alert">
          <span className="flex items-center gap-2"><AlertCircle size={16} /> {error}</span>
          <button type="button" onClick={list.reload} className={`${btn} bg-white dark:bg-slate-800 text-gray-700 dark:text-gray-200`}><RefreshCw size={14} /> إعادة المحاولة</button>
        </div>
      )}

      {loading && !rows ? (
        <div className="space-y-2 p-4" data-testid="users-skeleton">
          {Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-12 animate-pulse rounded-xl bg-gray-100 dark:bg-slate-700" />)}
        </div>
      ) : rows && rows.length === 0 ? (
        <div className="flex flex-col items-center justify-center p-12 text-gray-400" data-testid="users-empty">
          <Users size={36} className="mb-2 opacity-40" />
          <p className="text-sm font-bold">{anyFilter ? 'لا توجد حسابات تطابق البحث' : type === 'customer' ? 'لم يسجّل أي عميل حساباً بعد' : 'لا توجد حسابات'}</p>
        </div>
      ) : rows ? (
        <div className={`relative ${loading ? 'opacity-60' : ''}`}>
          <div className="hidden lg:block overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 dark:bg-slate-900/50 text-xs font-bold text-gray-500 dark:text-gray-400">
                <tr>
                  <th className="px-4 py-3 text-start">الحساب</th>
                  <th className="px-4 py-3 text-start">النوع / الدور</th>
                  <th className="px-4 py-3 text-start">الحالة</th>
                  <th className="px-4 py-3 text-start">تاريخ الإنشاء</th>
                  <th className="px-4 py-3 text-start">آخر دخول</th>
                  <th className="px-4 py-3 text-start">تفاصيل</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-slate-700">
                {rows.map((r) => (
                  <tr key={`${r.account_type}-${r.id}`} className="hover:bg-gray-50/60 dark:hover:bg-slate-700/30" data-testid={`account-row-${r.account_type}-${r.id}`}>
                    <td className="px-4 py-3">
                      <p className="font-bold text-gray-900 dark:text-white">{r.full_name}</p>
                      <p className="text-xs text-gray-500" dir="ltr" style={{ textAlign: 'right' }}>{r.email}{r.phone ? ` · ${r.phone}` : ''}</p>
                    </td>
                    <td className="px-4 py-3"><Badge cls={ROLE_CLS[r.role] || ROLE_CLS.viewer}>{ROLE_AR[r.role] || r.role}</Badge></td>
                    <td className="px-4 py-3"><Badge cls={STATUS_CLS[r.status] || STATUS_CLS.disabled}>{STATUS_AR[r.status] || r.status}</Badge></td>
                    <td className="px-4 py-3 text-gray-600 dark:text-gray-300">{fmtDate(r.created_at)}</td>
                    <td className="px-4 py-3 text-gray-600 dark:text-gray-300">{fmtDate(r.last_login_at, true)}</td>
                    <td className="px-4 py-3 text-xs text-gray-500">
                      {r.account_type === 'customer'
                        ? (r.client_id ? <span className="flex items-center gap-1 text-emerald-700 dark:text-emerald-400"><Link2 size={12} /> {r.client_name}</span> : <span className="text-amber-600">غير مرتبط بسجل عميل</span>)
                        : r.overrides > 0 ? <span className="text-indigo-600">{r.overrides} صلاحية مخصّصة</span> : 'صلاحيات الدور'}
                    </td>
                    <td className="px-4 py-3 text-end">
                      <button type="button" onClick={() => onOpen(r.account_type, r.id)} className={`${btn} text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-900/20`} data-testid={`open-account-${r.account_type}-${r.id}`}>
                        <Eye size={14} /> عرض
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="lg:hidden divide-y divide-gray-100 dark:divide-slate-700">
            {rows.map((r) => (
              <li key={`${r.account_type}-${r.id}`}>
                <button type="button" onClick={() => onOpen(r.account_type, r.id)} className="w-full p-4 text-start space-y-2 hover:bg-gray-50 dark:hover:bg-slate-700/30">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-gray-900 dark:text-white truncate">{r.full_name}</span>
                    <Badge cls={STATUS_CLS[r.status] || STATUS_CLS.disabled}>{STATUS_AR[r.status] || r.status}</Badge>
                  </div>
                  <p className="text-xs text-gray-500 truncate" dir="ltr" style={{ textAlign: 'right' }}>{r.email}</p>
                  <div className="flex items-center justify-between text-xs text-gray-500">
                    <Badge cls={ROLE_CLS[r.role] || ROLE_CLS.viewer}>{ROLE_AR[r.role] || r.role}</Badge>
                    <span>آخر دخول: {fmtDate(r.last_login_at)}</span>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {pagination && pagination.total > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 dark:border-slate-700 px-4 py-3 text-sm">
          <span className="text-gray-500">{pagination.total.toLocaleString('en-US')} حساب</span>
          <div className="flex items-center gap-2">
            <button type="button" disabled={page <= 1 || loading} onClick={() => setPage((p) => p - 1)} className={`${btn} border border-gray-200 dark:border-slate-600`} aria-label="الصفحة السابقة"><ChevronRight size={16} /></button>
            <span className="tabular-nums text-gray-600 dark:text-gray-300" dir="ltr">{pagination.page} / {pagination.pages}</span>
            <button type="button" disabled={page >= pagination.pages || loading} onClick={() => setPage((p) => p + 1)} className={`${btn} border border-gray-200 dark:border-slate-600`} aria-label="الصفحة التالية"><ChevronLeft size={16} /></button>
          </div>
        </div>
      )}
    </div>
  )
}

/* ───────────────────────────── permissions editor ───────────────────────────── */

/** Effective permission set → overrides relative to the role defaults. */
function diffOverrides(catalog: PermissionCatalog, role: StaffRole, effective: Set<string>) {
  const grants: string[] = []
  const revokes: string[] = []
  for (const p of catalog.permissions) {
    if (!p.assignable) continue
    const byRole = p.roles.includes(role)
    if (effective.has(p.key) && !byRole) grants.push(p.key)
    if (!effective.has(p.key) && byRole) revokes.push(p.key)
  }
  return { grants, revokes }
}
const roleDefaults = (catalog: PermissionCatalog, role: StaffRole) => new Set(catalog.permissions.filter((p) => p.assignable && p.roles.includes(role)).map((p) => p.key))

function PermissionEditor({ catalog, role, value, onChange, disabled, grantable }: {
  catalog: PermissionCatalog; role: StaffRole; value: Set<string>; onChange: (s: Set<string>) => void; disabled?: boolean; grantable?: Set<string>
}) {
  const groups = useMemo(() => {
    const m = new Map<string, CatalogPermission[]>()
    for (const p of catalog.permissions) if (p.assignable) m.set(p.group, [...(m.get(p.group) || []), p])
    return [...m.entries()]
  }, [catalog])
  const toggle = (k: string) => {
    const n = new Set(value)
    if (n.has(k)) n.delete(k)
    else n.add(k)
    onChange(n)
  }
  return (
    <div className="space-y-3" data-testid="permission-editor">
      {groups.map(([g, perms]) => (
        <fieldset key={g} className="rounded-xl border border-gray-200 dark:border-slate-700 p-3">
          <legend className="px-1 text-xs font-extrabold text-gray-600 dark:text-gray-300">{catalog.groups[g]?.ar || g}</legend>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {perms.map((p) => {
              const byRole = p.roles.includes(role)
              const on = value.has(p.key)
              const changed = on !== byRole
              const cannotGrant = !!grantable && !on && !grantable.has(p.key)
              return (
                <label key={p.key} className={`flex items-start gap-2 rounded-lg px-2 py-1.5 text-sm ${changed ? 'bg-indigo-50 dark:bg-indigo-900/20' : ''} ${disabled || cannotGrant ? 'opacity-60' : 'cursor-pointer hover:bg-gray-50 dark:hover:bg-slate-700/40'}`}>
                  <input type="checkbox" checked={on} disabled={disabled || cannotGrant} onChange={() => toggle(p.key)} className="mt-0.5 h-4 w-4 accent-indigo-600" data-testid={`perm-${p.key}`} />
                  <span className="leading-snug">
                    <span className="text-gray-800 dark:text-gray-200">{p.ar}</span>
                    {changed && <span className={`ms-1.5 text-[10px] font-bold ${on ? 'text-emerald-600' : 'text-red-600'}`}>{on ? 'ممنوحة إضافياً' : 'مسحوبة من الدور'}</span>}
                    {cannotGrant && <span className="ms-1.5 text-[10px] text-gray-400">لا تملكها</span>}
                  </span>
                </label>
              )
            })}
          </div>
        </fieldset>
      ))}
      <p className="text-[11px] text-gray-400">صلاحيات شحنات DHL وخدمة العملاء تتبع الدور ولا تُسند يدوياً.</p>
    </div>
  )
}

/* ───────────────────────────── create staff ───────────────────────────── */

function CreateStaffDialog({ catalog, meRole, onClose, onCreated }: { catalog: PermissionCatalog; meRole?: string; onClose: () => void; onCreated: (u: StaffDetails) => void }) {
  const myPerms = new Set(useAuthStore.getState().user?.permissions || [])
  const isAdmin = meRole === 'admin'
  const roles = catalog.roles.filter((r) => isAdmin || r.key !== 'admin')
  const [form, setForm] = useState({ full_name: '', email: '', phone: '', role: 'employee' as StaffRole, password: '', active: true })
  const [perms, setPerms] = useState<Set<string>>(() => roleDefaults(catalog, 'employee'))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [showPerms, setShowPerms] = useState(false)

  const setRole = (role: StaffRole) => {
    setForm((f) => ({ ...f, role }))
    setPerms(roleDefaults(catalog, role))
  }
  const problems: string[] = []
  if (form.full_name.trim().length < 2) problems.push('الاسم الكامل مطلوب')
  if (!EMAIL_RE.test(form.email.trim())) problems.push('البريد الإلكتروني غير صالح')
  if (!PASSWORD_RE.test(form.password)) problems.push('كلمة المرور: 8 أحرف على الأقل مع حروف وأرقام')

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    if (problems.length) { setError(problems[0]); return }
    setBusy(true)
    setError(null)
    try {
      const { grants, revokes } = diffOverrides(catalog, form.role, perms)
      const u = await svc.createStaff({ ...form, full_name: form.full_name.trim(), email: form.email.trim(), phone: form.phone.trim() || undefined, grants, revokes })
      toast.success('تم إنشاء حساب الموظف')
      onCreated(u)
    } catch (err) {
      setError(errMsg(err))
      setBusy(false)
    }
  }

  const generate = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'
    const buf = new Uint32Array(14)
    crypto.getRandomValues(buf)
    let p = Array.from(buf, (n) => chars[n % chars.length]).join('')
    if (!/\d/.test(p)) p = p.slice(0, -1) + '7'
    setForm((f) => ({ ...f, password: p }))
  }

  return (
    <Dialog open onRequestClose={() => { if (!busy) onClose() }} labelledBy="create-staff-title" panelClassName="w-full max-w-2xl">
      <form onSubmit={submit} className="flex max-h-[90vh] flex-col bg-white dark:bg-slate-800 rounded-2xl" dir="rtl" data-testid="create-staff-dialog">
        <div className="flex items-center justify-between border-b border-gray-100 dark:border-slate-700 p-5">
          <h2 id="create-staff-title" className="flex items-center gap-2 text-lg font-extrabold text-gray-900 dark:text-white"><UserPlus size={18} /> إنشاء حساب موظف</h2>
          <button type="button" onClick={onClose} disabled={busy} className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 dark:hover:bg-slate-700" aria-label="إغلاق"><X size={18} /></button>
        </div>
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {error && <p role="alert" className="rounded-xl bg-red-50 dark:bg-red-900/20 px-3 py-2 text-sm font-bold text-red-700 dark:text-red-300" data-testid="create-staff-error">{error}</p>}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1"><span className="text-xs font-bold text-gray-600 dark:text-gray-300">الاسم الكامل *</span>
              <input value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} className={inputCls} required maxLength={200} data-testid="staff-full-name" /></label>
            <label className="space-y-1"><span className="text-xs font-bold text-gray-600 dark:text-gray-300">البريد الإلكتروني (اسم الدخول) *</span>
              <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className={inputCls} dir="ltr" required data-testid="staff-email" /></label>
            <label className="space-y-1"><span className="text-xs font-bold text-gray-600 dark:text-gray-300">رقم الجوال</span>
              <input type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className={inputCls} dir="ltr" maxLength={20} /></label>
            <label className="space-y-1"><span className="text-xs font-bold text-gray-600 dark:text-gray-300">الدور *</span>
              <select value={form.role} onChange={(e) => setRole(e.target.value as StaffRole)} className={inputCls} data-testid="staff-role">
                {roles.map((r) => <option key={r.key} value={r.key}>{r.ar}</option>)}
              </select></label>
            <label className="space-y-1 sm:col-span-2"><span className="text-xs font-bold text-gray-600 dark:text-gray-300">كلمة المرور المبدئية *</span>
              <div className="flex gap-2">
                <input type="text" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className={`${inputCls} font-mono`} dir="ltr" autoComplete="new-password" required maxLength={128} data-testid="staff-password" />
                <button type="button" onClick={generate} className={`${btn} shrink-0 bg-gray-100 dark:bg-slate-700 text-gray-700 dark:text-gray-200`}><KeyRound size={14} /> توليد</button>
              </div>
              <span className="block text-[11px] text-gray-400">سلّمها للموظف بطريقة آمنة، ويمكنه تغييرها بعد الدخول. لا يمكن عرضها لاحقاً.</span>
            </label>
            <label className="flex items-center gap-2 text-sm font-bold text-gray-700 dark:text-gray-200 sm:col-span-2">
              <input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} className="h-4 w-4 accent-indigo-600" /> الحساب نشط فور إنشائه
            </label>
          </div>
          <div>
            <button type="button" onClick={() => setShowPerms((s) => !s)} className="text-sm font-bold text-indigo-600 hover:text-indigo-700" data-testid="toggle-create-perms">
              {showPerms ? 'إخفاء تخصيص الصلاحيات' : 'تخصيص الصلاحيات (اختياري)'}
            </button>
            {showPerms && (
              <div className="mt-3">
                <PermissionEditor catalog={catalog} role={form.role} value={perms} onChange={setPerms} grantable={isAdmin ? undefined : myPerms} />
              </div>
            )}
          </div>
        </div>
        <div className="flex justify-end gap-2 border-t border-gray-100 dark:border-slate-700 p-4">
          <button type="button" onClick={onClose} disabled={busy} className={`${btn} text-gray-600 hover:bg-gray-100 dark:hover:bg-slate-700`}>إلغاء</button>
          <button type="submit" disabled={busy} className={`${btn} bg-indigo-600 text-white hover:bg-indigo-700`} data-testid="create-staff-submit">
            {busy ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />} إنشاء الحساب
          </button>
        </div>
      </form>
    </Dialog>
  )
}

/* ───────────────────────────── details dialog ───────────────────────────── */

function DetailsDialog({ target, catalog, canManage, meId, meRole, onClose, onChanged }: {
  target: { type: 'staff' | 'customer'; id: number }; catalog: PermissionCatalog | null; canManage: boolean; meId?: number; meRole?: string
  onClose: () => void; onChanged: () => void
}) {
  const [busy, setBusy] = useState<string | null>(null)

  const fetchDetails = useCallback(
    (): Promise<StaffDetails | CustomerDetails> => (target.type === 'staff' ? svc.staff(target.id) : svc.customer(target.id)),
    [target],
  )
  const details = useAsyncResource(fetchDetails)
  const { data, setData, reload: load } = details
  const error = details.error ? errMsg(details.error) : null

  const run = async <T,>(key: string, fn: () => Promise<T>, success: string, apply?: (r: T) => void) => {
    if (busy) return
    setBusy(key)
    try {
      const r = await fn()
      if (apply) apply(r)
      else load()
      toast.success(success)
      onChanged()
    } catch (e) {
      toast.error(errMsg(e))
    } finally {
      setBusy(null)
    }
  }

  return (
    <Dialog open onRequestClose={() => { if (!busy) onClose() }} labelledBy="account-details-title" panelClassName="w-full max-w-3xl">
      <div className="flex max-h-[90vh] flex-col bg-white dark:bg-slate-800 rounded-2xl" dir="rtl" data-testid="account-details-dialog">
        <div className="flex items-center justify-between border-b border-gray-100 dark:border-slate-700 p-5">
          <h2 id="account-details-title" className="text-lg font-extrabold text-gray-900 dark:text-white">{target.type === 'staff' ? 'حساب موظف' : 'حساب عميل'}</h2>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 dark:hover:bg-slate-700" aria-label="إغلاق"><X size={18} /></button>
        </div>
        <div className="flex-1 overflow-y-auto p-5">
          {error ? (
            <div className="text-center space-y-3" role="alert">
              <AlertCircle className="mx-auto text-red-500" size={28} />
              <p className="text-sm font-bold text-red-600">{error}</p>
              <button type="button" onClick={load} className={`${btn} bg-gray-100 dark:bg-slate-700`}><RefreshCw size={14} /> إعادة المحاولة</button>
            </div>
          ) : !data ? (
            <div className="flex justify-center p-10"><Loader2 className="animate-spin text-gray-400" size={26} /></div>
          ) : data.account_type === 'staff' ? (
            <StaffPanel u={data} catalog={catalog} canManage={canManage} isSelf={meId === data.id} meRole={meRole} busy={busy} run={run} setData={setData} />
          ) : (
            <CustomerPanel c={data} canManage={canManage} busy={busy} run={run} setData={setData} />
          )}
        </div>
      </div>
    </Dialog>
  )
}

type Runner = <T>(key: string, fn: () => Promise<T>, success: string, apply?: (r: T) => void) => Promise<void>

function InfoGrid({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-sm">
      {items.map(([k, v]) => (
        <div key={k} className="flex justify-between gap-3 border-b border-dashed border-gray-100 dark:border-slate-700 py-1.5">
          <dt className="text-gray-500 dark:text-gray-400">{k}</dt>
          <dd className="font-semibold text-gray-900 dark:text-white text-end break-all">{v}</dd>
        </div>
      ))}
    </dl>
  )
}

function ActivityList({ events }: { events: ActivityEvent[] }) {
  if (!events.length) return <p className="text-sm text-gray-400">لا يوجد نشاط مسجّل.</p>
  return (
    <ul className="space-y-1.5">
      {events.map((e) => (
        <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-gray-50 dark:bg-slate-900/40 px-3 py-2 text-xs">
          <span className="font-bold text-gray-800 dark:text-gray-200">{ACTION_AR[e.action] || e.action}</span>
          <span className="text-gray-500">{e.actor_email || '—'} · {fmtDate(e.created_at, true)}{e.ip_address ? ` · ${e.ip_address}` : ''}</span>
        </li>
      ))}
    </ul>
  )
}

function Section({ title, icon: Icon, children }: { title: string; icon: typeof Users; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h3 className="flex items-center gap-2 text-sm font-extrabold text-gray-700 dark:text-gray-200"><Icon size={15} className="text-gray-400" /> {title}</h3>
      {children}
    </section>
  )
}

function StaffPanel({ u, catalog, canManage, isSelf, meRole, busy, run, setData }: {
  u: StaffDetails; catalog: PermissionCatalog | null; canManage: boolean; isSelf: boolean; meRole?: string; busy: string | null; run: Runner
  setData: (d: StaffDetails) => void
}) {
  const isAdminActor = meRole === 'admin'
  const locked = u.role === 'admin' && !isAdminActor
  const editable = canManage && !isSelf && !locked
  const [profile, setProfile] = useState({ full_name: u.full_name, email: u.email, phone: u.phone || '' })
  const [role, setRole] = useState<StaffRole>(u.role)
  const [perms, setPerms] = useState<Set<string>>(() => new Set(u.permissions))
  const [newPassword, setNewPassword] = useState('')
  const myPerms = new Set(useAuthStore.getState().user?.permissions || [])

  const [shown, setShown] = useState(u)
  if (shown !== u) {
    // The server returned a new version of the account: show it in the form.
    setShown(u)
    setProfile({ full_name: u.full_name, email: u.email, phone: u.phone || '' })
    setRole(u.role)
    setPerms(new Set(u.permissions))
  }

  const permsDirty = catalog ? (() => {
    const d = diffOverrides(catalog, u.role, perms)
    const cur = new Set(u.overrides.map((o) => `${o.effect}:${o.permission}`))
    const next = new Set([...d.grants.map((g) => `grant:${g}`), ...d.revokes.map((r) => `revoke:${r}`)])
    return cur.size !== next.size || [...next].some((x) => !cur.has(x))
  })() : false
  // Time of the last load of this account, captured once (not read during render).
  const [loadedAt] = useState(() => Date.now())
  const isLocked = !!u.locked_until && new Date(u.locked_until).getTime() > loadedAt
  const statusKey = u.status === 'approved' ? (u.is_active ? 'active' : 'disabled') : u.status

  return (
    <div className="space-y-6" data-testid={`staff-panel-${u.id}`}>
      <div className="flex flex-wrap items-center gap-3">
        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-indigo-100 dark:bg-indigo-900/30 text-lg font-extrabold text-indigo-700 dark:text-indigo-300">{u.full_name.trim()[0] || '?'}</span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-lg font-extrabold text-gray-900 dark:text-white">{u.full_name}</p>
          <p className="truncate text-sm text-gray-500" dir="ltr" style={{ textAlign: 'right' }}>{u.email}</p>
        </div>
        <Badge cls={ROLE_CLS[u.role]}>{ROLE_AR[u.role]}</Badge>
        <Badge cls={STATUS_CLS[statusKey] || STATUS_CLS.disabled}>{STATUS_AR[statusKey] || statusKey}</Badge>
        {isLocked && <Badge cls={STATUS_CLS.disabled}><Lock size={11} /> مقفل مؤقتاً</Badge>}
      </div>

      {isSelf && <p className="rounded-xl bg-amber-50 dark:bg-amber-900/20 px-3 py-2 text-xs font-bold text-amber-700 dark:text-amber-300">هذا حسابك — لا يمكنك تغيير دورك أو صلاحياتك أو إيقاف حسابك بنفسك.</p>}
      {locked && <p className="rounded-xl bg-purple-50 dark:bg-purple-900/20 px-3 py-2 text-xs font-bold text-purple-700 dark:text-purple-300">حساب مدير نظام — يعدّله مدير نظام فقط.</p>}

      <InfoGrid items={[
        ['رقم الحساب', <span dir="ltr">#{u.id}</span>],
        ['الجوال', u.phone || '—'],
        ['تاريخ الإنشاء', fmtDate(u.created_at, true)],
        ['أنشأه', u.created_by_email || '—'],
        ['آخر دخول ناجح', fmtDate(u.last_login, true)],
        ['آخر تغيير لكلمة المرور', fmtDate(u.password_changed_at, true)],
        ['محاولات فاشلة متتالية', String(u.failed_login_count ?? 0)],
      ]} />

      {canManage && (
        <Section title="الإجراءات" icon={UserCog}>
          <div className="flex flex-wrap gap-2">
            {u.status === 'pending' && editable && (
              <button type="button" disabled={!!busy} onClick={() => run('approve', () => svc.approve(u.id), 'تمت الموافقة على الحساب')} className={`${btn} bg-emerald-600 text-white hover:bg-emerald-700`}>
                <CheckCircle2 size={14} /> موافقة
              </button>
            )}
            {u.status === 'approved' && editable && (u.is_active ? (
              <button type="button" disabled={!!busy} onClick={() => { if (window.confirm(`إيقاف حساب ${u.full_name}؟ سيتم إنهاء جلساته فوراً.`)) void run('deactivate', () => svc.deactivate(u.id), 'تم إيقاف الحساب', setData) }} className={`${btn} bg-red-50 text-red-700 hover:bg-red-100 dark:bg-red-900/20 dark:text-red-300`} data-testid="staff-deactivate">
                {busy === 'deactivate' ? <Loader2 size={14} className="animate-spin" /> : <Ban size={14} />} إيقاف الحساب
              </button>
            ) : (
              <button type="button" disabled={!!busy} onClick={() => run('activate', () => svc.activate(u.id), 'تم تفعيل الحساب', setData)} className={`${btn} bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-900/20 dark:text-emerald-300`} data-testid="staff-activate">
                {busy === 'activate' ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />} تفعيل الحساب
              </button>
            ))}
            {editable && (
              <button type="button" disabled={!!busy} onClick={() => { if (window.confirm('إنهاء كل جلسات هذا الموظف؟ سيُطلب منه تسجيل الدخول من جديد.')) void run('revoke', () => svc.revokeSessions(u.id), 'تم إنهاء كل الجلسات') }} className={`${btn} bg-gray-100 dark:bg-slate-700 text-gray-700 dark:text-gray-200`} data-testid="staff-revoke-sessions">
                <LogOut size={14} /> إنهاء الجلسات
              </button>
            )}
            {isLocked && !locked && (
              <button type="button" disabled={!!busy} onClick={() => run('unlock', () => svc.unlock(u.id), 'تم فك القفل', setData)} className={`${btn} bg-gray-100 dark:bg-slate-700 text-gray-700 dark:text-gray-200`}>
                <Unlock size={14} /> فك القفل
              </button>
            )}
          </div>
        </Section>
      )}

      {editable && (
        <Section title="البيانات الأساسية" icon={UserCheck}>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input value={profile.full_name} onChange={(e) => setProfile({ ...profile, full_name: e.target.value })} className={inputCls} aria-label="الاسم" />
            <input value={profile.email} onChange={(e) => setProfile({ ...profile, email: e.target.value })} className={inputCls} dir="ltr" aria-label="البريد" />
            <input value={profile.phone} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} className={inputCls} dir="ltr" aria-label="الجوال" placeholder="الجوال" />
          </div>
          <button
            type="button"
            disabled={!!busy || (profile.full_name === u.full_name && profile.email === u.email && profile.phone === (u.phone || ''))}
            onClick={() => run('profile', () => svc.updateStaff(u.id, { full_name: profile.full_name.trim(), email: profile.email.trim(), phone: profile.phone.trim() }), 'تم حفظ البيانات', setData)}
            className={`${btn} bg-indigo-600 text-white hover:bg-indigo-700`}
          >
            {busy === 'profile' && <Loader2 size={14} className="animate-spin" />} حفظ البيانات
          </button>
        </Section>
      )}

      {editable && (
        <Section title="الدور" icon={Shield}>
          <div className="flex flex-wrap gap-2">
            <select value={role} onChange={(e) => setRole(e.target.value as StaffRole)} className={`${inputCls} w-auto`} data-testid="staff-change-role">
              {(catalog?.roles || []).filter((r) => isAdminActor || r.key !== 'admin').map((r) => <option key={r.key} value={r.key}>{r.ar}</option>)}
            </select>
            <button
              type="button"
              disabled={!!busy || role === u.role}
              onClick={() => { if (window.confirm(`تغيير الدور إلى «${ROLE_AR[role]}»؟ تُطبَّق صلاحيات الدور الجديد فوراً.`)) void run('role', () => svc.changeRole(u.id, role), 'تم تغيير الدور', setData) }}
              className={`${btn} bg-indigo-600 text-white hover:bg-indigo-700`}
              data-testid="staff-change-role-save"
            >
              {busy === 'role' && <Loader2 size={14} className="animate-spin" />} حفظ الدور
            </button>
          </div>
        </Section>
      )}

      {catalog && (
        <Section title={editable ? 'الصلاحيات' : 'الصلاحيات الفعلية'} icon={ShieldCheck}>
          <PermissionEditor catalog={catalog} role={u.role} value={perms} onChange={setPerms} disabled={!editable} grantable={isAdminActor ? undefined : myPerms} />
          {editable && (
            <div className="flex gap-2">
              <button
                type="button"
                disabled={!!busy || !permsDirty}
                onClick={() => { const d = diffOverrides(catalog, u.role, perms); void run('perms', () => svc.setPermissions(u.id, d.grants, d.revokes), 'تم حفظ الصلاحيات — تُطبَّق فوراً', setData) }}
                className={`${btn} bg-indigo-600 text-white hover:bg-indigo-700`}
                data-testid="staff-save-permissions"
              >
                {busy === 'perms' && <Loader2 size={14} className="animate-spin" />} حفظ الصلاحيات
              </button>
              <button type="button" disabled={!!busy} onClick={() => setPerms(roleDefaults(catalog, u.role))} className={`${btn} text-gray-600 hover:bg-gray-100 dark:hover:bg-slate-700`}>استعادة صلاحيات الدور</button>
            </div>
          )}
        </Section>
      )}

      {editable && (
        <Section title="إعادة تعيين كلمة المرور" icon={KeyRound}>
          <div className="flex flex-wrap gap-2">
            <input type="text" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="كلمة مرور جديدة" className={`${inputCls} max-w-xs font-mono`} dir="ltr" autoComplete="new-password" data-testid="staff-new-password" />
            <button
              type="button"
              disabled={!!busy || !PASSWORD_RE.test(newPassword)}
              onClick={() => run('reset', () => svc.resetPassword(u.id, newPassword), 'تم تعيين كلمة المرور وإنهاء جلسات الموظف', () => setNewPassword(''))}
              className={`${btn} bg-gray-900 text-white hover:bg-gray-800 dark:bg-slate-600`}
              data-testid="staff-reset-password"
            >
              {busy === 'reset' && <Loader2 size={14} className="animate-spin" />} تعيين
            </button>
          </div>
          <p className="text-[11px] text-gray-400">8 أحرف على الأقل مع حروف وأرقام. تُنهى كل جلسات الموظف فوراً، ولا تُعرض كلمات المرور الحالية أبداً.</p>
        </Section>
      )}

      <Section title="آخر النشاط" icon={Activity}>
        <ActivityList events={u.activity} />
      </Section>
    </div>
  )
}

function CustomerPanel({ c, canManage, busy, run, setData }: { c: CustomerDetails; canManage: boolean; busy: string | null; run: Runner; setData: (d: CustomerDetails) => void }) {
  const [search, setSearch] = useState('')
  const [note, setNote] = useState('')
  const ds = useDebounced(search, 350)

  const query = canManage && ds.trim().length >= 2 ? ds.trim() : null
  const searchFetcher = useMemo(() => (query ? () => svc.linkableClients(query) : null), [query])
  const search_ = useAsyncResource<LinkableClient[]>(searchFetcher)
  const searching = search_.loading
  const results: LinkableClient[] | null = !query ? null : search_.error ? [] : search_.data

  return (
    <div className="space-y-6" data-testid={`customer-panel-${c.id}`}>
      <div className="flex flex-wrap items-center gap-3">
        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-amber-100 dark:bg-amber-900/30 text-lg font-extrabold text-amber-700 dark:text-amber-300">{c.full_name.trim()[0] || '?'}</span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-lg font-extrabold text-gray-900 dark:text-white">{c.full_name}</p>
          <p className="truncate text-sm text-gray-500" dir="ltr" style={{ textAlign: 'right' }}>{c.email}</p>
        </div>
        <Badge cls={ROLE_CLS.customer}>عميل مسجّل</Badge>
        <Badge cls={STATUS_CLS[c.status]}>{STATUS_AR[c.status]}</Badge>
      </div>

      <InfoGrid items={[
        ['رقم الحساب', <span dir="ltr">#{c.id}</span>],
        ['الجوال', c.phone || '—'],
        ['البريد مؤكَّد', c.email_verified_at ? `نعم — ${fmtDate(c.email_verified_at)}` : 'لا'],
        ['لغة الرسائل', c.preferred_language === 'en' ? 'English' : 'العربية'],
        ['تاريخ التسجيل', fmtDate(c.created_at, true)],
        ['آخر دخول', fmtDate(c.last_login_at, true)],
        ['سجل العميل المرتبط', c.client_id ? `${c.client_name} (#${c.client_id})` : 'غير مرتبط'],
        ['ربطه', c.linked_by_email ? `${c.linked_by_email} — ${fmtDate(c.linked_at)}` : '—'],
      ]} />

      {canManage && (
        <Section title="الإجراءات" icon={UserCog}>
          <div className="flex flex-wrap gap-2">
            {c.status === 'active' ? (
              <button type="button" disabled={!!busy} onClick={() => { if (window.confirm('إيقاف حساب هذا العميل؟ سيُسجَّل خروجه فوراً.')) void run('cstatus', () => svc.setCustomerStatus(c.id, 'disabled'), 'تم إيقاف حساب العميل', setData) }} className={`${btn} bg-red-50 text-red-700 hover:bg-red-100 dark:bg-red-900/20 dark:text-red-300`} data-testid="customer-disable">
                <Ban size={14} /> إيقاف الحساب
              </button>
            ) : (
              <button type="button" disabled={!!busy} onClick={() => run('cstatus', () => svc.setCustomerStatus(c.id, 'active'), 'تم تفعيل حساب العميل', setData)} className={`${btn} bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-900/20 dark:text-emerald-300`} data-testid="customer-enable">
                <CheckCircle2 size={14} /> تفعيل الحساب
              </button>
            )}
            <button type="button" disabled={!!busy} onClick={() => run('crevoke', () => svc.revokeCustomerSessions(c.id), 'تم إنهاء جلسات العميل')} className={`${btn} bg-gray-100 dark:bg-slate-700 text-gray-700 dark:text-gray-200`}>
              <LogOut size={14} /> إنهاء الجلسات
            </button>
            {c.client_id && (
              <button type="button" disabled={!!busy} onClick={() => { if (window.confirm('فك ربط الحساب بسجل العميل؟ لن يرى العميل فواتيره بعد ذلك.')) void run('unlink', () => svc.unlinkCustomer(c.id), 'تم فك الربط', setData) }} className={`${btn} bg-gray-100 dark:bg-slate-700 text-gray-700 dark:text-gray-200`} data-testid="customer-unlink">
                <Link2Off size={14} /> فك الربط
              </button>
            )}
          </div>
        </Section>
      )}

      {canManage && (
        <Section title={c.client_id ? 'تغيير سجل العميل المرتبط' : 'ربط الحساب بسجل عميل'} icon={Link2}>
          <p className="rounded-xl bg-amber-50 dark:bg-amber-900/20 px-3 py-2 text-xs font-bold text-amber-800 dark:text-amber-300">
            اربط فقط بعد التحقق من هوية صاحب الحساب (مثلاً بالتواصل معه من رقم الجوال المسجّل في سجل العميل). لا يتم أي ربط تلقائياً بالاسم أو الجوال أو البريد.
          </p>
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="ابحث عن سجل عميل بالاسم أو الجوال أو الرقم" className={inputCls} data-testid="link-client-search" />
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="ملاحظة التحقق (اختياري) — مثال: تم التأكد هاتفياً" className={inputCls} maxLength={300} />
          {searching && <Loader2 size={16} className="animate-spin text-gray-400" />}
          {results && (results.length ? (
            <ul className="divide-y divide-gray-100 dark:divide-slate-700 rounded-xl border border-gray-200 dark:border-slate-700">
              {results.map((r) => {
                const takenByOther = r.linked_account_id != null && r.linked_account_id !== c.id
                return (
                  <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                    <span>
                      <b className="text-gray-900 dark:text-white">{r.name}</b> <span className="text-xs text-gray-500">#{r.id} · {r.phone || '—'} · {r.invoices} فاتورة</span>
                      {takenByOther && <span className="ms-2 text-xs font-bold text-red-600">مرتبط بحساب آخر</span>}
                    </span>
                    <button
                      type="button"
                      disabled={!!busy || takenByOther || r.id === c.client_id}
                      onClick={() => { if (window.confirm(`ربط حساب ${c.full_name} بسجل العميل «${r.name}»؟ سيرى فواتيره وشحناته ومدفوعاته.`)) void run('link', () => svc.linkCustomer(c.id, r.id, note.trim()), 'تم ربط الحساب بسجل العميل', setData) }}
                      className={`${btn} bg-indigo-600 text-white hover:bg-indigo-700 py-1.5`}
                      data-testid={`link-client-${r.id}`}
                    >
                      <Link2 size={13} /> ربط
                    </button>
                  </li>
                )
              })}
            </ul>
          ) : <p className="text-sm text-gray-400">لا توجد نتائج.</p>)}
        </Section>
      )}

      <Section title="آخر النشاط" icon={Activity}>
        <ActivityList events={c.activity} />
      </Section>
    </div>
  )
}

/* ───────────────────────────── roles matrix ───────────────────────────── */

function RolesMatrix({ catalog }: { catalog: PermissionCatalog | null }) {
  if (!catalog) return <div className={`${panel} flex justify-center p-10`}><Loader2 className="animate-spin text-gray-400" /></div>
  const groups = new Map<string, CatalogPermission[]>()
  for (const p of catalog.permissions) groups.set(p.group, [...(groups.get(p.group) || []), p])
  return (
    <div className={`${panel} overflow-x-auto`} data-testid="roles-matrix">
      <table className="w-full text-sm">
        <thead className="sticky top-0 bg-gray-50 dark:bg-slate-900 text-xs font-bold text-gray-500 dark:text-gray-400">
          <tr>
            <th className="px-4 py-3 text-start">الصلاحية</th>
            {catalog.roles.map((r) => <th key={r.key} className="px-3 py-3 text-center whitespace-nowrap">{r.ar}</th>)}
          </tr>
        </thead>
        <tbody>
          {[...groups.entries()].map(([g, perms]) => (
            <FragmentRows key={g} title={catalog.groups[g]?.ar || g} span={catalog.roles.length + 1}>
              {perms.map((p) => (
                <tr key={p.key} className="border-t border-gray-100 dark:border-slate-700">
                  <td className="px-4 py-2 text-gray-800 dark:text-gray-200">
                    {p.ar}
                    {!p.assignable && <span className="ms-1.5 text-[10px] text-gray-400">(حسب الدور)</span>}
                    <span className="block text-[10px] text-gray-400" dir="ltr" style={{ textAlign: 'right' }}>{p.key}</span>
                  </td>
                  {catalog.roles.map((r) => (
                    <td key={r.key} className="px-3 py-2 text-center">
                      {p.roles.includes(r.key) ? <CheckCircle2 size={16} className="inline text-emerald-500" aria-label="نعم" /> : <span className="text-gray-300 dark:text-slate-600" aria-label="لا">—</span>}
                    </td>
                  ))}
                </tr>
              ))}
            </FragmentRows>
          ))}
        </tbody>
      </table>
      <p className="border-t border-gray-100 dark:border-slate-700 px-4 py-3 text-xs text-gray-500">
        هذه صلاحيات كل دور افتراضياً. يمكن منح صلاحية إضافية أو سحبها لموظف بعينه من نافذة حسابه، ويتحقق الخادم من كل صلاحية في كل طلب.
      </p>
    </div>
  )
}

function FragmentRows({ title, span, children }: { title: string; span: number; children: ReactNode }) {
  return (
    <>
      <tr className="bg-indigo-50/60 dark:bg-indigo-900/10"><td colSpan={span} className="px-4 py-2 text-xs font-extrabold text-indigo-800 dark:text-indigo-300">{title}</td></tr>
      {children}
    </>
  )
}

/* ───────────────────────────── activity tab ───────────────────────────── */

function ActivityTab() {
  const [type, setType] = useState('all')
  const [page, setPage] = useState(1)

  const fetchActivity = useCallback(() => svc.activity(type, page), [type, page])
  const activity = useAsyncResource<{ events: ActivityEvent[]; pagination: Pagination }>(fetchActivity)
  const { data, loading, reload: load } = activity
  const error = activity.error ? (activity.error instanceof ApiError || activity.error instanceof Error ? activity.error.message : 'تعذّر التحميل') : null

  return (
    <div className={`${panel} overflow-hidden`} data-testid="accounts-activity">
      <div className="flex flex-wrap items-center gap-2 border-b border-gray-100 dark:border-slate-700 p-4">
        {[['all', 'الكل'], ['staff', 'الموظفون'], ['customer', 'العملاء'], ['failed', 'محاولات فاشلة']].map(([k, l]) => (
          <button key={k} type="button" onClick={() => { setType(k); setPage(1) }} className={`${btn} py-1.5 ${type === k ? 'bg-indigo-600 text-white' : 'bg-gray-100 dark:bg-slate-700 text-gray-600 dark:text-gray-300'}`}>{l}</button>
        ))}
        <button type="button" onClick={load} className={`${btn} ms-auto text-gray-500 hover:bg-gray-100 dark:hover:bg-slate-700`} aria-label="تحديث"><RefreshCw size={14} className={loading ? 'animate-spin' : ''} /></button>
      </div>
      {error ? (
        <p className="p-6 text-center text-sm font-bold text-red-600" role="alert">{error}</p>
      ) : !data ? (
        <div className="space-y-2 p-4">{Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-10 animate-pulse rounded-xl bg-gray-100 dark:bg-slate-700" />)}</div>
      ) : data.events.length === 0 ? (
        <p className="p-10 text-center text-sm text-gray-400">لا يوجد نشاط.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 dark:bg-slate-900/50 text-xs font-bold text-gray-500">
              <tr>
                <th className="px-4 py-3 text-start">الحدث</th>
                <th className="px-4 py-3 text-start">الحساب المعني</th>
                <th className="px-4 py-3 text-start">المنفّذ</th>
                <th className="px-4 py-3 text-start">الوقت</th>
                <th className="px-4 py-3 text-start">IP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-slate-700">
              {data.events.map((e) => (
                <tr key={e.id}>
                  <td className="px-4 py-2.5 font-bold text-gray-800 dark:text-gray-200">{ACTION_AR[e.action] || e.action}</td>
                  <td className="px-4 py-2.5 text-gray-600 dark:text-gray-300">{e.target_name || e.target_email || '—'}</td>
                  <td className="px-4 py-2.5 text-xs text-gray-500" dir="ltr" style={{ textAlign: 'right' }}>{e.actor_email || '—'}</td>
                  <td className="px-4 py-2.5 text-gray-600 dark:text-gray-300 whitespace-nowrap">{fmtDate(e.created_at, true)}</td>
                  <td className="px-4 py-2.5 text-xs text-gray-400" dir="ltr">{e.ip_address || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {data && data.pagination.pages > 1 && (
        <div className="flex items-center justify-end gap-2 border-t border-gray-100 dark:border-slate-700 px-4 py-3 text-sm">
          <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className={`${btn} border border-gray-200 dark:border-slate-600`}><ChevronRight size={16} /></button>
          <span dir="ltr" className="tabular-nums">{data.pagination.page} / {data.pagination.pages}</span>
          <button type="button" disabled={page >= data.pagination.pages} onClick={() => setPage((p) => p + 1)} className={`${btn} border border-gray-200 dark:border-slate-600`}><ChevronLeft size={16} /></button>
        </div>
      )}
    </div>
  )
}
