import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const m = vi.hoisted(() => ({
  user: { id: 1, username: 'admin@x.test', role: 'admin', permissions: [] as string[] } as Record<string, unknown>,
  svc: {
    overview: vi.fn(), list: vi.fn(), catalog: vi.fn(), activity: vi.fn(), staff: vi.fn(), customer: vi.fn(),
    createStaff: vi.fn(), setPermissions: vi.fn(), changeRole: vi.fn(), deactivate: vi.fn(), activate: vi.fn(),
    linkableClients: vi.fn(), linkCustomer: vi.fn(),
  },
}))
vi.mock('../services/userManagementService', () => ({ userManagementService: m.svc }))
vi.mock('../hooks/useAuthStore', () => {
  const useAuthStore = (sel: (s: unknown) => unknown) => sel({ user: m.user })
  useAuthStore.getState = () => ({ user: m.user })
  return { useAuthStore }
})
vi.mock('react-hot-toast', () => ({ default: { success: vi.fn(), error: vi.fn() } }))

import { UsersManagementPage } from './UsersManagementPage'

const catalog = {
  roles: [
    { key: 'admin', ar: 'مدير النظام', en: 'Administrator' },
    { key: 'manager', ar: 'مدير', en: 'Manager' },
    { key: 'employee', ar: 'موظف', en: 'Employee' },
  ],
  groups: { invoices: { ar: 'الفواتير', en: 'Invoices' }, finance: { ar: 'المالية والتقارير', en: 'Finance' } },
  permissions: [
    { key: 'invoices.view', group: 'invoices', ar: 'عرض الفواتير', en: '', roles: ['admin', 'manager', 'employee'], assignable: true },
    { key: 'invoices.delete', group: 'invoices', ar: 'حذف الفواتير', en: '', roles: ['admin'], assignable: true },
    { key: 'reports.view', group: 'finance', ar: 'عرض التقارير', en: '', roles: ['admin', 'manager', 'employee'], assignable: true },
  ],
}
const overview = {
  total_accounts: 9, active_accounts: 7, disabled_accounts: 2, clients_without_account: 41, week_starts: 'sunday', timezone: 'Asia/Riyadh',
  staff: { total: 6, admins: 2, employees: 4, active: 5, disabled: 1, pending: 0 },
  customers: { total: 3, active: 2, disabled: 1, linked: 1, verified: 1, new_today: 1, new_week: 2, new_month: 3 },
}
const rows = [
  { account_type: 'staff', id: 5, full_name: 'Omar Staff', email: 'omar@x.test', phone: null, role: 'employee', status: 'active', created_at: '2026-12-01T09:00:00Z', last_login_at: null, client_id: null, client_name: null, email_verified_at: null, overrides: 1 },
  { account_type: 'customer', id: 8, full_name: 'Sara Customer', email: 'sara@c.test', phone: null, role: 'customer', status: 'active', created_at: '2026-12-20T09:00:00Z', last_login_at: null, client_id: null, client_name: null, email_verified_at: null, overrides: 0 },
]

