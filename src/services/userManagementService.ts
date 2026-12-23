import { api } from '../utils/apiClient'

/** «الإعدادات ← إدارة المستخدمين» — every call is re-authorised by the Backend (users.view / users.manage). */

export type StaffRole = 'admin' | 'manager' | 'accountant' | 'employee' | 'viewer'
export type AccountType = 'staff' | 'customer'

export type AccountsOverview = {
  total_accounts: number
  staff: { total: number; admins: number; employees: number; active: number; disabled: number; pending: number }
  customers: { total: number; active: number; disabled: number; linked: number; verified: number; new_today: number; new_week: number; new_month: number }
  active_accounts: number
  disabled_accounts: number
  clients_without_account: number
  week_starts: string
  timezone: string
}

export type AccountRow = {
  account_type: AccountType
  id: number
  full_name: string
  email: string
  phone: string | null
  role: StaffRole | 'customer'
  status: 'active' | 'disabled' | 'pending' | 'rejected'
  created_at: string
  last_login_at: string | null
  client_id: number | null
  client_name: string | null
  email_verified_at: string | null
  overrides: number
}

export type Pagination = { page: number; limit: number; total: number; pages: number }

export type ActivityEvent = {
  id: number
  action: string
  entity_type?: string
  entity_id?: number | null
  actor_email: string | null
  new_data: Record<string, unknown> | null
  ip_address: string | null
  created_at: string
  target_name?: string | null
  target_email?: string | null
}

export type PermissionOverride = { permission: string; effect: 'grant' | 'revoke' }

export type StaffDetails = {
  account_type: 'staff'
  id: number
  email: string
  full_name: string
  phone: string | null
  role: StaffRole
  status: string
  is_active: boolean
  last_login: string | null
  created_at: string
  failed_login_count: number
  locked_until: string | null
  password_changed_at: string | null
  created_by_email: string | null
  role_permissions: string[]
  overrides: PermissionOverride[]
  permissions: string[]
  all_permissions: string[]
  activity: ActivityEvent[]
}

export type CustomerDetails = {
  account_type: 'customer'
  id: number
  email: string
  full_name: string
  phone: string | null
  status: 'active' | 'disabled'
  email_verified_at: string | null
  preferred_language: 'ar' | 'en'
  client_id: number | null
  client_name: string | null
  client_phone: string | null
  linked_at: string | null
  linked_by_email: string | null
  last_login_at: string | null
  created_at: string
  failed_login_count: number
  locked_until: string | null
  disabled_at: string | null
  activity: ActivityEvent[]
}

export type CatalogPermission = { key: string; group: string; ar: string; en: string; roles: StaffRole[]; assignable: boolean }
export type PermissionCatalog = {
  roles: { key: StaffRole; ar: string; en: string }[]
  groups: Record<string, { ar: string; en: string }>
  permissions: CatalogPermission[]
}

export type LinkableClient = { id: number; name: string; phone: string | null; email: string | null; city: string | null; linked_account_id: number | null; invoices: number }

export type AccountFilters = { type?: 'all' | 'staff' | 'customer'; q?: string; role?: string; status?: string; from?: string; to?: string; page?: number; limit?: number }

function qs(params: Record<string, string | number | undefined>) {
  const u = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '' && v !== 'all') u.set(k, String(v))
  const s = u.toString()
  return s ? `?${s}` : ''
}

export const userManagementService = {
  overview: () => api.get<AccountsOverview>('/users/overview'),
  list: (f: AccountFilters) => api.get<{ accounts: AccountRow[]; pagination: Pagination }>(`/users/accounts${qs({ ...f })}`),
  catalog: () => api.get<PermissionCatalog>('/users/permissions/catalog'),
  activity: (type: string, page: number) => api.get<{ events: ActivityEvent[]; pagination: Pagination }>(`/users/activity${qs({ type, page, limit: 30 })}`),
  staff: (id: number) => api.get<StaffDetails>(`/users/staff/${id}`),
  customer: (id: number) => api.get<CustomerDetails>(`/users/customers/${id}`),

  createStaff: (body: { full_name: string; email: string; phone?: string; role: StaffRole; password: string; active: boolean; grants: string[]; revokes: string[] }) =>
    api.post<StaffDetails>('/users', body),
  updateStaff: (id: number, body: { full_name?: string; email?: string; phone?: string }) => api.put<StaffDetails>(`/users/${id}`, body),
  changeRole: (id: number, role: StaffRole) => api.put<StaffDetails>(`/users/${id}/role`, { role }),
  setPermissions: (id: number, grants: string[], revokes: string[]) => api.put<StaffDetails>(`/users/${id}/permissions`, { grants, revokes }),
  activate: (id: number) => api.put<StaffDetails>(`/users/${id}/activate`, {}),
  deactivate: (id: number) => api.put<StaffDetails>(`/users/${id}/deactivate`, {}),
  approve: (id: number) => api.put(`/users/${id}/approve`, {}),
  resetPassword: (id: number, password: string) => api.post<{ ok: boolean }>(`/users/${id}/reset-password`, { password }),
  revokeSessions: (id: number) => api.post<{ ok: boolean }>(`/users/${id}/revoke-sessions`, {}),
  unlock: (id: number) => api.post<StaffDetails>(`/users/${id}/unlock`, {}),

  setCustomerStatus: (id: number, status: 'active' | 'disabled') => api.put<CustomerDetails>(`/users/customers/${id}/status`, { status }),
  linkCustomer: (id: number, clientId: number, note: string) => api.post<CustomerDetails>(`/users/customers/${id}/link`, { client_id: clientId, note }),
  unlinkCustomer: (id: number) => api.delete<CustomerDetails>(`/users/customers/${id}/link`),
  revokeCustomerSessions: (id: number) => api.post<{ ok: boolean }>(`/users/customers/${id}/revoke-sessions`, {}),
  linkableClients: (q: string) => api.get<LinkableClient[]>(`/users/linkable-clients${qs({ q })}`),
}
