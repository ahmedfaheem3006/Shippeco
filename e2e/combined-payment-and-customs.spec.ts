import { expect, test, type Page, type Route } from '@playwright/test'

/**
 * ERP flows with every API answer mocked (nothing reaches a server, Paymob or DHL):
 *  - one combined Paymob link for several invoices of a customer's profile,
 *    confirmed by the (mocked) server → the profile updates without a reload,
 *    and the combined-payment notification lists every invoice;
 *  - «تنزيل PDF الجمارك» in the invoice modal downloads "C.C {AWB}.pdf".
 */

const ok = (route: Route, data: unknown, status = 200) =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ success: true, data }) })

async function staffSession(page: Page) {
  await page.addInitScript(() => {
    sessionStorage.setItem('shippec_session', JSON.stringify({ id: 3, username: 'acc@test', name: 'Acc', role: 'accountant', status: 'approved' }))
    sessionStorage.setItem('auth_token', 'e2e-token')
  })
  await page.route(/socket\.io/, (r) => r.abort())
}

const CLIENT = { id: '77', name: 'نوف سالم', phone: '0552054914', total_invoices: 4, total_revenue: 1050, total_paid: 200, total_remaining: 850, invoice_count: 4 }
const unpaidInvoices = [
  { id: '1001', daftra_id: 'DH1001', date: '2026-12-01', price: 300, partial_paid: 0, status: 'unpaid', payment_status: 0 },
  { id: '1002', daftra_id: 'DH1002', date: '2026-12-02', price: 400, partial_paid: 100, status: 'partial', payment_status: 1 },
  { id: '1003', daftra_id: 'DH1003', date: '2026-12-03', price: 250, partial_paid: 0, status: 'unpaid', payment_status: 0 },
  { id: '1004', daftra_id: 'DH1004', date: '2026-11-20', price: 100, partial_paid: 100, status: 'paid', payment_status: 2 },
]
const paidInvoices = unpaidInvoices.map((i) => ({ ...i, partial_paid: i.price, status: 'paid', payment_status: 2 }))
const lines = [
  { invoice_id: 1001, invoice_number: 'DH1001', total: '300.00', paid_amount: '0.00', remaining: '300.00', remaining_cents: 30000, payment_status: 0 },
  { invoice_id: 1002, invoice_number: 'DH1002', total: '400.00', paid_amount: '100.00', remaining: '300.00', remaining_cents: 30000, payment_status: 1 },
  { invoice_id: 1003, invoice_number: 'DH1003', total: '250.00', paid_amount: '0.00', remaining: '250.00', remaining_cents: 25000, payment_status: 0 },
]
const preview = { client_id: 77, client_name: CLIENT.name, currency: 'SAR', invoices: lines, count: 3, total_cents: 85000, total: '850.00', overlapping_links: [] }
const combinedNotification = {
  id: 901, user_id: null, type: 'payment_group_paid', title: 'تم دفع 3 فواتير بنجاح',
  message: 'الفواتير: DH1001، DH1002، DH1003\nإجمالي المبلغ المدفوع: 850.00 ر.س',
  data: { link_id: 55 }, is_read: false, read_at: null, created_at: '2026-12-22T10:00:00Z',
}

