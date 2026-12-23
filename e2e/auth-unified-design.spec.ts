import { expect, test, type Page, type Route } from '@playwright/test'

/**
 * One authentication design for staff and customers: /login and /register use
 * the staff entrance's (/emploginid) layout, brand panel, inputs, button and
 * feedback — measured in the real browser, not by snapshot files. The API is
 * mocked at the network layer: nothing reaches a server.
 *
 * Set PW_SHOTS_DIR to also write screenshots for a visual review (never committed).
 */

const SHOTS = process.env.PW_SHOTS_DIR
type Json = Record<string, unknown> | unknown[]
const ok = (route: Route, data: Json, status = 200) =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ success: true, data }) })
const fail = (route: Route, status: number, code: string) =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ success: false, error: { code, message: code } }) })

const customer = { id: 31, full_name: 'Sara Ahmed', email: 'sara@cust.test', phone: null, email_verified: true, preferred_language: 'ar', linked: true, created_at: '2026-12-01T00:00:00Z' }

type Calls = { customerLogin: unknown[]; staffLogin: unknown[]; register: unknown[] }

async function mockApi(page: Page, extra?: (route: Route, path: string, method: string) => Promise<boolean> | boolean) {
  const calls: Calls = { customerLogin: [], staffLogin: [], register: [] }
  await page.route(/socket\.io/, (r) => r.abort())
  await page.route(/\/api\//, async (route) => {
    const path = new URL(route.request().url()).pathname.replace(/^.*\/api/, '')
    const method = route.request().method()
    if (path === '/customer-auth/login' && method === 'POST') calls.customerLogin.push(route.request().postDataJSON())
    if (path === '/auth/login' && method === 'POST') calls.staffLogin.push(route.request().postDataJSON())
    if (path === '/customer-auth/register' && method === 'POST') calls.register.push(route.request().postDataJSON())
    if (extra && (await extra(route, path, method))) return
    if (path === '/customer/me') return ok(route, customer)
    if (path.startsWith('/customer/')) return ok(route, { linked: true, invoices: [], shipments: [], payments: [], pagination: { page: 1, limit: 20, total: 0, pages: 1 }, totals: {} })
    return ok(route, [])
  })
  return calls
}

async function setLang(page: Page, lang: 'ar' | 'en') {
  await page.addInitScript((l) => localStorage.setItem('shippec_lang', l), lang)
}

test.use({ launchOptions: { slowMo: 0 }, video: 'off', trace: 'off' })

/** Geometry and computed styles of the shared parts of an auth page. */
async function designOf(page: Page) {
  return page.evaluate(() => {
    const css = (el: Element | null, props: string[]) => {
      if (!el) return null
      const s = getComputedStyle(el)
      return Object.fromEntries(props.map((p) => [p, s.getPropertyValue(p)]))
    }
    const rect = (el: Element | null) => {
      if (!el) return null
      const r = el.getBoundingClientRect()
      return { x: Math.round(r.x), w: Math.round(r.width), h: Math.round(r.height) }
    }
    const root = document.querySelector('[data-auth-layout]')
    const panel = document.querySelector('[data-testid="auth-brand-panel"]')
    const email = document.querySelector('input[type="email"]')
    const password = document.querySelector('input[type="password"]')
    const submit = document.querySelector('[data-auth-layout] button[data-testid$="-submit"]')
    const h1 = document.querySelector('[data-auth-layout] h1')
    const label = document.querySelector('[data-auth-layout] label')
    return {
      rootFont: root ? getComputedStyle(root).fontFamily : null,
      panel: rect(panel),
      panelBg: css(panel, ['background-image']),
      email: rect(email),
      emailStyle: css(email, ['border-radius', 'border-top-width', 'font-size', 'background-color', 'padding-top', 'padding-left', 'padding-right']),
      password: rect(password),
      submit: rect(submit),
      submitStyle: css(submit, ['background-image', 'border-radius', 'box-shadow', 'font-size', 'font-weight', 'color', 'padding-top']),
      h1Style: css(h1, ['font-size', 'font-weight', 'color']),
      labelStyle: css(label, ['font-size', 'font-weight', 'color']),
    }
  })
}

