import { toast } from 'react-hot-toast'
import { invoiceService } from '../services/invoiceService'
import { ClipboardUnavailableError, copyText } from './clipboard'
import {
  NO_SHIPMENT_AWB_MESSAGE,
  buildInvoicePaymentWhatsAppMessage,
  buildShipmentTrackingWhatsAppMessage,
  invoiceShipmentAwb,
} from './invoiceMessages'

/**
 * The copy actions shared by the invoices table and the invoice details modal.
 * Both read the CURRENT invoice from the server first (never the table row),
 * copy, and never open WhatsApp, navigate, change the invoice or create a
 * payment link.
 */

export const PAYMENT_MESSAGE_COPIED = 'تم نسخ رسالة المطالبة بنجاح'
export const PAYMENT_MESSAGE_FAILED = 'تعذر نسخ الرسالة'
export const SHIPMENT_MESSAGE_COPIED = 'تم نسخ رسالة البوليصة والتتبع بنجاح'
export const SHIPMENT_MESSAGE_FAILED = 'تعذر نسخ رسالة البوليصة'
export const NO_PAYMENT_LINK_MESSAGE = 'لا يوجد رابط دفع لهذه الفاتورة بعد — أنشئه من «رابط دفع» أو «Paymob» في تفاصيل الفاتورة ثم انسخ الرسالة'
export const RETURNED_NO_PAYMENT_MESSAGE = 'الفاتورة مرتجعة — لا توجد مطالبة دفع'

/** A reason the message cannot be built (shown as is). */
export class InvoiceMessageError extends Error {}

/** The invoice's existing, still-open Paymob link ('' = none). Read-only. */
export async function findExistingPaymentLink(invoiceId: string | number): Promise<string> {
  const { api } = await import('./apiClient')
  type LinkRow = { payment_url?: string; payment_link?: string; payment_url_full?: string }
  const res = await api.get<{ links?: LinkRow[]; data?: { links?: LinkRow[] } }>(`/paymob/links?invoice_id=${encodeURIComponent(String(invoiceId))}&status=pending&limit=1`)
  const links = res?.links || res?.data?.links || []
  const link = links[0]
  return link ? String(link.payment_url || link.payment_link || link.payment_url_full || '') : ''
}

export async function buildPaymentMessageForInvoice(invoiceId: string | number): Promise<string> {
  const inv = await invoiceService.getInvoice(String(invoiceId), { fresh: true })
  if (inv.status === 'returned') throw new InvoiceMessageError(RETURNED_NO_PAYMENT_MESSAGE)
  const price = Number(inv.price || 0)
  const paid = Number(inv.paid_amount ?? inv.partialPaid ?? 0) || 0
  const remaining = inv.status === 'paid' ? 0 : Math.max(0, price - paid)
  let paymentLink = ''
  if (remaining > 0) {
    paymentLink = await findExistingPaymentLink(inv.id)
    if (!paymentLink) throw new InvoiceMessageError(NO_PAYMENT_LINK_MESSAGE)
  }
  return buildInvoicePaymentWhatsAppMessage({
    customerName: inv.client || 'العميل',
    invoiceNumber: String(inv.invoice_number || inv.id),
    amount: price,
    status: inv.status,
    paymentLink,
  })
}

export async function buildShipmentMessageForInvoice(invoiceId: string | number): Promise<string> {
  const inv = await invoiceService.getInvoice(String(invoiceId), { fresh: true })
  const awb = invoiceShipmentAwb(inv)
  if (!awb) throw new InvoiceMessageError(NO_SHIPMENT_AWB_MESSAGE)
  return buildShipmentTrackingWhatsAppMessage(awb)
}

async function copyWithToasts(build: Promise<string>, ok: string, failed: string, toastId: string): Promise<boolean> {
  try {
    await copyText(build)
    toast.success(ok, { id: toastId })
    return true
  } catch (err) {
    const msg = err instanceof InvoiceMessageError ? err.message : failed
    if (!(err instanceof InvoiceMessageError) && !(err instanceof ClipboardUnavailableError)) console.warn('[copy message]', err)
    toast.error(msg, { id: toastId })
    return false
  }
}

/** «نسخ رسالة مطالبة الواتس» */
export function copyInvoicePaymentMessage(invoiceId: string | number): Promise<boolean> {
  return copyWithToasts(buildPaymentMessageForInvoice(invoiceId), PAYMENT_MESSAGE_COPIED, PAYMENT_MESSAGE_FAILED, `copy-pay-${invoiceId}`)
}

/** «نسخ رسالة البوليصة وتتبعها» */
export function copyShipmentTrackingMessage(invoiceId: string | number): Promise<boolean> {
  return copyWithToasts(buildShipmentMessageForInvoice(invoiceId), SHIPMENT_MESSAGE_COPIED, SHIPMENT_MESSAGE_FAILED, `copy-awb-${invoiceId}`)
}