test('one combined link for three invoices; confirmed payment updates the profile and the notification without a reload', async ({ page }) => {
  await page.clock.install()
  await staffSession(page)
  let paid = false
  let statusReads = 0
  const posts: { path: string; body: unknown }[] = []

  await page.route(/\/api\//, async (route) => {
    const req = route.request()
    const url = new URL(req.url())
    const path = url.pathname.replace(/^.*\/api/, '')
    if (req.method() !== 'GET') posts.push({ path, body: req.postDataJSON() })

    if (path === '/clients' ) return ok(route, [CLIENT])
    if (path === '/clients/summary') return ok(route, { total_clients: 1, total_remaining: paid ? 0 : 850 })
    if (path === '/clients/77') return ok(route, { client: { ...CLIENT, total_paid: paid ? 1050 : 200, total_remaining: paid ? 0 : 850 }, invoices: paid ? paidInvoices : unpaidInvoices, monthly: [] })
    if (path === '/paymob/payment-groups/preview') return ok(route, preview)
    if (path === '/paymob/payment-groups' && req.method() === 'POST') {
      return ok(route, { ...preview, link_id: 55, reference: 'PG-55', status: 'pending', payment_url: 'https://accept.paymob.com/test/pg-55', expires_at: '2026-12-29T10:00:00Z', superseded_link_ids: [] }, 201)
    }
    if (path === '/paymob/payment-groups/55') {
      statusReads++
      // The verified webhook lands on the server after the first read.
      if (statusReads >= 2) paid = true
      return ok(route, {
        link_id: 55, reference: 'PG-55', kind: 'group', state: paid ? 'paid' : 'pending', status: paid ? 'paid' : 'pending',
        amount: '850.00', paid_amount: paid ? '850.00' : '0.00', currency: 'SAR', client_id: 77, client_name: CLIENT.name,
        payment_url: 'https://accept.paymob.com/test/pg-55', review_reason: null, created_at: '2026-12-22T09:59:00Z',
        paid_at: paid ? '2026-12-22T10:00:00Z' : null, expires_at: '2026-12-29T10:00:00Z', last_failed_at: null,
        invoices: lines.map((l) => ({ invoice_id: l.invoice_id, invoice_number: l.invoice_number, allocated: l.remaining, collected: paid ? l.remaining : '0.00', remaining: paid ? '0.00' : l.remaining, payment_status: paid ? 2 : l.payment_status, status: null })),
      })
    }
    if (path.startsWith('/notifications/count')) return ok(route, { count: paid ? 1 : 0 })
    if (path.startsWith('/notifications')) return ok(route, { notifications: paid ? [combinedNotification] : [], total: paid ? 1 : 0 })
    return ok(route, [])
  })

  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/clients')
  await page.getByText(CLIENT.name).first().click()

  const row = (n: string) => page.locator('tr', { hasText: `#${n}` })
  await expect(row('DH1001')).toBeVisible()
  // Before: «غير مدفوعة» / «جزئية» ("مدفوعة" alone would also match «غير مدفوعة»).
  await expect(row('DH1001')).toContainText('غير مدفوعة')
  await expect(row('DH1002')).toContainText('جزئية')
  for (const n of ['DH1001', 'DH1002', 'DH1003', 'DH1004']) await row(n).locator('input[type="checkbox"]').check()
  await page.getByTestId('client-profile-create-payment-link').click()

  // The server prices the selection: the fully paid DH1004 is not on the link;
  // the partially paid DH1002 contributes its remaining 300, not its 400 total.
  const dialog = page.getByTestId('combined-payment-dialog')
  await expect(dialog.getByTestId('combined-payment-count')).toHaveText('3')
  await expect(dialog.getByTestId('combined-payment-line')).toHaveCount(3)
  await expect(dialog.getByTestId('combined-payment-total')).toContainText('850.00')
  const previewPost = posts.find((p) => p.path === '/paymob/payment-groups/preview')
  expect(previewPost?.body).toEqual({ client_id: 77, invoice_ids: [1001, 1002, 1003] })

  await dialog.getByTestId('combined-payment-create').click()
  await expect(dialog.getByTestId('combined-payment-url')).toHaveValue('https://accept.paymob.com/test/pg-55')
  const createPosts = posts.filter((p) => p.path === '/paymob/payment-groups')
  expect(createPosts).toHaveLength(1) // ONE link for all selected invoices
  expect(createPosts[0].body).toMatchObject({ client_id: 77, invoice_ids: [1001, 1002, 1003], expected_total: '850.00' })
  await expect(dialog.getByTestId('combined-payment-status')).toContainText('بانتظار الدفع')

  // Next poll: the server reports the verified payment.
  await page.clock.runFor(5_500)
  await expect(dialog.getByTestId('combined-payment-status')).toContainText('تم تأكيد الدفع')
  await expect(dialog.getByTestId('combined-payment-allocations')).toContainText('DH1003')

  // The profile behind the dialog re-read itself: every invoice is now paid.
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  for (const n of ['DH1001', 'DH1002', 'DH1003']) {
    await expect(row(n)).not.toContainText('غير مدفوعة')
    await expect(row(n)).not.toContainText('جزئية')
    await expect(row(n)).toContainText('مدفوعة')
  }
  expect(page.url()).toContain('/clients')

  // The bell's next refresh shows the combined notification with every invoice.
  await page.clock.runFor(31_000)
  await page.getByTestId('notifications-bell').click()
  const item = page.getByTestId('notification-item').first()
  await expect(item).toContainText('تم دفع 3 فواتير بنجاح')
  await expect(item).toContainText('DH1001، DH1002، DH1003')
  await expect(item).toContainText('850.00')
})

test('«تنزيل PDF الجمارك» downloads "C.C {AWB}.pdf" from the invoice modal without closing it', async ({ page }) => {
  await staffSession(page)
  const invoice = { id: 9901, invoice_number: 'DH9901', client_name: 'Giulia Esempio', phone: '0550000000', awb: '0012345678', carrier: 'DHL Express', invoice_date: '2026-12-10', payment_status: 0, total: 500, remaining: 500, paid_amount: 0, details: '' }
  let downloads = 0
  await page.route(/\/api\//, async (route) => {
    const path = new URL(route.request().url()).pathname.replace(/^.*\/api/, '')
    if (path === '/invoices/light') return ok(route, { invoices: [invoice], pagination: { page: 1, limit: 50, total: 1, pages: 1 } })
    if (path === '/invoices/9901/customs-pdf/info') {
      return ok(route, { invoiceId: 9901, eligible: true, problems: [], messages: [], awbs: ['0012345678'], awb: '0012345678', senderName: 'Giulia Esempio', senderSource: 'dhl_shipment', invoiceDate: '10/12/2026', origin: 'IT', filename: 'C.C 0012345678.pdf' })
    }
    if (path === '/invoices/9901/customs-pdf') {
      downloads++
      expect(route.request().headers()['authorization']).toBe('Bearer e2e-token')
      return route.fulfill({
        status: 200,
        contentType: 'application/pdf',
        headers: { 'Content-Disposition': 'attachment; filename="C.C 0012345678.pdf"', 'Cache-Control': 'private, no-store' },
        body: Buffer.from('%PDF-1.4\n%synthetic e2e body\n%%EOF\n'),
      })
    }
    if (/^\/invoices\/9901$/.test(path)) return ok(route, { ...invoice, items: [], payments: [] })
    return ok(route, [])
  })

  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/invoices')
  await page.getByTestId('invoice-actions-9901').getByRole('button', { name: 'عرض' }).click()
  const button = page.getByRole('button', { name: /تنزيل PDF الجمارك/ })
  await expect(button).toBeEnabled()

  const [download] = await Promise.all([page.waitForEvent('download'), button.click()])
  expect(download.suggestedFilename()).toBe('C.C 0012345678.pdf') // leading zero kept
  expect(downloads).toBe(1)
  await expect(page.getByTestId('invoice-view-copy-messages')).toBeVisible() // modal still open
  expect(page.url()).toContain('/invoices')
})
