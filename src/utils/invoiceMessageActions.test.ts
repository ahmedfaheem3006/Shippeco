import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const svc = vi.hoisted(() => ({ getInvoice: vi.fn() }))
vi.mock('../services/invoiceService', () => ({ invoiceService: svc }))
const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn() }))
vi.mock('./apiClient', () => ({ api }))
const paymob = vi.hoisted(() => ({ createPaymentLink: vi.fn() }))
vi.mock('../services/paymobService', () => paymob)
const toasts = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
vi.mock('react-hot-toast', () => ({ toast: toasts }))

import { copyInvoicePaymentMessage, copyShipmentTrackingMessage } from './invoiceMessageActions'

const writeText = vi.fn()
const INV = { id: '3485', invoice_number: 'DH3485', client: 'نوف سالم', phone: '0552054914', price: 457, paid_amount: 0, status: 'unpaid', awb: '8223571230', carrier: 'DHL Express', date: '2026-12-01' }

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
  writeText.mockResolvedValue(undefined)
  svc.getInvoice.mockResolvedValue(INV)
  api.get.mockResolvedValue({ links: [{ id: 7, status: 'pending', payment_url: 'https://is.gd/1WYxsq' }] })
})
afterEach(() => { Reflect.deleteProperty(navigator, 'clipboard') })

describe('«نسخ رسالة مطالبة الواتس»', () => {
  it('reads the CURRENT invoice + its existing open link, copies the message, shows the toast — nothing created, sent or opened', async () => {
    const open = vi.spyOn(window, 'open').mockImplementation(() => null)
    expect(await copyInvoicePaymentMessage('3485')).toBe(true)
    expect(svc.getInvoice).toHaveBeenCalledWith('3485', { fresh: true })
    expect(api.get).toHaveBeenCalledWith('/paymob/links?invoice_id=3485&status=pending&limit=1')
    const copied = writeText.mock.calls[0][0] as string
    expect(copied).toContain('مرحباً نوف سالم 👋')
    expect(copied).toContain('🧾 *الفاتورة رقم:* #DH3485')
    expect(copied).toContain('https://is.gd/1WYxsq')
    expect(copied).not.toContain('سيتم إرسال بوليصة الشحن')
    expect(toasts.success).toHaveBeenCalledWith('تم نسخ رسالة المطالبة بنجاح', expect.anything())
    expect(paymob.createPaymentLink).not.toHaveBeenCalled()
    expect(api.post).not.toHaveBeenCalled()
    expect(api.put).not.toHaveBeenCalled()
    expect(open).not.toHaveBeenCalled()
    open.mockRestore()
  })

  it('no payment link yet → explained, nothing copied, no link created', async () => {
    api.get.mockResolvedValue({ links: [] })
    expect(await copyInvoicePaymentMessage('3485')).toBe(false)
    expect(writeText).not.toHaveBeenCalled()
    expect(paymob.createPaymentLink).not.toHaveBeenCalled()
    expect(toasts.error.mock.calls[0][0]).toContain('لا يوجد رابط دفع لهذه الفاتورة بعد')
  })

  it('a fully paid invoice needs no link («مدفوعة»); a returned one has no payment request', async () => {
    svc.getInvoice.mockResolvedValue({ ...INV, status: 'paid', paid_amount: 457 })
    expect(await copyInvoicePaymentMessage('3485')).toBe(true)
    expect(api.get).not.toHaveBeenCalled()
    expect(writeText.mock.calls[0][0]).toContain('⏳ *الحالة:* مدفوعة')
    svc.getInvoice.mockResolvedValue({ ...INV, status: 'returned' })
    expect(await copyInvoicePaymentMessage('3485')).toBe(false)
    expect(toasts.error).toHaveBeenCalledWith('الفاتورة مرتجعة — لا توجد مطالبة دفع', expect.anything())
  })

  it('the clipboard refuses → «تعذر نسخ الرسالة»', async () => {
    writeText.mockRejectedValue(new Error('denied'))
    Object.defineProperty(document, 'execCommand', { value: vi.fn(() => false), configurable: true })
    expect(await copyInvoicePaymentMessage('3485')).toBe(false)
    expect(toasts.error).toHaveBeenCalledWith('تعذر نسخ الرسالة', expect.anything())
  })
})

describe('«نسخ رسالة البوليصة وتتبعها»', () => {
  it('uses the invoice AWB from the CURRENT data (not the table row)', async () => {
    svc.getInvoice.mockResolvedValue({ ...INV, awb: '1112223334' })
    expect(await copyShipmentTrackingMessage('3485')).toBe(true)
    const copied = writeText.mock.calls[0][0] as string
    expect(copied).toContain('رقم البوليصة: *1112223334*')
    expect(copied).toContain('tracking-id=1112223334')
    expect(copied).not.toContain('8223571230')
    expect(toasts.success).toHaveBeenCalledWith('تم نسخ رسالة البوليصة والتتبع بنجاح', expect.anything())
  })

  it('no AWB → «لا توجد بوليصة شحن مرتبطة بهذه الفاتورة», nothing copied; clipboard failure → «تعذر نسخ رسالة البوليصة»', async () => {
    svc.getInvoice.mockResolvedValue({ ...INV, awb: '' })
    expect(await copyShipmentTrackingMessage('3485')).toBe(false)
    expect(writeText).not.toHaveBeenCalled()
    expect(toasts.error).toHaveBeenCalledWith('لا توجد بوليصة شحن مرتبطة بهذه الفاتورة', expect.anything())
    svc.getInvoice.mockResolvedValue(INV)
    writeText.mockRejectedValue(new Error('denied'))
    Object.defineProperty(document, 'execCommand', { value: vi.fn(() => false), configurable: true })
    expect(await copyShipmentTrackingMessage('3485')).toBe(false)
    expect(toasts.error).toHaveBeenLastCalledWith('تعذر نسخ رسالة البوليصة', expect.anything())
  })
})
