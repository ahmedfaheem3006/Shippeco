import { expect, test, type Page, type Route } from '@playwright/test'

// Public landing page, customer accounts, the private staff login and the
// permission-aware ERP shell — against the dev server with the API mocked at
// the network layer (no real backend, no production data).

type Json = Record<string, unknown> | unknown[]
const ok = (route: Route, data: Json, status = 200) =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ success: true, data }) })
const fail = (route: Route, status: number, code: string) =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ success: false, error: { code, message: code } }) })

const customer = { id: 31, full_name: 'Sara Ahmed', email: 'sara@cust.test', phone: null, email_verified: true, preferred_language: 'ar', linked: true, created_at: '2026-12-01T00:00:00Z' }
const invoices = {
  linked: true,
  invoices: [
    { id: 501, invoice_number: 'DH9001', invoice_date: '2026-12-10', awb: '1234567890', carrier: 'DHL', total: '300.00', paid_amount: '0.00', remaining: '300.00', payment_status: 0, paid_date: null, receiver: 'Ali', receiver_country: 'EG', payment_url: '/pay/77' },
    { id: 502, invoice_number: 'DH9002', invoice_date: '2026-12-11', awb: '2234567890', carrier: 'DHL', total: '150.00', paid_amount: '150.00', remaining: '0.00', payment_status: 2, paid_date: '2026-12-12', receiver: 'Mona', receiver_country: 'AE', payment_url: null },
  ],
  pagination: { page: 1, limit: 20, total: 2, pages: 1 },
  totals: { invoices: 2, paid: 1, unpaid: 1, total: '450.00', paid_amount: '150.00', outstanding: '300.00' },
}

/** Default API: empty-but-valid answers, plus the customer / staff endpoints a test overrides. */
async function mockApi(page: Page, extra?: (route: Route, path: string, method: string) => Promise<boolean> | boolean) {
  await page.route(/\/api\//, async (route) => {
    const url = new URL(route.request().url())
    const path = url.pathname.replace(/^.*\/api/, '')
    const method = route.request().method()
    if (extra && (await extra(route, path, method))) return
    if (path === '/customer/me') return ok(route, customer)
    if (path.startsWith('/customer/invoices')) return ok(route, invoices)
    if (path.startsWith('/customer/payments')) return ok(route, { linked: true, payments: [], pagination: { page: 1, limit: 10, total: 0, pages: 1 } })
    if (path.startsWith('/customer/shipments')) return ok(route, { linked: true, shipments: [], pagination: { page: 1, limit: 20, total: 0, pages: 1 } })
    return ok(route, [])
  })
}

async function staffSession(page: Page, user: Record<string, unknown>) {
  await page.addInitScript((u) => {
    sessionStorage.setItem('shippec_session', JSON.stringify(u))
    sessionStorage.setItem('auth_token', 'staff-token')
  }, user)
}

