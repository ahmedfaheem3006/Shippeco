import { expect, test, type Page } from '@playwright/test'

/**
 * Invoices page — profit / loss per SHIPMENT (AWB). The real case:
 *   AWB 1726401681 = DH3336 (184.00, DHL cost 211.21) + DH3420 (123.00, no cost)
 *   → one shipment: revenue 307.00 − cost 211.21 = +95.79 (margin 31.2 %), PROFITABLE.
 * Every API answer is mocked — nothing reaches a server.
 */

const json = (body: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) })
const ok = (data: unknown) => json({ success: true, data })

const shipment = {
  unit_key: 'DHL:1726401681', key: '1726401681', awb: '1726401681', awb_state: 'ok',
  invoice_count: 2, active_invoice_count: 2, revenue: 307, cost: 211.21, cost_records: 1,
  repeated_cost: false, net: 95.79, status: 'profit', margin_pct: 31.2, markup_pct: 45.35,
}
const row = (id: number, num: string, total: number, cost: number, own: string, ownNet: number | null, date: string) => ({
  id, invoice_number: num, client_name: 'عميل الشحنة', phone: '0550000000', awb: '1726401681', carrier: 'DHL',
  total, paid_amount: 0, remaining: total, payment_status: 0, dhl_cost: cost, invoice_date: date,
  profit_status: 'profit', net_profit: 95.79, margin_pct: 31.2, markup_pct: 45.35,
  invoice_profit_status: own, invoice_net_profit: ownNet, in_filter: true, shipment,
})
const INVOICES = [row(3420, 'DH3420', 123, 0, 'no_cost', null, '2026-11-05'), row(3336, 'DH3336', 184, 211.21, 'loss', -27.21, '2026-11-02')]
const SUMMARY = {
  unit: 'shipment', count: 2, invoiceCount: 2, shipmentCount: 1, multiInvoiceShipments: 1, revenue: 307, invoiceRevenue: 307,
  countedCount: 1, countedRevenue: 307, cost: 211.21, net: 95.79, marginPct: 31.2, markupPct: 45.35,
  profitCount: 1, lossCount: 0, breakEvenCount: 0, noCostCount: 0, returnedCount: 0, reviewCount: 0, lossTotal: 0,
}

async function base(page: Page) {
  const lightCalls: string[] = []
  await page.addInitScript(() => {
    sessionStorage.setItem('shippec_session', JSON.stringify({ id: 1, username: 'admin@test', name: 'Admin', role: 'admin', status: 'approved' }))
    sessionStorage.setItem('auth_token', 'e2e-token')
  })
  await page.route(/\/api\//, (r) => r.fulfill(ok([])))
  await page.route(/socket\.io/, (r) => r.abort())
  await page.route(/\/api\/invoices\/light/, (r) => {
    const u = new URL(r.request().url())
    lightCalls.push(u.search)
    const loss = u.searchParams.get('profit') === 'loss'
    return r.fulfill(json({
      invoices: loss ? [] : INVOICES,
      pagination: { page: 1, limit: 20, total: loss ? 0 : 2, shipments: loss ? 0 : 1, pages: 1 },
      summary: loss ? { ...SUMMARY, count: 0, invoiceCount: 0, shipmentCount: 0, profitCount: 0, revenue: 0, cost: 0, net: 0 } : SUMMARY,
    }))
  })
  return { lightCalls }
}

test.use({ launchOptions: { slowMo: 0 }, video: 'off', trace: 'off', actionTimeout: 10_000 })

test('desktop: both invoices of AWB 1726401681 show the shared PROFITABLE shipment (+95.79), never −27.21', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const { lightCalls } = await base(page)
  await page.goto('/invoices')
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')

  await page.getByPlaceholder('بحث بالاسم، الجوال، رقم الفاتورة، رقم دفترة...').fill('1726401681')
  await expect.poll(() => lightCalls.some((q) => q.includes('search=1726401681'))).toBe(true)

  const table = page.locator('table').first()
  for (const num of ['DH3336', 'DH3420']) {
    const tr = table.locator('tr', { hasText: num })
    await expect(tr).toBeVisible()
    await expect(tr.getByTestId('profit-badge')).toContainText('+95.79')
    await expect(tr.getByTestId('shared-shipment')).toHaveText('مشترك — شحنة 2 فواتير')
    const tip = await tr.getByTestId('profit-badge').getAttribute('title')
    expect(tip).toContain('إيراد الشحنة: 307.00 ر.س')
    expect(tip).toContain('تكلفة DHL للشحنة: 211.21 ر.س')
  }
  await expect(table).not.toContainText('27.21')
  // summary: shipments, not invoices
  await expect(page.getByTestId('profit-summary-scope')).toContainText('1 شحنة من 2 فاتورة')
  await expect(page.getByRole('button', { name: /شحنات رابحة 1/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /شحنات خاسرة 0/ })).toBeVisible()
})

test('mobile 390px: shared shipment marker visible on the cards, no horizontal scroll (RTL)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await base(page)
  await page.goto('/invoices')
  await expect(page.getByTestId('shared-shipment').filter({ visible: true })).toHaveCount(2)
  await expect(page.getByTestId('profit-badge').filter({ visible: true }).first()).toContainText('+95.79')
  const o = await page.evaluate(() => ({ scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth }))
  expect(o.scrollW).toBeLessThanOrEqual(o.innerW + 1)
})
