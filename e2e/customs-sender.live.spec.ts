import { expect, test, type Browser, type Page } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

/**
 * LIVE regression of «تنزيل PDF الجمارك» and the invoice Shipper name:
 * real browser ↔ real local backend ↔ real PostgreSQL ↔ the real customs PDF.
 *
 *  1. «إنشاء فاتورة جديدة» → «بيانات المرسل (Shipper)» → «الاسم» is saved as the
 *     invoice's sender; View Invoice shows it; the customs button is enabled; the
 *     downloaded «C.C {AWB}.pdf» carries that name, the AWB (leading zero kept) and
 *     the invoice creation date. Editing the name and saving → the next PDF carries
 *     the new name, never the old one.
 *  2. A historical invoice whose sender exists only as a «المرسل (SHIPPER)» block in
 *     its details (between two «المستلم (RECEIVER)» blocks, no structured sender) is
 *     downloadable without editing it, and the PDF names the shipper, not the receiver.
 *
 * Synthetic data only, local backend only:
 *   (Backend) PORT=3100 DATABASE_URL=<local scratch db> ADMIN_EMAIL=... ADMIN_PASSWORD=... npx tsx src/index.ts
 *   E2E_LIVE_API=http://127.0.0.1:3100/api E2E_ADMIN_EMAIL=... E2E_ADMIN_PASSWORD=... \
 *     VITE_API_URL=http://127.0.0.1:3100/api PW_SLOWMO_MS=0 npx playwright test customs-sender.live --workers=1
 * The PDF text is read with pdfjs-dist from the Backend (E2E_PDFJS overrides the path).
 */

const API = process.env.E2E_LIVE_API || ''
const ADMIN = { email: process.env.E2E_ADMIN_EMAIL || '', password: process.env.E2E_ADMIN_PASSWORD || '' }
const PDFJS = process.env.E2E_PDFJS || path.resolve(process.cwd(), '../Backend/node_modules/pdfjs-dist/legacy/build/pdf.mjs')

test.skip(!/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(API) || !ADMIN.email, 'live e2e: set E2E_LIVE_API (local only) and admin credentials')
test.skip(!fs.existsSync(PDFJS), 'live e2e: pdfjs-dist not found (set E2E_PDFJS)')
test.use({ launchOptions: { slowMo: 0 } })
test.describe.configure({ mode: 'serial' })

type Session = { token: string; user: { id: number; email: string; full_name: string; role: string; status: string } }
type InvoiceRow = { id: number | string; awb?: string | null; sender?: string | null; sender_address?: string | null; details?: string | null }

async function call<T = unknown>(p: string, init: { method?: string; token?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(`${API}${p}`, {
    method: init.method || 'GET',
    headers: { 'Content-Type': 'application/json', ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}) },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  })
  const json = (await res.json().catch(() => ({}))) as { data?: unknown }
  if (!res.ok) throw new Error(`${init.method || 'GET'} ${p} → ${res.status} ${JSON.stringify(json)}`)
  return (json?.data ?? json) as T
}

const PDF_TEXT = `
import { readFileSync } from 'fs';
const pdfjs = await import(process.argv[1]);
const doc = await pdfjs.getDocument({ data: new Uint8Array(readFileSync(0)), disableFontFace: true, verbosity: 0 }).promise;
let out = '';
for (let i = 1; i <= doc.numPages; i++) {
  const tc = await (await doc.getPage(i)).getTextContent();
  for (const it of tc.items) if ('str' in it) out += it.str + (it.hasEOL ? '\\n' : ' ');
}
process.stdout.write(JSON.stringify({ pages: doc.numPages, text: out }));
`
function pdfText(pdf: Buffer): { pages: number; text: string } {
  const out = execFileSync(process.execPath, ['--input-type=module', '-e', PDF_TEXT, pathToFileURL(PDFJS).href], { input: pdf, maxBuffer: 64 * 1024 * 1024 })
  const r = JSON.parse(out.toString('utf8')) as { pages: number; text: string }
  return { pages: r.pages, text: r.text.replace(/\s+/g, ' ') }
}

/** The invoice creation date as the declaration prints it (DD/MM/YYYY, Saudi Arabia time). */
const todayRiyadh = () => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Riyadh', day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date())
/** A fresh AWB with a leading zero (kept as text end to end). */
const awbSeq = (n: number) => `0${String(Date.now() + n).slice(-9)}`