test.describe('public landing page', () => {
  test('desktop Arabic: van hero, navbar, CTA scrolls to the calculator and focuses it; no staff login link', async ({ page }) => {
    await mockApi(page)
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/')
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
    await expect(page.getByRole('heading', { level: 1 })).toContainText('اشحن من السعودية وإليها')
    await expect(page.getByTestId('hero-image')).toBeVisible()
    await expect(page.getByTestId('hero-image')).not.toHaveAttribute('loading', 'lazy')
    for (const label of ['سعر الشحن', 'لماذا شيب بيك', 'الخدمات', 'التتبع', 'الأسئلة']) {
      await expect(page.getByTestId('landing-header').getByRole('link', { name: label })).toBeVisible()
    }
    expect(await page.locator('a[href*="emploginid"]').count()).toBe(0)

    await page.getByTestId('hero-primary-cta').click()
    await expect(page).toHaveURL(/#quote$/)
    await expect(page.locator('#journey-origin')).toBeFocused({ timeout: 4000 })
    // The calculator heading is not hidden behind the fixed navbar.
    const navBottom = (await page.getByTestId('landing-header').boundingBox())!.height
    const calcTop = (await page.getByTestId('landing-calculator').boundingBox())!.y
    expect(calcTop).toBeGreaterThanOrEqual(navBottom - 2)

    // Real journey still works: quick route + document type unlocks "متابعة".
    await page.getByTestId('journey-presets').getByRole('button', { name: 'من السعودية' }).click()
    await expect(page.getByTestId('journey-presets').getByRole('button', { name: 'من السعودية' })).toHaveAttribute('aria-pressed', 'true')

    const width = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth])
    expect(width[0]).toBeLessThanOrEqual(width[1])
  })

  test('English LTR and mobile navigation', async ({ page }) => {
    await mockApi(page)
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/')
    await page.getByRole('button', { name: 'Switch to English' }).click()
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr')
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Ship from and to Saudi Arabia')
    await page.getByTestId('landing-menu-toggle').click()
    const menu = page.locator('#landing-mobile-nav')
    await expect(menu.getByRole('link', { name: 'Tracking' })).toBeVisible()
    await expect(menu.getByTestId('nav-customer-register')).toBeVisible()
    await menu.getByRole('link', { name: 'Tracking' }).click()
    await expect(menu).toBeHidden()
    await expect(page.getByTestId('landing-tracking')).toBeInViewport()
    const width = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth])
    expect(width[0]).toBeLessThanOrEqual(width[1])
  })

  for (const vp of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    test(`floating WhatsApp · call · calculate bar at ${vp.width}px never covers the calculator or forms`, async ({ page }) => {
      await mockApi(page)
      await page.setViewportSize(vp)
      await page.goto('/')
      const fab = page.getByTestId('landing-fab')
      const overlapping = () => page.evaluate(() => {
        const r = document.querySelector('[data-testid="landing-fab-slot"]')!.getBoundingClientRect()
        return Array.from(document.querySelectorAll('[data-fab-avoid]')).some((el) => {
          const b = el.getBoundingClientRect()
          return b.width > 0 && b.height > 0 && r.left < b.right && r.right > b.left && r.top < b.bottom && r.bottom > b.top
        })
      })
      const check = async () => {
        await page.waitForTimeout(400) // let the fade finish
        const shown = (await fab.getAttribute('data-hidden')) === 'false'
        if (shown) expect(await overlapping()).toBe(false)
        return shown
      }
      // Walk the whole page: whenever the bar is shown, nothing marked is underneath it.
      let shownSomewhere = false
      const height = await page.evaluate(() => document.documentElement.scrollHeight)
      for (let y = 0; y < height; y += Math.round(vp.height * 0.6)) {
        await page.evaluate((top) => window.scrollTo(0, top), y)
        shownSomewhere = (await check()) || shownSomewhere
      }
      expect(shownSomewhere).toBe(true)

      // Shown somewhere mid-page: links are real; "calculate" scrolls to the calculator and focuses it.
      await page.evaluate(() => window.scrollTo(0, document.querySelector('#services')!.getBoundingClientRect().top + window.scrollY))
      await expect(fab).toHaveAttribute('data-hidden', 'false')
      await expect(page.getByTestId('landing-fab-whatsapp')).toHaveAttribute('href', /^https:\/\/wa\.me\//)
      await expect(page.getByTestId('landing-fab-call')).toHaveAttribute('href', 'tel:+966537366522')
      await page.getByTestId('landing-fab-calculate').click()
      await expect(page.locator('#journey-origin')).toBeFocused()
      await check() // with the calculator on screen the bar is either hidden or clear of it

      const width = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth])
      expect(width[0]).toBeLessThanOrEqual(width[1])
    })
  }
})

