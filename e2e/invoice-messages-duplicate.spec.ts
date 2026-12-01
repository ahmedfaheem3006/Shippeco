import { expect, test, type Page } from '@playwright/test'

/**
 * Invoices — «نسخ رسالة مطالبة الواتس», «نسخ رسالة البوليصة وتتبعها», «نسخ الفاتورة»
 * and «تحميل PDF», at 1440 / 1024 / 768 / 390 / 320 px (table + cards + modal).
 * Every API answer is mocked: nothing reaches a server, Paymob or DHL.
 * Screenshots → PW_SHOTS_DIR.
 */

const SHOTS = process.env.PW_SHOTS_DIR
const ok = (data: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify({ success: true, data }) })

const ROWS = [
  { id: 3485, invoice_number: 'DH3485', client_name: 'نوف سالم', phone: '0552054914', awb: '8223571230', carrier: 'DHL Express', invoice_date: '2026-12-01', payment_status: 0, total: 457, remaining: 457, paid_amount: 0, details: 'إدخال يدوي' },
  { id: 3486, invoice_number: 'DH3486', client_name: 'شركة بدون بوليصة', phone: '0551112222', awb: '', carrier: 'DHL Express', invoice_date: '2026-12-01', payment_status: 2, total: 120, remaining: 0, paid_amount: 120, details: '' },
]
const TEMPLATE = {
  source: { id: 3485, invoice_number: 'DH3485', from_dhl_shipment: false },
  client: { id: 77, name: 'نوف سالم', phone: '0552054914', email: '' }, carrier: 'DHL Express', shipping_type: 'شحن دولي', total: '457.00',
  weight: '17.00', final_weight: '', dimensions: 'inc 16*18*18', payment_method: '', collection_category: 'B', code_type: 'barcode',
  notes: 'المرسل :\nمؤسسة الأمل\n\nالمستلم :\nشركة دبي', shipper: null, receiver: null, items: [],
}

type State = { posts: string[]; dhl: string[]; paymob: string[] }

