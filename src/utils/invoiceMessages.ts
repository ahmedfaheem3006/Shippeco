import type { Invoice } from './models'
import { applyWaTemplate } from './whatsappTemplates'

/**
 * The ONE place the two copyable invoice messages are built. The invoices
 * table, the invoice details modal and «مطالبة واتساب» all go through here, so
 * they can never drift apart.
 */

export type PaymentMessageInput = {
  customerName: string
  invoiceNumber: string
  /** Final invoice amount (ر.س). */
  amount: number
  status: Invoice['status']
  /** An EXISTING link of this invoice ('' = none). Never invented here. */
  paymentLink: string
}

/**
 * «طلب دفع» — the payment request WhatsApp message. Uses the «طلب دفع»
 * template (Settings → قوالب واتساب; default below), so a copied message and a
 * sent one are identical.
 *
 *   مرحباً {اسم_العميل} 👋
 *
 *   نشكرك على تواصلك مع شيب بيك 🚀
 *
 *   🧾 *الفاتورة رقم:* #{رقم_الفاتورة}
 *   💰 *المبلغ:* {المبلغ} ر.س
 *   ⏳ *الحالة:* {حالة_الدفع}
 *   {رابط_الدفع}
 *
 *   شكراً لثقتك 🌟
 */
export function buildInvoicePaymentWhatsAppMessage(input: PaymentMessageInput): string {
  const inv = {
    id: input.invoiceNumber,
    invoice_number: input.invoiceNumber,
    client: input.customerName,
    price: input.amount,
    status: input.status,
    date: '',
    paymentUrl: input.paymentLink,
  } as unknown as Invoice
  return applyWaTemplate('unpaid', inv)
}

/** A DHL Express waybill: exactly 10 digits. */
export function isValidDhlAwb(awb: unknown): awb is string {
  return typeof awb === 'string' && /^\d{10}$/.test(awb.trim())
}

export function dhlTrackingUrl(awb: string): string {
  return `https://www.dhl.com/sa-ar/home/tracking.html?tracking-id=${awb}`
}

export const NO_SHIPMENT_AWB_MESSAGE = 'لا توجد بوليصة شحن مرتبطة بهذه الفاتورة'

/** The invoice's own DHL AWB, or null — never a piece id, draft id or reference. */
export function invoiceShipmentAwb(inv: Pick<Invoice, 'awb' | 'carrier'> | null | undefined): string | null {
  if (!inv) return null
  const awb = String(inv.awb ?? '').trim()
  const carrier = String(inv.carrier ?? '')
  if (!isValidDhlAwb(awb)) return null
  if (carrier && !/dhl/i.test(carrier)) return null
  return awb
}

/** «تم إصدار بوليصة الشحن» — the shipment & tracking WhatsApp message. */
export function buildShipmentTrackingWhatsAppMessage(awb: string): string {
  if (!isValidDhlAwb(awb)) throw new Error(NO_SHIPMENT_AWB_MESSAGE)
  const a = awb.trim()
  return [
    'عزيزي العميل،',
    'نحن سعداء بإبلاغكم أنه قد تم إصدار بوليصة الشحن الخاصة بكم بنجاح! 🎉',
    '',
    'تفاصيل الشحن',
    `رقم البوليصة: *${a}*`,
    'يمكنكم تتبع شحنتكم عبر الرابط التالي:',
    dhlTrackingUrl(a),
    '',
    'نحن هنا لمساعدتكم في أي استفسارات أو احتياجات أخرى قد تكون لديكم. لا تترددوا في التواصل معنا!',
    '',
    '• ملاحظة: تم تسجيل الوزن والأبعاد بناءً على المعلومات المقدمة، في حال وجود فرق بعد مراجعة DHL يتحمل العميل دفع الفرق حسب الشروط والأحكام المذكورة في الفاتورة.',
    '',
    'فريق SHIPPEC يتمنى لكم يومًا سعيدًا! 🌟',
  ].join('\n')
}