async function openAs(browser: Browser, s: Session, p: string) {
  const context = await browser.newContext({ viewport: { width: 1366, height: 900 }, acceptDownloads: true })
  await context.addInitScript(([token, user]) => {
    sessionStorage.setItem('auth_token', token as string)
    sessionStorage.setItem('shippec_session', JSON.stringify(user))
  }, [s.token, { id: s.user.id, username: s.user.email, name: s.user.full_name, role: s.user.role, status: s.user.status }])
  const page = await context.newPage()
  // This test must never reach a production host.
  await page.route(/railway\.app|shippec\.com|workers\.dev|daftra\.com/, (r) => r.abort())
  await page.goto(p)
  return page
}

async function findInvoice(token: string, awb: string) {
  type List = InvoiceRow[] | { invoices?: InvoiceRow[]; rows?: InvoiceRow[]; items?: InvoiceRow[] }
  const list = await call<List>(`/invoices?search=${encodeURIComponent(awb)}&limit=5`, { token })
  const rows: InvoiceRow[] = Array.isArray(list) ? list : list?.invoices ?? list?.rows ?? list?.items ?? []
  const inv = rows.find((r) => String(r.awb) === awb)
  expect(inv, `invoice with AWB ${awb}`).toBeTruthy()
  return call<InvoiceRow>(`/invoices/${inv!.id}?strict=1`, { token })
}

async function openView(page: Page, id: number, awb: string) {
  if (!/\/invoices(\?|$)/.test(page.url())) await page.goto('/invoices')
  const search = page.getByPlaceholder('بحث بالاسم، الجوال، رقم الفاتورة، رقم دفترة...')
  await search.fill(awb)
  await page.getByTestId(`invoice-actions-${id}`).getByRole('button', { name: 'عرض' }).click()
  await expect(page.getByTestId('invoice-view-customs-pdf')).toBeVisible()
}

async function downloadCustoms(page: Page) {
  const btn = page.getByTestId('invoice-view-customs-pdf-button')
  await expect(btn).toBeEnabled()
  await expect(btn).not.toHaveAttribute('aria-disabled', 'true')
  await expect(page.getByTestId('invoice-view-customs-pdf-reason')).toHaveCount(0)
  await expect(page.getByText(/اسم المرسل غير موجود/)).toHaveCount(0)
  const [download] = await Promise.all([page.waitForEvent('download'), btn.click()])
  const file = await download.path()
  return { filename: download.suggestedFilename(), pdf: fs.readFileSync(file!) }
}

let admin: Session

test.beforeAll(async () => {
  admin = await call<Session>('/auth/login', { method: 'POST', body: { email: ADMIN.email, password: ADMIN.password } })
})