describe('UsersManagementPage', () => {
  beforeEach(() => {
    Object.values(m.svc).forEach((f) => f.mockReset())
    m.user = { id: 1, username: 'admin@x.test', role: 'admin', permissions: ['users.view', 'users.manage', 'invoices.view', 'invoices.delete', 'reports.view'] }
    m.svc.overview.mockResolvedValue(overview)
    m.svc.catalog.mockResolvedValue(catalog)
    m.svc.list.mockResolvedValue({ accounts: rows, pagination: { page: 1, limit: 25, total: 2, pages: 1 } })
    m.svc.activity.mockResolvedValue({ events: [{ id: 1, action: 'customer_registered', actor_email: 'sara@c.test', new_data: null, ip_address: '10.0.0.1', created_at: '2026-12-20T09:00:00Z', target_name: 'Sara Customer' }], pagination: { page: 1, limit: 30, total: 1, pages: 1 } })
  })
  afterEach(cleanup)

  const renderPage = () => render(<MemoryRouter><UsersManagementPage /></MemoryRouter>)

  it('shows the database counts and separates registered customers from client records', async () => {
    renderPage()
    await waitFor(() => expect(screen.getByTestId('users-card-total-value').textContent).toBe('9'))
    expect(screen.getByTestId('users-card-customers-value').textContent).toBe('3')
    expect(screen.getByTestId('users-card-admins-value').textContent).toBe('2')
    expect(screen.getByTestId('users-card-week-value').textContent).toBe('2')
    expect(screen.getByTestId('users-card-clients-without-value').textContent).toBe('41')
    expect(await screen.findByTestId('account-row-customer-8')).toBeTruthy()
    expect(within(screen.getByTestId('account-row-customer-8')).getByText('غير مرتبط بسجل عميل')).toBeTruthy()
  })

  it('search and filters are sent to the server (debounced)', async () => {
    renderPage()
    await screen.findByTestId('account-row-staff-5')
    fireEvent.click(screen.getByTestId('users-tab-staff'))
    await waitFor(() => expect(m.svc.list).toHaveBeenLastCalledWith(expect.objectContaining({ type: 'staff', page: 1 })))
    fireEvent.change(screen.getByTestId('users-search'), { target: { value: 'omar' } })
    fireEvent.change(screen.getByTestId('users-status-filter'), { target: { value: 'disabled' } })
    await waitFor(() => expect(m.svc.list).toHaveBeenLastCalledWith(expect.objectContaining({ type: 'staff', q: 'omar', status: 'disabled' })))
  })

  it('admin creates an employee with a custom permission set (sent as grants / revokes vs the role)', async () => {
    m.svc.createStaff.mockResolvedValue({ id: 12 })
    m.svc.staff.mockResolvedValue({ account_type: 'staff', id: 12, full_name: 'New Emp', email: 'new@x.test', phone: null, role: 'employee', status: 'approved', is_active: true, last_login: null, created_at: '', failed_login_count: 0, locked_until: null, password_changed_at: null, created_by_email: 'admin@x.test', role_permissions: [], overrides: [], permissions: ['invoices.view'], all_permissions: [], activity: [] })
    renderPage()
    fireEvent.click(await screen.findByTestId('create-staff-button'))
    const dlg = await screen.findByTestId('create-staff-dialog')
    fireEvent.change(within(dlg).getByTestId('staff-full-name'), { target: { value: 'New Emp' } })
    fireEvent.change(within(dlg).getByTestId('staff-email'), { target: { value: 'new@x.test' } })
    fireEvent.change(within(dlg).getByTestId('staff-password'), { target: { value: 'Emp-pass-123' } })
    fireEvent.click(within(dlg).getByTestId('toggle-create-perms'))
    fireEvent.click(within(dlg).getByTestId('perm-invoices.delete')) // grant
    fireEvent.click(within(dlg).getByTestId('perm-reports.view')) // revoke
    fireEvent.click(within(dlg).getByTestId('create-staff-submit'))
    await waitFor(() => expect(m.svc.createStaff).toHaveBeenCalledWith(expect.objectContaining({
      full_name: 'New Emp', email: 'new@x.test', role: 'employee', password: 'Emp-pass-123', active: true,
      grants: ['invoices.delete'], revokes: ['reports.view'],
    })))
  })

  it('a weak initial password is refused before any request', async () => {
    renderPage()
    fireEvent.click(await screen.findByTestId('create-staff-button'))
    const dlg = await screen.findByTestId('create-staff-dialog')
    fireEvent.change(within(dlg).getByTestId('staff-full-name'), { target: { value: 'New Emp' } })
    fireEvent.change(within(dlg).getByTestId('staff-email'), { target: { value: 'new@x.test' } })
    fireEvent.change(within(dlg).getByTestId('staff-password'), { target: { value: 'abc' } })
    fireEvent.click(within(dlg).getByTestId('create-staff-submit'))
    expect((await within(dlg).findByTestId('create-staff-error')).textContent).toContain('8 أحرف')
    expect(m.svc.createStaff).not.toHaveBeenCalled()
  })

  it('without users.manage there is no create button (read-only view)', async () => {
    m.user = { id: 2, username: 'viewer@x.test', role: 'manager', permissions: ['users.view'] }
    renderPage()
    await screen.findByTestId('account-row-staff-5')
    expect(screen.queryByTestId('create-staff-button')).toBeNull()
  })

  it('roles matrix and activity tabs render server data', async () => {
    renderPage()
    fireEvent.click(await screen.findByTestId('users-tab-roles'))
    expect(await screen.findByTestId('roles-matrix')).toBeTruthy()
    expect(screen.getByText('حذف الفواتير')).toBeTruthy()
    fireEvent.click(screen.getByTestId('users-tab-activity'))
    expect(await screen.findByText('تسجيل عميل جديد')).toBeTruthy()
  })
})
