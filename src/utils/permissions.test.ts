import { describe, expect, it } from 'vitest'
import { can, canAny, permissionsOf, ROLE_DEFAULTS, safeCustomerRedirect, safeStaffRedirect } from './permissions'
import matrix from './roleMatrix.fixture.json'

describe('staff permissions in the UI', () => {
  it('uses the server-sent effective list when present (grants and revokes included)', () => {
    const u = { role: 'employee' as const, permissions: ['invoices.view', 'reports.view'] }
    expect(can(u, 'invoices.view')).toBe(true)
    expect(can(u, 'dashboard.view')).toBe(false) // revoked by the server even though the role has it
    expect(canAny(u, ['users.view', 'reports.view'])).toBe(true)
  })

  it('falls back to the same role defaults as the Backend for an older stored session', () => {
    expect(can({ role: 'admin' }, 'users.manage')).toBe(true)
    expect(can({ role: 'manager' }, 'users.view')).toBe(false)
    expect(can({ role: 'manager' }, 'audit.view')).toBe(true)
    expect(can({ role: 'viewer' }, 'payment_links.create')).toBe(false)
    expect(can({ role: 'accountant' }, 'reconciliation.manage')).toBe(true)
    expect(can({ role: 'employee' }, 'reconciliation.manage')).toBe(false)
    expect(permissionsOf(null)).toEqual([])
  })
})

describe('default role matrix — identical to the Backend (shared fixture)', () => {
  it('ROLE_DEFAULTS equals Backend/src/services/roleMatrix.fixture.json, permission by permission', () => {
    expect(Object.keys(ROLE_DEFAULTS).sort()).toEqual(Object.keys(matrix.permissions).sort())
    for (const [perm, roles] of Object.entries(matrix.permissions)) {
      for (const role of matrix.roles) {
        expect([perm, role, can({ role: role as 'admin' }, perm as 'dashboard.view')]).toEqual([perm, role, roles.includes(role)])
      }
    }
  })

  it('hardened defaults: viewer read-only; employee without costs / profit / reports / exports', () => {
    for (const p of ['invoices.create', 'invoices.assign', 'invoices.update', 'invoices.delete', 'notifications.send', 'exports.run'] as const) {
      expect(can({ role: 'viewer' }, p)).toBe(false)
    }
    for (const p of ['costs.view', 'profit.view', 'reports.view', 'exports.run'] as const) {
      expect(can({ role: 'employee' }, p)).toBe(false)
      expect(can({ role: 'accountant' }, p)).toBe(true)
    }
  })
})

describe('post-login redirects (no open redirect, no loops)', () => {
  it('staff: follows internal ERP paths only', () => {
    expect(safeStaffRedirect('/invoices?page=2')).toBe('/invoices?page=2')
    expect(safeStaffRedirect('/settings/users')).toBe('/settings/users')
    for (const bad of ['https://evil.test', '//evil.test', '/\\evil.test', '/login', '/emploginid', '/account', '/', 'javascript:alert(1)', '/dashboard\u0000x', '/invoicesX']) {
      expect(safeStaffRedirect(bad)).toBe('/dashboard')
    }
    expect(safeStaffRedirect(null)).toBe('/dashboard')
  })

  it('customers: follows /account pages only — never into the ERP', () => {
    expect(safeCustomerRedirect('/account/invoices')).toBe('/account/invoices')
    for (const bad of ['/dashboard', '/settings/users', '//evil.test', 'https://evil.test', '/login', '/accountx']) {
      expect(safeCustomerRedirect(bad)).toBe('/account')
    }
  })
})