const shot = async (page: Page, name: string) => {
  if (!SHOTS) return
  await page.addStyleTag({ content: '*,*::before,*::after{animation:none!important;transition:none!important}' })
  await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true })
}

for (const [w, h, label] of [[1440, 900, 'desktop'], [390, 844, 'mobile']] as const) {
  test(`${label}: /login and /register use the staff entrance's design (same panel, fields, button, type)`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h })
    await mockApi(page)
    await setLang(page, 'ar')

    await page.goto('/emploginid')
    await expect(page.getByTestId('staff-login-page')).toBeVisible()
    const staff = await designOf(page)
    await shot(page, `auth-staff-ar-${label}`)

    await page.goto('/login')
    await expect(page.getByTestId('customer-login-page')).toBeVisible()
    const login = await designOf(page)
    await shot(page, `auth-customer-login-ar-${label}`)

    await page.goto('/register')
    await expect(page.getByTestId('customer-register-page')).toBeVisible()
    const register = await designOf(page)
    await shot(page, `auth-customer-register-ar-${label}`)

    for (const d of [login, register]) {
      expect(d.rootFont).toBe(staff.rootFont)
      // desktop: same 55% panel (a taller form only makes it longer); phone: hidden (0×0)
      expect({ x: d.panel!.x, w: d.panel!.w }).toEqual({ x: staff.panel!.x, w: staff.panel!.w })
      expect(d.panelBg).toEqual(staff.panelBg)
      expect({ x: d.email!.x, w: d.email!.w, h: d.email!.h }).toEqual({ x: staff.email!.x, w: staff.email!.w, h: staff.email!.h })
      expect(d.emailStyle).toEqual(staff.emailStyle)
      expect(d.password!.w).toBe(staff.password!.w)
      expect(d.password!.h).toBe(staff.password!.h)
      expect(d.submit).toEqual(staff.submit)
      expect(d.submitStyle).toEqual(staff.submitStyle)
      expect(d.h1Style).toEqual(staff.h1Style)
      expect(d.labelStyle).toEqual(staff.labelStyle)
    }
    if (w >= 1024) expect(staff.panel!.w).toBe(Math.round(w * 0.55))
  })
}

test('the staff entrance keeps its content: no language switch, no back link, no self-registration', async ({ page }) => {
  await mockApi(page)
  await page.goto('/emploginid')
  await expect(page.getByRole('heading', { level: 1, name: 'مرحباً بعودتك' })).toBeVisible()
  await expect(page.getByTestId('auth-brand-headline')).toContainText('أدِر شحناتك')
  await expect(page.getByTestId('staff-login-no-register')).toBeVisible()
  await expect(page.getByTestId('auth-top-bar')).toHaveCount(0)
  await expect(page.getByTestId('auth-lang-toggle')).toHaveCount(0)
  await expect(page.locator('a[href="/register"]')).toHaveCount(0)
  expect(await page.locator('meta[name="robots"][content="noindex, nofollow"]').count()).toBeGreaterThan(0)
})

test('Arabic is RTL with the panel on the right; English is LTR with the panel on the left — every text translated', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await mockApi(page)
  await setLang(page, 'ar')
  await page.goto('/login')
  await expect(page.locator('[data-auth-layout]')).toHaveAttribute('dir', 'rtl')
  expect((await page.getByTestId('auth-brand-panel').boundingBox())!.x).toBeGreaterThan(600)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('مرحباً بعودتك')
  await expect(page.getByTestId('auth-brand-headline')).toContainText('اشحن من السعودية وإليها')

  await page.getByTestId('auth-lang-toggle').click()
  await expect(page.locator('[data-auth-layout]')).toHaveAttribute('dir', 'ltr')
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  expect((await page.getByTestId('auth-brand-panel').boundingBox())!.x).toBe(0)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Welcome back')
  await expect(page.getByLabel('E-mail', { exact: true })).toBeVisible()
  await expect(page.getByLabel('Password', { exact: true })).toBeVisible()
  await expect(page.getByTestId('customer-login-submit')).toHaveText('Sign in')
  await expect(page.getByTestId('auth-brand-headline')).toContainText('Ship from and to Saudi Arabia')
  const arabic = await page.locator('[data-auth-layout]').evaluate((el) => (el.textContent || '').match(/[\u0600-\u06FF]+/g) || [])
  // The only Arabic left is the switch back to Arabic.
  expect(arabic.join(' ')).toBe('العربية')
  await shot(page, 'auth-customer-login-en-desktop')

  await page.getByTestId('customer-register-link').click()
  await expect(page).toHaveURL(/\/register$/)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Create an account')
  for (const l of ['Full name', 'E-mail', 'Mobile number (optional)', 'Password', 'Confirm password']) await expect(page.getByLabel(l, { exact: true })).toBeVisible()
  await shot(page, 'auth-customer-register-en-desktop')
})

