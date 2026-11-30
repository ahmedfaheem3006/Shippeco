import { expect, test, type Page } from '@playwright/test'

/**
 * «متابعة البوليصة» — «تحديث كل البوليصات من DHL» (manager) and the
 * automatic 15-minute sweep note; a delivered shipment cannot be refreshed.
 * Every API answer is mocked: nothing reaches a server or DHL. Desktop,
 * tablet and phone. Screenshots → PW_SHOTS_DIR.
 */

const SHOTS = process.env.PW_SHOTS_DIR
const json = (body: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) })
const ok = (data: unknown, status = 200) => json({ success: true, data }, status)

const AUTO = { interval_minutes: 15, enabled: true, last_cycle_at: new Date(Date.now() - 4 * 60_000).toISOString(), last_success_at: null, next_slot_at: new Date(Math.ceil(Date.now() / 900_000) * 900_000).toISOString(), continuing: false }
const IDLE = { eligible: 1121, delivered: 4698, run: null, other_running: null, blocked: null, auto: AUTO }
const RUN = {
  id: 31, status: 'running', pause_reason: null, total: 1500, processed: 250, remaining: 1250, percent: 16.7, updated: 180, unchanged: 45, synced_meanwhile: 0,
  delivered_skipped: 20, no_longer_tracked: 0, failed: 5, failed_breakdown: { dhl_no_data: 3, rejected: 1, temporary: 1 }, failures: [],
  started_at: new Date().toISOString(), finished_at: null, duration_seconds: 75, started_by: 2,
}
const DONE = {
  ...RUN, status: 'completed', processed: 1500, remaining: 0, percent: 100, updated: 1100, unchanged: 372, failed: 8,
  failures: [{ awb: '0123456789', reason: 'dhl_no_data', error_code: 'DHL_NOT_FOUND', attempts: 1, normalized_status: 'IN_TRANSIT' }, { awb: '5550001111', reason: 'rejected', error_code: 'DHL_BAD_REQUEST', attempts: 1, normalized_status: null }],
  finished_at: new Date().toISOString(), duration_seconds: 570,
}
const item = (awb: string, i: number, delivered = false) => ({
  id: i + 1, awb, carrier: 'DHL', invoice_id: 3260 + i, invoice_number: `DH${3260 + i}`, client_id: 5, customer_name: 'شركة الاختبار',
  booking_date: '2026-11-18', invoice_destination: null, raw_status: delivered ? 'OK' : 'AF', normalized_status: delivered ? 'DELIVERED' : 'IN_TRANSIT', requires_action: false,
  current_description: delivered ? 'Delivered' : 'Arrived at DHL Sort Facility RIYADH-SA', current_location: 'RIYADH-SA', current_city: 'RIYADH', current_country_code: 'SA',
  origin: 'RIYADH-SA', origin_city: 'Riyadh', origin_country_code: 'SA', destination: 'DUBAI-AE', destination_city: 'Dubai', destination_country_code: 'AE',
  product_code: 'P', number_of_pieces: 1, estimated_delivery: '2026-11-29T23:59:00', delivered_at: delivered ? '2026-11-22T09:13:00Z' : null,
  delivered_local: delivered ? '2026-11-22 12:13:00' : null, delivered_gmt_offset: delivered ? '+03:00' : null, delivered_location: delivered ? 'Jeddah-SA' : null, delivered_signed_by: null,
  last_event_at: '2026-11-19T22:30:00Z', last_event_local: '2026-11-20 01:30:00', last_event_gmt_offset: '+03:00',
  sync_status: 'ok', last_synced_at: new Date(Date.now() - 6 * 60_000).toISOString(), last_attempt_at: null, next_sync_at: null, consecutive_failures: 0,
  last_error_code: null, last_error_message: null, pickup_local: '2026-11-16 15:15:00', pickup_gmt_offset: '+03:00', freshness: 'current', sources: ['invoice_awb'],
})

type State = { status: Record<string, unknown>; starts: number; refreshes: number; dhl: string[] }

