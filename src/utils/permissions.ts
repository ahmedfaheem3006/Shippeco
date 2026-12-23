/**
 * Staff permissions in the UI — only to hide what the user cannot do.
 * The Backend checks every permission on its own (services/permissions.ts);
 * this file never grants anything.
 *
 * The server sends the effective list at login and from GET /auth/me
 * (role defaults + per-user grants − revokes). For a session stored before
 * permissions existed, the same role defaults as the Backend are used until
 * /auth/me refreshes it.
 */
import type { SessionUser } from './models'

type Role = 'admin' | 'manager' | 'accountant' | 'employee' | 'viewer'
const ALL: Role[] = ['admin', 'manager', 'accountant', 'employee', 'viewer']
const NOT_VIEWER: Role[] = ['admin', 'manager', 'accountant', 'employee']
const FINANCE: Role[] = ['admin', 'accountant']
const FINANCE_OPS: Role[] = ['admin', 'accountant', 'employee']
const FINANCE_MGMT: Role[] = ['admin', 'manager', 'accountant']

/** Same role defaults as Backend/src/services/permissions.ts (keep in sync). */
export const ROLE_DEFAULTS: Record<string, Role[]> = {
  'dashboard.view': ALL,
  'clients.view': ALL,
  'clients.create': FINANCE,
  'clients.update': FINANCE,
  'clients.delete': FINANCE,
  'invoices.view': ALL,
  'invoices.create': NOT_VIEWER,
  'invoices.assign': NOT_VIEWER,
  'invoices.update': FINANCE_OPS,
  'invoices.delete': FINANCE,
  'invoices.manage': FINANCE,
  'payments.record': FINANCE_OPS,
  'payments.approve': FINANCE,
  'payments.reverse': FINANCE,
  'payments.receipts': FINANCE_OPS,
  'payments.receipts_review': FINANCE,
  'payments.receipt_emails': FINANCE,
  'payment_links.view': ALL,
  'payment_links.create': NOT_VIEWER,
  'payment_links.manage': FINANCE,
  'shipment_tracking.view': ALL,
  'shipment_tracking.refresh_all': ['admin', 'manager'],
  'calculator.use': ALL,
  'customs_pdf.generate': NOT_VIEWER,
  'reconciliation.manage': FINANCE,
  'costs.view': FINANCE_MGMT,
  'reports.view': FINANCE_MGMT,
  'profit.view': FINANCE_MGMT,
  'expenses.view': ALL,
  'expenses.create': NOT_VIEWER,
  'expenses.delete': ['admin', 'manager', 'accountant'],
  'collection.update': NOT_VIEWER,
  'collection.notify': ['admin', 'manager', 'accountant'],
  'exports.run': FINANCE_MGMT,
  'notifications.send': NOT_VIEWER,
  'audit.view': ['admin', 'manager'],
  'audit.clear': ['admin'],
  'users.view': ['admin'],
  'users.manage': ['admin'],
  'settings.view': ALL,
  'settings.manage': ['admin'],
  'settings.upsert': FINANCE,
  'templates.manage': FINANCE,
  'quote_requests.manage': ['admin', 'manager'],
}

export type Permission = keyof typeof ROLE_DEFAULTS | `dhl_shipments.${string}` | `support.${string}`

export function permissionsOf(user: Pick<SessionUser, 'role' | 'permissions'> | null | undefined): string[] {
  if (!user) return []
  if (Array.isArray(user.permissions)) return user.permissions
  const role = String(user.role || '').toLowerCase() as Role
  return Object.entries(ROLE_DEFAULTS).filter(([, roles]) => roles.includes(role)).map(([p]) => p)
}

export function can(user: Pick<SessionUser, 'role' | 'permissions'> | null | undefined, p: Permission): boolean {
  return permissionsOf(user).includes(p)
}

export function canAny(user: Pick<SessionUser, 'role' | 'permissions'> | null | undefined, ps: Permission[]): boolean {
  const have = permissionsOf(user)
  return ps.some((p) => have.includes(p))
}

/**
 * A post-login redirect target is only followed when it is an internal ERP
 * path — never another origin ("//evil", "https://…", "/\\evil") and never a
 * public/customer page (no open redirect, no loops back to a login page).
 */
const ERP_PREFIXES = [
  '/dashboard', '/invoices', '/new-invoice', '/reports', '/clients', '/collection-model', '/expenses', '/calculator',
  '/reconcile', '/invoice-template', '/paymob-links', '/settings', '/profit-report', '/audit-log', '/wa-templates',
  '/tasks', '/shipment-tracking', '/create-shipment', '/support', '/quote-requests',
]
export function safeStaffRedirect(next: string | null | undefined, fallback = '/dashboard'): string {
  if (!next || typeof next !== 'string') return fallback
  if (!next.startsWith('/') || next.startsWith('//') || next.includes('\\') || /\p{Cc}/u.test(next)) return fallback
  const path = next.split(/[?#]/)[0]
  return ERP_PREFIXES.some((p) => path === p || path.startsWith(`${p}/`)) ? next : fallback
}

const CUSTOMER_PREFIXES = ['/account']
export function safeCustomerRedirect(next: string | null | undefined, fallback = '/account'): string {
  if (!next || typeof next !== 'string') return fallback
  if (!next.startsWith('/') || next.startsWith('//') || next.includes('\\') || /\p{Cc}/u.test(next)) return fallback
  const path = next.split(/[?#]/)[0]
  return CUSTOMER_PREFIXES.some((p) => path === p || path.startsWith(`${p}/`)) ? next : fallback
}
