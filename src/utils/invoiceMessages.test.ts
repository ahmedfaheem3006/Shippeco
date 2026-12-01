import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  buildInvoicePaymentWhatsAppMessage,
  buildShipmentTrackingWhatsAppMessage,
  dhlTrackingUrl,
  invoiceShipmentAwb,
  isValidDhlAwb,
} from './invoiceMessages'
import { applyWaTemplate, normalizeWaTemplates, sanitizeWaTemplate, type WaTemplateKey } from './whatsappTemplates'
import { storageKeys } from './storage'
import type { Invoice } from './models'

const REMOVED = 'سيتم إرسال بوليصة الشحن بعد إتمام الدفع'
// The «طلب دفع» template as stored in production before migration 051.
const LEGACY_UNPAID = 'مرحباً {اسم_العميل} 👋\n\nنشكرك على تواصلك مع شيب بيك 🚀\n\n🧾 *الفاتورة رقم:* #{رقم_الفاتورة}\n💰 *المبلغ:* {المبلغ} ر.س\n⏳ *الحالة:* بانتظار الدفع\n{رابط_الدفع}\n\n⚠️ سيتم إرسال بوليصة الشحن بعد إتمام الدفع.\n\nشكراً لثقتك 🌟'

const EXPECTED_PAYMENT = [
  'مرحباً نوف سالم 👋',
  '',
  'نشكرك على تواصلك مع شيب بيك 🚀',
  '',
  '🧾 *الفاتورة رقم:* #DH3485',
  '💰 *المبلغ:* 457.00 ر.س',
  '⏳ *الحالة:* بانتظار الدفع',
  'https://is.gd/1WYxsq',
  '',
  'شكراً لثقتك 🌟',
].join('\n')

const payment = (over: Partial<Parameters<typeof buildInvoicePaymentWhatsAppMessage>[0]> = {}) =>
  buildInvoicePaymentWhatsAppMessage({ customerName: 'نوف سالم', invoiceNumber: 'DH3485', amount: 457, status: 'unpaid', paymentLink: 'https://is.gd/1WYxsq', ...over })

beforeEach(() => localStorage.clear())
afterEach(() => localStorage.clear())

describe('«طلب دفع» — the payment request WhatsApp message', () => {
  it('exact text: name, number, amount, status, the real link — and no «سيتم إرسال بوليصة الشحن» line', () => {
    const msg = payment()
    expect(msg).toBe(EXPECTED_PAYMENT)
    expect(msg).not.toContain(REMOVED)
    expect(msg).not.toContain('⚠')
    expect(msg).toContain('مرحباً نوف سالم 👋')
    expect(msg).toContain('🧾 *الفاتورة رقم:* #DH3485')
    expect(msg).toContain('💰 *المبلغ:* 457.00 ر.س')
    expect(msg).not.toMatch(/\n{3,}/) // no empty warning line left behind
  })

  it('the real payment status; no link → no link line (never an invented URL)', () => {
    expect(payment({ status: 'partial' })).toContain('⏳ *الحالة:* مدفوعة جزئياً')
    expect(payment({ status: 'paid', paymentLink: '' })).toContain('⏳ *الحالة:* مدفوعة')
    const noLink = payment({ status: 'paid', paymentLink: '' })
    expect(noLink).not.toMatch(/https?:/)
    expect(noLink).toBe(EXPECTED_PAYMENT.replace('بانتظار الدفع', 'مدفوعة').replace('https://is.gd/1WYxsq\n', ''))
  })

  it('a template cached in this browser before the change (with the warning line) is cleaned the same way', () => {
    localStorage.setItem(storageKeys.waTemplates, JSON.stringify({ unpaid: LEGACY_UNPAID }))
    expect(payment()).toBe(EXPECTED_PAYMENT)
    // the existing «مطالبة واتساب» send path uses the same template + cleanup
    const inv = { id: '9', invoice_number: 'DH3485', client: 'نوف سالم', price: 457, status: 'unpaid', date: '2026-12-01', paymentUrl: 'https://is.gd/1WYxsq' } as unknown as Invoice
    expect(applyWaTemplate('unpaid', inv)).toBe(EXPECTED_PAYMENT)
    expect(normalizeWaTemplates({ unpaid: LEGACY_UNPAID }).unpaid).not.toContain(REMOVED)
    expect(sanitizeWaTemplate('custom' as unknown as WaTemplateKey, 'أ\r\n\r\n⚠ سيتم إرسال بوليصة الشحن بعد إتمام الدفع.\r\n\r\nب')).toBe('أ\r\n\r\nب')
  })
})

describe('«نسخ رسالة البوليصة وتتبعها» — the shipment & tracking message', () => {
  const EXPECTED = `عزيزي العميل،
نحن سعداء بإبلاغكم أنه قد تم إصدار بوليصة الشحن الخاصة بكم بنجاح! 🎉

تفاصيل الشحن
رقم البوليصة: *8223571230*
يمكنكم تتبع شحنتكم عبر الرابط التالي:
https://www.dhl.com/sa-ar/home/tracking.html?tracking-id=8223571230

نحن هنا لمساعدتكم في أي استفسارات أو احتياجات أخرى قد تكون لديكم. لا تترددوا في التواصل معنا!

• ملاحظة: تم تسجيل الوزن والأبعاد بناءً على المعلومات المقدمة، في حال وجود فرق بعد مراجعة DHL يتحمل العميل دفع الفرق حسب الشروط والأحكام المذكورة في الفاتورة.

فريق SHIPPEC يتمنى لكم يومًا سعيدًا! 🌟`

  it('exact text with the invoice AWB in both places', () => {
    const msg = buildShipmentTrackingWhatsAppMessage('8223571230')
    expect(msg).toBe(EXPECTED)
    expect(msg).toContain('رقم البوليصة: *8223571230*')
    expect(msg).toContain('https://www.dhl.com/sa-ar/home/tracking.html?tracking-id=8223571230')
    expect(msg.match(/\d{10}/g)).toEqual(['8223571230', '8223571230']) // no other AWB
    expect(buildShipmentTrackingWhatsAppMessage('1234567890')).not.toContain('8223571230')
    expect(dhlTrackingUrl('1234567890')).toBe('https://www.dhl.com/sa-ar/home/tracking.html?tracking-id=1234567890')
  })

  it('only a real 10-digit DHL AWB of the invoice — never a piece id, reference or invoice number', () => {
    expect(isValidDhlAwb('8223571230')).toBe(true)
    for (const bad of ['', 'JD014600012345678901', 'DH3485', '822357123', '82235712301', 'SHP-77', null, undefined]) expect(isValidDhlAwb(bad)).toBe(false)
    expect(invoiceShipmentAwb({ awb: ' 8223571230 ', carrier: 'DHL Express' })).toBe('8223571230')
    expect(invoiceShipmentAwb({ awb: '8223571230', carrier: 'DHL' })).toBe('8223571230')
    expect(invoiceShipmentAwb({ awb: '', carrier: 'DHL Express' })).toBeNull()
    expect(invoiceShipmentAwb({ awb: '8223571230', carrier: 'Aramex' })).toBeNull()
    expect(invoiceShipmentAwb(null)).toBeNull()
    expect(() => buildShipmentTrackingWhatsAppMessage('')).toThrow('لا توجد بوليصة شحن مرتبطة بهذه الفاتورة')
  })
})