async function base(page: Page): Promise<State> {
  const st: State = { posts: [], dhl: [], paymob: [] }
  await page.addInitScript(() => {
    sessionStorage.setItem('shippec_session', JSON.stringify({ id: 1, username: 'emp@test', name: 'Emp', role: 'employee', status: 'approved' }))
    sessionStorage.setItem('auth_token', 'e2e-token')
  })
  page.on('request', (r) => {
    if (/dhl\.com|express\.api\.dhl/i.test(r.url())) st.dhl.push(r.url())
    if (/\/api\//.test(r.url()) && r.method() !== 'GET') st.posts.push(`${r.method()} ${new URL(r.url()).pathname}`)
    if (/\/api\/paymob\//.test(r.url())) st.paymob.push(`${r.method()} ${new URL(r.url()).pathname}${new URL(r.url()).search}`)
  })
  await page.route(/\/api\//, (r) => r.fulfill(ok([])))
  await page.route(/socket\.io/, (r) => r.abort())
  await page.route(/\/api\/invoices\/light/, (r) => r.fulfill(ok({ invoices: ROWS, pagination: { page: 1, limit: 50, total: 2, pages: 1 } })))
  await page.route(/\/api\/invoices\/(\d+)(\?.*)?$/, (r) => {
    const id = Number(new URL(r.request().url()).pathname.split('/').pop())
    const row = ROWS.find((x) => x.id === id)!
    return r.fulfill(ok({ ...row, items: [], payments: [] }))
  })
  await page.route(/\/api\/invoices\/\d+\/transfer-receipts/, (r) => r.fulfill(ok([])))
  await page.route(/\/api\/invoices\/3485\/duplicate-template/, (r) => r.fulfill(ok(TEMPLATE)))
  await page.route(/\/api\/invoices\/next-number/, (r) => r.fulfill(ok({ invoice_number: 'DH3487' })))
  await page.route(/\/api\/paymob\/links/, (r) => r.fulfill(ok({ links: [{ id: 5, status: 'pending', payment_url: 'https://is.gd/1WYxsq' }], total: 1 })))
  return st
}

async function noHorizontalScroll(page: Page, label: string) {
  const r = await page.evaluate(() => ({ scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth }))
  expect(r.scrollW, `${label}: no horizontal page scroll`).toBeLessThanOrEqual(r.innerW + 1)
}

async function noOverlap(page: Page, containerTestId: string, label: string) {
  const boxes = await page.getByTestId(containerTestId).locator('button').evaluateAll((els) => els.map((e) => { const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height, t: e.getAttribute('title') } }))
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const a = boxes[i], b = boxes[j]
    const overlap = a.x < b.x + b.w - 0.5 && b.x < a.x + a.w - 0.5 && a.y < b.y + b.h - 0.5 && b.y < a.y + a.h - 0.5
    expect(overlap, `${label}: «${a.t}» overlaps «${b.t}»`).toBe(false)
  }
  return boxes
}

// The OS clipboard on Windows stores line breaks as CRLF whatever the page wrote.
const clip = async (page: Page) => (await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, '\n')

test.use({ launchOptions: { slowMo: 0 }, video: 'off', trace: 'off', actionTimeout: 15_000, permissions: ['clipboard-read', 'clipboard-write'] })

for (const [w, h] of [[1440, 900], [1024, 768], [768, 1024], [390, 844], [320, 640]] as const) {
  test(`invoices at ${w}px: the new actions sit with the others (no overlap, no page scroll); copy → the exact message in the clipboard; nothing sent`, async ({ page }) => {
    test.setTimeout(120_000)
    await page.setViewportSize({ width: w, height: h })
    const st = await base(page)
    await page.goto('/invoices')
    const desktop = w >= 1024
    const actions = desktop ? 'invoice-actions-3485' : 'invoice-card-actions-3485'
    const bar = page.getByTestId(actions)
    await expect(bar).toBeVisible()
    for (const name of ['نسخ رسالة مطالبة الواتس', 'نسخ رسالة البوليصة وتتبعها', 'نسخ الفاتورة', 'تحميل PDF']) await expect(bar.getByRole('button', { name })).toBeVisible()
    const boxes = await noOverlap(page, actions, `${w}px row`)
    for (const b of boxes) expect(b.x + b.w, `${w}px: «${b.t}» inside the viewport`).toBeLessThanOrEqual(desktop ? 100_000 : w + 0.5)
    await noOverlap(page, desktop ? 'invoice-actions-3486' : 'invoice-card-actions-3486', `${w}px row 2`)
    await noHorizontalScroll(page, `${w}px list`)
    if (SHOTS) {
      await bar.scrollIntoViewIfNeeded()
      await (desktop ? page.locator('tr', { has: bar }) : bar.locator('xpath=..')).screenshot({ path: `${SHOTS}/invoices-actions-${w}.png` })
    }

    // «نسخ رسالة مطالبة الواتس»
    await bar.getByRole('button', { name: 'نسخ رسالة مطالبة الواتس' }).click()
    await expect(page.getByText('تم نسخ رسالة المطالبة بنجاح')).toBeVisible()
    const pay = await clip(page)
    expect(pay).toBe('مرحباً نوف سالم 👋\n\nنشكرك على تواصلك مع شيب بيك 🚀\n\n🧾 *الفاتورة رقم:* #DH3485\n💰 *المبلغ:* 457.00 ر.س\n⏳ *الحالة:* بانتظار الدفع\nhttps://is.gd/1WYxsq\n\nشكراً لثقتك 🌟')

    // «نسخ رسالة البوليصة وتتبعها»
    await bar.getByRole('button', { name: 'نسخ رسالة البوليصة وتتبعها' }).click()
    await expect(page.getByText('تم نسخ رسالة البوليصة والتتبع بنجاح')).toBeVisible()
    const awb = await clip(page)
    expect(awb).toContain('رقم البوليصة: *8223571230*')
    expect(awb).toContain('https://www.dhl.com/sa-ar/home/tracking.html?tracking-id=8223571230')

    // no AWB → explained, clipboard untouched
    const bar2 = page.getByTestId(desktop ? 'invoice-actions-3486' : 'invoice-card-actions-3486')
    const noAwb = bar2.getByRole('button', { name: 'لا توجد بوليصة شحن مرتبطة بهذه الفاتورة' })
    await noAwb.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' })) // clear of the fixed bottom bar on phones (the app scrolls smoothly)
    await noAwb.click({ force: true }) // aria-disabled: still clickable, to explain why
    await expect(page.getByText('لا توجد بوليصة شحن مرتبطة بهذه الفاتورة').first()).toBeVisible()
    expect(await clip(page)).toBe(awb)

    expect(st.posts).toEqual([]) // no invoice change, no payment link created
    expect(st.paymob.every((x) => x.startsWith('GET /api/paymob/links'))).toBe(true)
    expect(st.dhl).toEqual([])
    expect(page.url()).toContain('/invoices')
  })
}

test('the invoice details modal: both copy buttons, same messages; fits at 390 and 320 px', async ({ page }) => {
  const st = await base(page)
  for (const [w, h] of [[1440, 900], [390, 844], [320, 640]] as const) {
    await page.setViewportSize({ width: w, height: h })
    await page.goto('/invoices')
    const bar = page.getByTestId(w >= 1024 ? 'invoice-actions-3485' : 'invoice-card-actions-3485')
    await bar.getByRole('button', { name: 'عرض' }).click()
    const row = page.getByTestId('invoice-view-copy-messages')
    await expect(row).toBeVisible()
    await noOverlap(page, 'invoice-view-copy-messages', `${w}px modal`)
    await row.scrollIntoViewIfNeeded()
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/invoice-modal-copy-${w}.png` })
    await page.getByTestId('invoice-view-copy-payment-message').click()
    await expect(page.getByText('تم نسخ رسالة المطالبة بنجاح')).toBeVisible()
    expect(await clip(page)).toContain('🧾 *الفاتورة رقم:* #DH3485')
    expect(await clip(page)).not.toContain('سيتم إرسال بوليصة الشحن')
    await page.getByTestId('invoice-view-copy-shipment-message').click()
    await expect(page.getByText('تم نسخ رسالة البوليصة والتتبع بنجاح')).toBeVisible()
    expect(await clip(page)).toContain('tracking-id=8223571230')
    const box = (await page.getByTestId('invoice-view-copy-shipment-message').boundingBox())!
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(w + 0.5)
  }
  expect(st.posts).toEqual([])
  expect(st.dhl).toEqual([])
})

test('«نسخ الفاتورة» → /new-invoice?copyFrom=3485, pre-filled, survives a reload; nothing created until «إصدار الفاتورة النهائية»', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const st = await base(page)
  await page.goto('/invoices')
  await page.getByTestId('invoice-actions-3485').getByRole('button', { name: 'نسخ الفاتورة' }).click()
  await expect(page).toHaveURL(/\/new-invoice\?copyFrom=3485$/)
  await expect(page.getByTestId('copy-invoice-banner')).toContainText('#DH3485')
  await expect(page.getByPlaceholder('ابحث عن العميل بالاسم...')).toHaveValue('نوف سالم')
  await expect(page.getByPlaceholder('XXXXXXXXXX')).toHaveValue('')
  await expect(page.getByPlaceholder('اكتب الملاحظات والتفاصيل هنا...')).toHaveValue(TEMPLATE.notes)
  await page.reload()
  await expect(page.getByTestId('copy-invoice-banner')).toContainText('#DH3485')
  await expect(page.getByPlaceholder('ابحث عن العميل بالاسم...')).toHaveValue('نوف سالم')
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/invoice-copy-form.png`, fullPage: true })
  expect(st.posts).toEqual([])
})