test('no horizontal scrolling, nothing clipped, the submit button is reachable — every width, both languages', async ({ page }) => {
  await mockApi(page)
  for (const lang of ['ar', 'en'] as const) {
    await page.context().clearCookies()
    await page.addInitScript((l) => localStorage.setItem('shippec_lang', l), lang)
    for (const path of ['/login', '/register', '/emploginid', '/forgot-password']) {
      for (const w of [320, 375, 390, 430, 768, 1024, 1280, 1440, 1920]) {
        await page.setViewportSize({ width: w, height: w < 768 ? 740 : 900 })
        await page.goto(path)
        await expect(page.locator('[data-auth-layout]')).toBeVisible()
        const m = await page.evaluate(() => {
          const inputs = [...document.querySelectorAll('[data-auth-layout] input')].map((i) => i.getBoundingClientRect())
          const submit = document.querySelector('[data-auth-layout] button[data-testid$="-submit"]')!.getBoundingClientRect()
          return {
            overflow: document.documentElement.scrollWidth - innerWidth,
            clipped: inputs.some((r) => r.left < -0.5 || r.right > innerWidth + 0.5 || r.width < 120),
            submit: { left: submit.left, right: submit.right, height: submit.height },
          }
        })
        expect(m.overflow, `${lang} ${path} @${w}`).toBeLessThanOrEqual(0)
        expect(m.clipped, `${lang} ${path} @${w}`).toBe(false)
        expect(m.submit.left).toBeGreaterThanOrEqual(0)
        expect(m.submit.right).toBeLessThanOrEqual(w)
        expect(m.submit.height).toBeGreaterThanOrEqual(44) // touch target
        await page.locator('[data-auth-layout] button[data-testid$="-submit"]').scrollIntoViewIfNeeded()
        await expect(page.locator('[data-auth-layout] button[data-testid$="-submit"]')).toBeInViewport()
      }
    }
  }
})

test('links: login ↔ register ↔ forgot password; back to home; no staff link anywhere on the customer pages', async ({ page }) => {
  await mockApi(page)
  await page.goto('/login')
  for (const p of ['/login', '/register', '/forgot-password']) {
    await page.goto(p)
    await expect(page.locator('a[href*="emploginid"]')).toHaveCount(0)
    await expect(page.locator('[data-auth-layout]')).not.toContainText('الموظفين')
  }
  await page.goto('/login')
  await page.getByTestId('customer-register-link').click()
  await expect(page).toHaveURL(/\/register$/)
  await page.getByTestId('customer-login-link').click()
  await expect(page).toHaveURL(/\/login$/)
  await page.getByTestId('customer-forgot-link').click()
  await expect(page).toHaveURL(/\/forgot-password$/)
  await expect(page.getByTestId('customer-forgot-page')).toBeVisible()
  await page.goto('/login')
  await page.getByTestId('auth-back-home').click()
  await expect(page).toHaveURL(/\/$/)
})

test('direct navigation and refresh keep each page on its own URL (no redirect loop)', async ({ page }) => {
  await mockApi(page)
  for (const [path, testId] of [['/login', 'customer-login-page'], ['/register', 'customer-register-page'], ['/emploginid', 'staff-login-page']] as const) {
    await page.goto(path)
    await expect(page.getByTestId(testId)).toBeVisible()
    await page.reload()
    await expect(page).toHaveURL(new RegExp(`${path}$`))
    await expect(page.getByTestId(testId)).toBeVisible()
  }
})