test('the Shipper name typed in «إنشاء فاتورة جديدة» reaches the customs PDF, and an edited name replaces it in the next PDF', async ({ browser }) => {
  const awb = awbSeq(1)
  const page = await openAs(browser, admin, '/new-invoice')
  await page.getByRole('button', { name: /إدخال يدوي مباشر/ }).click()
  await page.getByPlaceholder('ابحث عن العميل بالاسم...').fill('E2E Customs Client')
  await page.getByPlaceholder('أو ابحث برقم الجوال...').fill('0550000101')
  await page.getByPlaceholder('0.00').first().fill('150')
  await page.getByPlaceholder('XXXXXXXXXX').fill(awb)

  const sameAsClient = page.locator('div', { has: page.getByText('نفس بيانات العميل للإرسال (Shipper = Client)', { exact: true }) }).last().locator('input[type="checkbox"]')
  await sameAsClient.uncheck()
  await page.getByPlaceholder('الاسم', { exact: true }).fill('  Giulia E2E Mittente ')
  await page.getByPlaceholder('الجوال', { exact: true }).fill('+39 000 111 2222')
  await page.getByPlaceholder('العنوان كاملاً', { exact: true }).fill('Via Esempio 1, 20100 Milano, Italy')
  await page.getByPlaceholder('الاسم الكامل').fill('E2E Receiver')
  await page.getByRole('button', { name: /إصدار الفاتورة النهائية/ }).click()
  await page.waitForURL(/\/invoices(\?|$)/)

  const saved = await findInvoice(admin.token, awb)
  expect(saved.sender).toBe('Giulia E2E Mittente')
  expect(saved.sender_address).toBe('Via Esempio 1, 20100 Milano, Italy')

  await openView(page, Number(saved.id), awb)
  await expect(page.getByTestId('invoice-view-modal').getByText('Giulia E2E Mittente', { exact: true }).first()).toBeVisible()
  const first = await downloadCustoms(page)
  expect(first.filename).toBe(`C.C ${awb}.pdf`)
  expect(first.pdf.subarray(0, 5).toString('latin1')).toBe('%PDF-')
  const t1 = pdfText(first.pdf)
  expect(t1.pages).toBe(3)
  expect(t1.text).toContain('Giulia E2E Mittente')
  expect(t1.text).toContain(awb)
  expect(t1.text).toContain(todayRiyadh())
  await expect(page.getByTestId('invoice-view-customs-pdf')).toBeVisible() // the modal stays open

  // Edit the Shipper name and save — no page reload.
  await page.getByTestId('invoice-view-modal').getByRole('button', { name: 'تعديل', exact: true }).click()
  const nameField = page.getByPlaceholder('الاسم', { exact: true })
  await expect(nameField).toHaveValue('Giulia E2E Mittente')
  await nameField.fill('Marco E2E Nuovo')
  await page.getByRole('button', { name: 'حفظ التعديلات' }).click()
  await expect(page.getByRole('button', { name: 'حفظ التعديلات' })).toHaveCount(0)
  await expect.poll(async () => (await call<InvoiceRow>(`/invoices/${saved.id}?strict=1`, { token: admin.token })).sender).toBe('Marco E2E Nuovo')

  await openView(page, Number(saved.id), awb)
  await expect(page.getByTestId('invoice-view-modal').getByText('Marco E2E Nuovo', { exact: true }).first()).toBeVisible()
  const second = await downloadCustoms(page)
  expect(second.filename).toBe(`C.C ${awb}.pdf`)
  const t2 = pdfText(second.pdf)
  expect(t2.text).toContain('Marco E2E Nuovo')
  expect(t2.text).not.toContain('Giulia E2E Mittente')
  expect(t2.text).toContain(awb)
  expect(t2.text).toContain(todayRiyadh())
  await page.context().close()
})

test('a historical invoice with its sender only in a «المرسل (SHIPPER)» notes block downloads without editing, naming the shipper (not the receiver)', async ({ browser }) => {
  const awb = awbSeq(2)
  const created = await call<{ id: number }>('/invoices', {
    method: 'POST', token: admin.token,
    body: {
      client_name: 'E2E Legacy Client', phone: '0550000102', awb, carrier: 'DHL Express', total: 90, status: 'unpaid',
      details: [
        'المستلم (RECEIVER)', 'الاسم: E2E Legacy Receiver', 'الجوال: 0550000102', 'العنوان: Jeddah', 'الدولة: Saudi Arabia', '',
        'المرسل (SHIPPER)', 'الاسم: Sofia E2E Legacy', '',
        'المستلم (RECEIVER)', 'الدولة: Saudi Arabia',
      ].join('\n'),
    },
  })
  const before = await call<InvoiceRow>(`/invoices/${created.id}?strict=1`, { token: admin.token })
  expect(before.sender ?? null).toBeNull() // no structured sender, exactly like the historical invoices

  const page = await openAs(browser, admin, '/invoices')
  await openView(page, Number(created.id), awb)
  await expect(page.getByTestId('invoice-view-modal').getByText(/الاسم: Sofia E2E Legacy/).first()).toBeVisible()
  // The origin cannot be proven without a sender address → a reminder, not a block.
  await expect(page.getByTestId('invoice-view-customs-pdf-notice')).toBeVisible()
  const { filename, pdf } = await downloadCustoms(page)
  expect(filename).toBe(`C.C ${awb}.pdf`)
  const t = pdfText(pdf)
  expect(t.text).toContain('Sofia E2E Legacy')
  expect(t.text).not.toContain('E2E Legacy Receiver')
  expect(t.text).not.toContain('E2E Legacy Client')
  expect(t.text).toContain(awb)

  // Nothing about the invoice was written by viewing / downloading.
  const after = await call<InvoiceRow>(`/invoices/${created.id}?strict=1`, { token: admin.token })
  expect(after.sender ?? null).toBeNull()
  expect(after.details).toBe(before.details)
  await page.context().close()
})