test('a new blank invoice: the notes start as «المرسل :» / empty line / «المستلم :»', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await base(page)
  await page.goto('/new-invoice')
  await page.getByRole('button', { name: /إدخال يدوي مباشر/ }).click()
  await expect(page.getByPlaceholder('اكتب الملاحظات والتفاصيل هنا...')).toHaveValue('المرسل :\n\nالمستلم :')
  if (SHOTS) await page.getByPlaceholder('اكتب الملاحظات والتفاصيل هنا...').screenshot({ path: `${SHOTS}/new-invoice-notes.png` })
})

test('«تحميل PDF» from the table: busy state at once, a real application/pdf download, the next click is instant', async ({ page }) => {
  test.setTimeout(120_000)
  await page.setViewportSize({ width: 1440, height: 900 })
  await base(page)
  await page.goto('/invoices')
  const btn = page.getByTestId('invoice-actions-3485').getByTestId('invoice-pdf')
  const t0 = Date.now()
  const dl = page.waitForEvent('download')
  await btn.click()
  await expect(btn).toHaveAttribute('aria-busy', 'true')
  const d = await dl
  const first = Date.now() - t0
  expect(d.suggestedFilename()).toBe('invoice-DH3485.pdf')
  const fs = await import('node:fs')
  const bytes = fs.readFileSync((await d.path())!)
  expect(bytes.subarray(0, 5).toString()).toBe('%PDF-')
  await expect(btn).not.toHaveAttribute('aria-busy', 'true')
  const t1 = Date.now()
  const dl2 = page.waitForEvent('download')
  await btn.click()
  await dl2
  const second = Date.now() - t1
  console.log(`PDF click→download: first ${first} ms, second ${second} ms, ${bytes.length} bytes`)
  expect(second).toBeLessThan(first)
})