test('password visibility: the eye button is a labelled, keyboard-reachable toggle on every auth page', async ({ page }) => {
  await mockApi(page)
  for (const [path, show] of [['/login', 'إظهار كلمة المرور'], ['/register', 'إظهار كلمة المرور'], ['/emploginid', 'إظهار كلمة المرور']] as const) {
    await page.goto(path)
    const input = page.locator('input[autocomplete$="password"]').first()
    await input.fill('Secret-123')
    const eye = page.getByRole('button', { name: show }).first()
    await expect(input).toHaveAttribute('type', 'password')
    await eye.focus()
    await page.keyboard.press('Enter')
    await expect(input).toHaveAttribute('type', 'text')
    await expect(page.getByRole('button', { name: 'إخفاء كلمة المرور' }).first()).toHaveAttribute('aria-pressed', 'true')
    await page.getByRole('button', { name: 'إخفاء كلمة المرور' }).first().click()
    await expect(input).toHaveAttribute('type', 'password')
  }
})

test('keyboard: fields have labels and a visible focus ring; Tab walks e-mail → password → eye → links → submit', async ({ page }) => {
  await mockApi(page)
  await page.goto('/login')
  const email = page.getByLabel('البريد الإلكتروني', { exact: true })
  await email.focus()
  const ring = await email.evaluate((el) => getComputedStyle(el).boxShadow)
  expect(ring).not.toBe('none')
  await page.keyboard.press('Tab')
  await expect(page.getByLabel('كلمة المرور', { exact: true })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: 'إظهار كلمة المرور' })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByTestId('customer-forgot-link')).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByTestId('customer-login-submit')).toBeFocused()
})

test('reduced motion: the decorative orbs and floating icons stand still', async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 1440, height: 900 } })
  const page = await ctx.newPage()
  await mockApi(page)
  for (const p of ['/login', '/emploginid']) {
    await page.goto(p)
    const names = await page.locator('[data-auth-layout] .animate-pulse, [data-auth-layout] .animate-bounce').evaluateAll((els) => els.map((e) => getComputedStyle(e).animationName))
    expect(names.length).toBeGreaterThan(0)
    expect(new Set(names)).toEqual(new Set(['none']))
  }
  await ctx.close()
})

test('customer login: loading state, one request for a double click, the error in the shared feedback box, then success shows the name in the navbar', async ({ page }) => {
  let release!: () => void
  let attempt = 0
  const calls = await mockApi(page, async (route, path, method) => {
    if (path === '/customer-auth/login' && method === 'POST') {
      attempt++
      if (attempt === 1) { await fail(route, 401, 'INVALID_CREDENTIALS'); return true }
      await new Promise<void>((r) => { release = r })
      await ok(route, { token: 'cust-token', customer })
      return true
    }
    return false
  })
  await page.goto('/login')
  await page.getByLabel('البريد الإلكتروني', { exact: true }).fill('sara@cust.test')
  await page.getByLabel('كلمة المرور', { exact: true }).fill('wrong-pass-1')
  await page.getByTestId('customer-login-submit').click()
  const err = page.getByTestId('customer-auth-error')
  await expect(err).toHaveText('البريد الإلكتروني أو كلمة المرور غير صحيحة')
  await expect(err).toHaveAttribute('role', 'alert')
  await expect(err).toHaveClass(/bg-red-50/)

  await page.getByLabel('كلمة المرور', { exact: true }).fill('Secret-123')
  await page.getByTestId('customer-login-submit').dblclick()
  await expect(page.getByTestId('customer-login-submit')).toBeDisabled()
  await expect(page.getByTestId('customer-login-submit')).toContainText('جارٍ التنفيذ')
  release()
  await expect(page).toHaveURL(/\/account$/)
  expect(calls.customerLogin).toHaveLength(2) // the wrong attempt + ONE for the double click
  expect(calls.staffLogin).toHaveLength(0) // never the staff endpoint
  await page.goto('/')
  await expect(page.getByTestId('customer-menu-name')).toHaveText('Sara')
  await page.getByTestId('customer-menu-button').click()
  await page.getByTestId('customer-logout').click()
  await expect(page.getByTestId('landing-header').getByTestId('nav-customer-login')).toBeVisible()
})