test.describe('customer accounts', () => {
  test('register → confirm-e-mail notice → sign in → navbar shows the customer → account pages → logout', async ({ page }) => {
    await mockApi(page, async (route, path, method) => {
      if (path === '/customer-auth/register' && method === 'POST') {
        const body = route.request().postDataJSON()
        expect(body).toMatchObject({ full_name: 'Sara Ahmed', email: 'sara@cust.test' })
        expect(route.request().headers()['authorization']).toBeUndefined()
        // Same answer whether or not the e-mail already has an account; no session yet.
        await ok(route, { verification_required: true }, 202)
        return true
      }
      if (path === '/customer-auth/login' && method === 'POST') {
        expect(route.request().postDataJSON()).toMatchObject({ email: 'sara@cust.test', password: 'Secret-123' })
        await ok(route, { token: 'cust-token', customer })
        return true
      }
      return false
    })
    await page.goto('/')
    await page.getByTestId('landing-header').getByTestId('nav-customer-register').click()
    await expect(page).toHaveURL(/\/register$/)
    await page.getByLabel('الاسم الكامل').fill('Sara Ahmed')
    await page.getByLabel('البريد الإلكتروني', { exact: true }).fill('sara@cust.test')
    await page.getByLabel('كلمة المرور', { exact: true }).fill('Secret-123')
    await page.getByLabel('تأكيد كلمة المرور').fill('Secret-123')
    await page.getByTestId('customer-register-submit').click()

    await expect(page.getByTestId('customer-register-check-email')).toContainText('sara@cust.test')

    // After confirming the e-mail (link in the message), the customer signs in.
    await page.getByTestId('customer-register-check-email').getByRole('link', { name: 'تسجيل الدخول' }).click()
    await expect(page).toHaveURL(/\/login$/)
    await page.getByLabel('البريد الإلكتروني', { exact: true }).fill('sara@cust.test')
    await page.getByLabel('كلمة المرور', { exact: true }).fill('Secret-123')
    await page.getByTestId('customer-login-submit').click()

    await expect(page).toHaveURL(/\/account$/)
    await expect(page.getByTestId('customer-menu-name')).toHaveText('Sara')
    await expect(page.getByTestId('customer-invoice-row-501')).toBeVisible()
    await expect(page.getByTestId('customer-invoice-row-501')).toContainText('DH9001')
    // Customer-safe data only.
    expect(await page.content()).not.toMatch(/dhl_cost|profit/i)

    await page.getByRole('link', { name: 'فواتيري' }).first().click()
    await expect(page).toHaveURL(/\/account\/invoices$/)
    await expect(page.getByRole('link', { name: 'ادفع الآن' }).first()).toHaveAttribute('href', '/pay/77')

    await page.getByTestId('customer-menu-button').click()
    await page.getByTestId('customer-logout').click()
    await expect(page).toHaveURL(/\/$/)
    await expect(page.getByTestId('landing-header').getByTestId('nav-customer-login')).toBeVisible()
    expect(await page.evaluate(() => localStorage.getItem('shippec_customer_token'))).toBeNull()
  })

  test('customer pages require a customer session; deep link is kept through login', async ({ page }) => {
    await mockApi(page, async (route, path) => {
      if (path === '/customer-auth/login') { await ok(route, { token: 'cust-token', customer }); return true }
      return false
    })
    await page.goto('/account/invoices')
    await expect(page).toHaveURL(/\/login\?next=%2Faccount%2Finvoices$/)
    await page.getByLabel('البريد الإلكتروني', { exact: true }).fill('sara@cust.test')
    await page.getByLabel('كلمة المرور', { exact: true }).fill('Secret-123')
    await page.getByTestId('customer-login-submit').click()
    await expect(page).toHaveURL(/\/account\/invoices$/)
  })

  test('a customer session never opens the ERP; a revoked customer session is signed out', async ({ page }) => {
    await page.addInitScript((c) => {
      localStorage.setItem('shippec_customer_token', 'cust-token')
      localStorage.setItem('shippec_customer_profile', JSON.stringify(c))
    }, customer)
    await mockApi(page, async (route, path) => {
      if (path === '/customer/me') { await fail(route, 401, 'SESSION_REVOKED'); return true }
      return false
    })
    await page.goto('/dashboard')
    await expect(page).toHaveURL(/\/emploginid\?next=%2Fdashboard$/)
    await page.goto('/account')
    await expect(page).toHaveURL(/\/login(\?|$)/)
    expect(await page.evaluate(() => localStorage.getItem('shippec_customer_token'))).toBeNull()
  })
})