async function base(page: Page, role = 'manager'): Promise<State> {
  const st: State = { status: IDLE, starts: 0, refreshes: 0, dhl: [] }
  await page.addInitScript((r) => {
    sessionStorage.setItem('shippec_session', JSON.stringify({ id: 2, username: `${r}@test`, name: 'Manager', role: r, status: 'approved' }))
    sessionStorage.setItem('auth_token', 'e2e-token')
  }, role)
  page.on('request', (r) => { if (/dhl\.com/i.test(r.url())) st.dhl.push(r.url()) })
  await page.route(/\/api\//, (r) => r.fulfill(ok([])))
  await page.route(/socket\.io/, (r) => r.abort())
  await page.route(/\/api\/shipment-tracking\/summary/, (r) => r.fulfill(ok({
    counts: { total: 14439, active: 14439, in_transit: 287, out_for_delivery: 5, delivered: 4698, delivered_recent: 4698, problem: 121, exception: 55, on_hold: 58, customs: 76,
      pre_transit: 633, not_synced: 8688, waiting_sync: 0, pending_sync: 0, dhl_no_data: 8688, unknown: 7, stale: 0, failed: 0, archived_delivered: 0, all_total: 14439,
      last_synced_at: new Date().toISOString() },
    countries: { origin: [], destination: [] },
    integration: { enabled: true, env: 'production', usable: true, syncEnabled: true, syncIntervalMinutes: 30, features: { tracking: true, trackingLookup: true } },
  })))
  await page.route(/\/api\/shipment-tracking(\?.*)?$/, (r) => r.fulfill(ok({ items: ['6917951235', '3073884752'].map((a, i) => item(a, i)), pagination: { page: 1, limit: 20, total: 2, totalPages: 1 } })))
  await page.route(/\/api\/shipment-tracking\/sync-all$/, (r) => {
    if (r.request().method() === 'POST') {
      st.starts++
      st.status = { ...IDLE, run: RUN }
      return r.fulfill(ok({ started: true, already_running: false, nothing_to_sync: false, run_id: 31, queued: 1500, status: st.status }, 201))
    }
    return r.fulfill(ok(st.status))
  })
  await page.route(/\/api\/shipment-tracking\/7014129032$/, (r) => r.fulfill(ok({
    ...item('7014129032', 5, true), shipment_description: 'DOCUMENTS', total_weight: 22.796, weight_unit: 'imperial', shipment_timestamp: '2026-11-12T10:17:00', pieces: [],
    events: [{ id: 1, raw_status: 'OK', normalized_status: 'DELIVERED', description: 'Delivered', remark: null, next_steps: null, location: 'Jeddah-SA', location_code: 'JED', city: 'JEDDAH', country_code: 'SA', event_date: '2026-11-22', event_time: '12:13:00', gmt_offset: '+03:00', event_at: '2026-11-22T09:13:00Z', signed_by: null, sequence: 0 }],
    refresh_cooldown_seconds: 60,
  })))
  await page.route(/\/api\/shipment-tracking\/7014129032\/refresh$/, (r) => { st.refreshes++; return r.fulfill(json({ success: false, error: { code: 'TRACKING_ALREADY_DELIVERED', message: 'x' } }, 409)) })
  return st
}

async function noHorizontalScroll(page: Page, label: string) {
  const r = await page.evaluate(() => ({ scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth }))
  expect(r.scrollW, `${label}: no horizontal page scroll`).toBeLessThanOrEqual(r.innerW + 1)
}

test.use({ launchOptions: { slowMo: 0 }, video: 'off', trace: 'off', actionTimeout: 10_000 })

for (const [w, h] of [[1440, 900], [768, 1024], [390, 844]] as const) {
  test(`«تحديث كل البوليصات من DHL» at ${w}px (manager): confirmation → progress → honest summary; the automatic sweep is stated; nothing reaches DHL`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h })
    const st = await base(page)
    await page.goto('/shipment-tracking')
    const bar = page.getByTestId('tracking-actions')
    await expect(bar.getByRole('button')).toHaveText(['تحديث كل البوليصات من DHL']) // manager: this action only
    const btn = page.getByTestId('update-all-button')
    const box = (await btn.boundingBox())!
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(w + 0.5)
    expect(box.height).toBeGreaterThanOrEqual(44)
    expect(await btn.evaluate((e) => e.scrollWidth <= e.clientWidth + 1)).toBe(true)
    await expect(page.getByTestId('auto-sweep-note')).toContainText('التحديث التلقائي من DHL كل 15 دقيقة')
    await noHorizontalScroll(page, `${w}px idle`)
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/update-all-${w}-idle.png` })

    await btn.click()
    const dialog = page.getByTestId('update-all-dialog')
    await expect(dialog.getByTestId('update-all-eligible')).toContainText('1,121')
    await expect(dialog.getByTestId('update-all-delivered')).toContainText('4,698')
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/update-all-${w}-dialog.png` })
    await dialog.getByTestId('update-all-start').dblclick()
    await expect(dialog).toBeHidden()
    expect(st.starts).toBe(1)

    const progress = page.getByTestId('update-all-progress')
    await expect(progress).toContainText('جاري تحديث البوليصات من DHL...')
    await expect(progress.getByTestId('update-all-processed')).toContainText('تمت معالجة 250 من 1,500')
    await expect(progress.getByTestId('update-all-processed')).toContainText('16.7%')
    await expect(btn).toBeDisabled()
    await noHorizontalScroll(page, `${w}px progress`)
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/update-all-${w}-progress.png` })

    st.status = { ...IDLE, run: DONE }
    const done = page.getByTestId('update-all-done')
    await expect(done).toBeVisible({ timeout: 10_000 })
    await expect(done).toHaveAttribute('data-outcome', 'with_failures')
    await expect(done).toContainText('اكتمل تحديث البوليصات من DHL — تعذر تحديث 8')
    await done.getByText(/البوالص التي تعذر تحديثها/).click()
    await expect(done.getByRole('link', { name: '0123456789' })).toHaveAttribute('href', '/shipment-tracking/0123456789')
    await expect(btn).toBeEnabled()
    await noHorizontalScroll(page, `${w}px done`)
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/update-all-${w}-done.png`, fullPage: true })
    expect(st.dhl).toEqual([])
  })
}

test('a delivered shipment: «تم التسليم — حالة نهائية», no refresh request', async ({ page }) => {
  const st = await base(page, 'admin')
  await page.goto('/shipment-tracking/7014129032')
  const final = page.getByTestId('refresh-delivered')
  await expect(final).toBeVisible()
  await expect(final).toBeDisabled()
  await expect(final).toContainText('تم التسليم — حالة نهائية')
  await expect(page.getByRole('button', { name: /تحديث الحالة من DHL/ })).toHaveCount(0)
  await final.click({ force: true })
  expect(st.refreshes).toBe(0)
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/update-all-delivered-details.png` })
})

test('employee: no «تحديث كل البوليصات» button (the Backend refuses it too)', async ({ page }) => {
  await base(page, 'employee')
  await page.goto('/shipment-tracking')
  await expect(page.locator('[data-tracking-awb]:visible').first()).toBeVisible()
  await expect(page.getByTestId('update-all-button')).toHaveCount(0)
})