test('customer login: an unconfirmed e-mail gets the amber notice with "resend" — no session', async ({ page }) => {
  await mockApi(page, async (route, path) => {
    if (path === '/customer-auth/login') { await fail(route, 403, 'EMAIL_NOT_VERIFIED'); return true }
    if (path === '/customer-auth/resend-verification') { await ok(route, { ok: true, mail_configured: true }); return true }
    return false
  })
  await page.goto('/login')
  await page.getByLabel('البريد الإلكتروني', { exact: true }).fill('sara@cust.test')
  await page.getByLabel('كلمة المرور', { exact: true }).fill('Secret-123')
  await page.getByTestId('customer-login-submit').click()
  const notice = page.getByTestId('customer-login-unverified')
  await expect(notice).toBeVisible()
  await expect(notice).toHaveClass(/bg-amber-50/)
  await notice.getByTestId('customer-resend-verification').click()
  await expect(page.getByTestId('customer-resend-note')).toBeVisible()
  await expect(page).toHaveURL(/\/login$/)
  expect(await page.evaluate(() => localStorage.getItem('shippec_customer_token'))).toBeNull()
})

test('customer register: mismatch and weak password are shown under the fields; a valid form shows "check your e-mail" (same answer for a used e-mail)', async ({ page }) => {
  const calls = await mockApi(page, async (route, path, method) => {
    if (path === '/customer-auth/register' && method === 'POST') { await ok(route, { verification_required: true }, 201); return true }
    return false
  })
  await page.goto('/register')
  await page.getByLabel('الاسم الكامل').fill('Sara Ahmed')
  await page.getByLabel('البريد الإلكتروني', { exact: true }).fill('sara@cust.test')
  await page.getByLabel('كلمة المرور', { exact: true }).fill('short')
  await page.getByLabel('تأكيد كلمة المرور').fill('different-1')
  await page.getByTestId('customer-register-submit').click()
  await expect(page.locator('#cr-password-error')).toHaveText('كلمة المرور ضعيفة: 8 أحرف على الأقل مع حروف وأرقام')
  await expect(page.locator('#cr-confirm-error')).toHaveText('كلمتا المرور غير متطابقتين')
  await expect(page.getByLabel('كلمة المرور', { exact: true })).toHaveAttribute('aria-invalid', 'true')
  expect(calls.register).toHaveLength(0)

  await page.getByLabel('كلمة المرور', { exact: true }).fill('Secret-123')
  await page.getByLabel('تأكيد كلمة المرور').fill('Secret-123')
  await page.getByTestId('customer-register-submit').click()
  await expect(page.getByTestId('customer-register-check-email')).toContainText('sara@cust.test')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('تحقق من بريدك الإلكتروني')
  expect(calls.register).toHaveLength(1)
  expect(calls.register[0]).not.toHaveProperty('role')
  expect(await page.evaluate(() => localStorage.getItem('shippec_customer_token'))).toBeNull() // no session before the e-mail is confirmed
  await shot(page, 'auth-customer-register-check-email-ar')
})

test('a customer session never opens the ERP; the staff entrance only calls the staff endpoint', async ({ page }) => {
  await page.addInitScript((c) => {
    localStorage.setItem('shippec_customer_token', 'cust-token')
    localStorage.setItem('shippec_customer_profile', JSON.stringify(c))
  }, customer)
  const calls = await mockApi(page, async (route, path) => {
    if (path === '/auth/login') { await fail(route, 401, 'INVALID_CREDENTIALS'); return true }
    return false
  })
  await page.goto('/dashboard')
  await expect(page).toHaveURL(/\/emploginid\?next=%2Fdashboard$/)
  await page.locator('input[type="email"]').fill('sara@cust.test')
  await page.locator('input[type="password"]').fill('Secret-123')
  await page.getByTestId('staff-login-submit').click()
  await expect(page.locator('[data-auth-layout] [role="alert"]')).toBeVisible()
  await expect(page).toHaveURL(/\/emploginid/)
  expect(calls.staffLogin).toHaveLength(1)
  expect(calls.customerLogin).toHaveLength(0)
  expect(await page.evaluate(() => sessionStorage.getItem('auth_token'))).toBeNull()
})