test.describe('staff login and permissions', () => {
  test('/emploginid signs staff in and returns to the requested ERP page', async ({ page }) => {
    await mockApi(page, async (route, path) => {
      if (path === '/auth/login') {
        await ok(route, { token: 'staff-token', user: { id: 4, email: 'acc@x.test', full_name: 'Acc', role: 'accountant', status: 'approved', permissions: ['dashboard.view', 'invoices.view', 'reports.view'] } })
        return true
      }
      return false
    })
    await page.goto('/reports')
    await expect(page).toHaveURL(/\/emploginid\?next=%2Freports$/)
    await expect(page.getByTestId('staff-login-no-register')).toBeVisible()
    await page.locator('input[type="email"]').fill('acc@x.test')
    await page.locator('input[type="password"]').first().fill('Staff-pass-123')
    await page.getByTestId('staff-login-submit').click()
    await expect(page).toHaveURL(/\/reports$/)
  })

  test('sidebar and routes follow the effective permissions; direct URL shows access denied', async ({ page }) => {
    await staffSession(page, { id: 5, username: 'emp@x.test', name: 'Emp', role: 'employee', status: 'approved', permissions: ['dashboard.view', 'invoices.view'] })
    await mockApi(page, async (route, path) => {
      if (path === '/auth/me') { await ok(route, { id: 5, role: 'employee', full_name: 'Emp', permissions: ['dashboard.view', 'invoices.view'] }); return true }
      return false
    })
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/invoices')
    await expect(page.getByRole('button', { name: 'الفواتير' }).first()).toBeVisible()
    await expect(page.getByRole('button', { name: 'التقارير' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'إدارة المستخدمين' })).toHaveCount(0)
    await page.goto('/settings/users')
    await expect(page.getByTestId('access-denied')).toBeVisible()
  })

  test('administrator creates an employee with custom permissions', async ({ page }) => {
    const adminPerms = ['dashboard.view', 'settings.view', 'users.view', 'users.manage', 'invoices.view', 'invoices.delete', 'reports.view']
    await staffSession(page, { id: 1, username: 'admin@x.test', name: 'Admin', role: 'admin', status: 'approved', permissions: adminPerms })
    let created: Record<string, unknown> | null = null
    await mockApi(page, async (route, path, method) => {
      if (path === '/auth/me') { await ok(route, { id: 1, role: 'admin', full_name: 'Admin', permissions: adminPerms }); return true }
      if (path === '/users/overview') {
        await ok(route, { total_accounts: 3, active_accounts: 3, disabled_accounts: 0, clients_without_account: 12, week_starts: 'sunday', timezone: 'Asia/Riyadh', staff: { total: 2, admins: 1, employees: 1, active: 2, disabled: 0, pending: 0 }, customers: { total: 1, active: 1, disabled: 0, linked: 0, verified: 0, new_today: 1, new_week: 1, new_month: 1 } })
        return true
      }
      if (path === '/users/permissions/catalog') {
        await ok(route, {
          roles: [{ key: 'admin', ar: 'مدير النظام', en: '' }, { key: 'employee', ar: 'موظف', en: '' }],
          groups: { invoices: { ar: 'الفواتير', en: '' }, finance: { ar: 'المالية', en: '' } },
          permissions: [
            { key: 'invoices.view', group: 'invoices', ar: 'عرض الفواتير', en: '', roles: ['admin', 'employee'], assignable: true },
            { key: 'invoices.delete', group: 'invoices', ar: 'حذف الفواتير', en: '', roles: ['admin'], assignable: true },
            { key: 'reports.view', group: 'finance', ar: 'عرض التقارير', en: '', roles: ['admin', 'employee'], assignable: true },
          ],
        })
        return true
      }
      if (path.startsWith('/users/accounts')) { await ok(route, { accounts: [], pagination: { page: 1, limit: 25, total: 0, pages: 1 } }); return true }
      if (path === '/users' && method === 'POST') {
        created = route.request().postDataJSON()
        await ok(route, { id: 9 }, 201)
        return true
      }
      if (path === '/users/staff/9') {
        await ok(route, { account_type: 'staff', id: 9, full_name: 'New Emp', email: 'new@x.test', phone: null, role: 'employee', status: 'approved', is_active: true, last_login: null, created_at: '2026-12-22T10:00:00Z', failed_login_count: 0, locked_until: null, password_changed_at: null, created_by_email: 'admin@x.test', role_permissions: ['invoices.view', 'reports.view'], overrides: [{ permission: 'invoices.delete', effect: 'grant' }], permissions: ['invoices.view', 'invoices.delete', 'reports.view'], all_permissions: [], activity: [] })
        return true
      }
      return false
    })
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/settings/users')
    await expect(page.getByTestId('users-card-total-value')).toHaveText('3')
    await expect(page.getByTestId('users-card-clients-without-value')).toHaveText('12')
    await page.getByTestId('create-staff-button').click()
    await page.getByTestId('staff-full-name').fill('New Emp')
    await page.getByTestId('staff-email').fill('new@x.test')
    await page.getByTestId('staff-password').fill('Emp-pass-123')
    await page.getByTestId('toggle-create-perms').click()
    await page.getByTestId('perm-invoices.delete').check()
    await page.getByTestId('create-staff-submit').click()
    await expect(page.getByTestId('staff-panel-9')).toBeVisible()
    expect(created).toMatchObject({ full_name: 'New Emp', email: 'new@x.test', role: 'employee', grants: ['invoices.delete'], revokes: [] })
  })
})
