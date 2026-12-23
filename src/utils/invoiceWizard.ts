import type { Invoice, InvoiceItem, InvoiceStatus } from './models'
import { dailyDecimalInput, parseDailyDecimal } from './dailyReport'

export type WizardMode = 'calc' | 'direct'
export type WizardStep = 0 | 1 | 2

export type InvoiceDraftInput = {
  client: string
  phone: string
  clientEmail: string
  /** clients.id of a customer chosen by id (quick add). Unset → the Backend
   *  links the invoice by name + phone, as before (customerIdentity.ts). */
  clientId?: number
  collection_category?: string
  itemType: string
  carrier: string
  awb: string
  price: string
  dhlCost: string
  weight: string
  final_weight: string
  dimensions: string
  /** "القيمة بالتقرير اليومي" as typed ("" = not entered). */
  dailyReportValue: string
  /** "الوزن بالتقرير اليومي" (كجم) as typed ("" = not entered). */
  dailyReportWeight: string
  date: string
  status: InvoiceStatus
  partialPaid: string
  payment: string
  codeType: 'barcode' | 'qrcode'
  details: string
  shipperSameAsClient: boolean
  shipperName: string
  shipperPhone: string
  shipperAddress: string
  receiverName: string
  receiverPhone: string
  receiverAddress: string
  receiverCountry: string
  transferReceiptUrl: string
  items?: InvoiceItem[]
  confirmReversal?: boolean
  reversalReason?: string
}

export function createNewInvoiceDraftInput(todayIso: string): InvoiceDraftInput {
  return {
    client: '',
    phone: '',
    clientEmail: '',
    collection_category: 'B',
    itemType: 'شحن دولي',
    carrier: 'DHL Express',
    awb: '',
    price: '',
    dhlCost: '',
    weight: '',
    final_weight: '',
    dimensions: '',
    dailyReportValue: '',
    dailyReportWeight: '',
    date: todayIso,
    status: 'unpaid',
    partialPaid: '',
    payment: '',
    codeType: 'barcode',
    details: '',
    shipperSameAsClient: true,
    shipperName: '',
    shipperPhone: '',
    shipperAddress: '',
    receiverName: '',
    receiverPhone: '',
    receiverAddress: '',
    receiverCountry: 'Saudi Arabia',
    transferReceiptUrl: '',
  }
}

export function computeBackStep(mode: WizardMode, currentStep: WizardStep): WizardStep {
  if (currentStep === 0) return 0
  if (currentStep === 1) return 0
  return mode === 'calc' ? 1 : 0
}

export function toNumberOrUndefined(value: string) {
  const n = Number(value)
  if (!Number.isFinite(n)) return undefined
  return n
}

function formatBlock(title: string, lines: Array<[string, string]>) {
  const body = lines
    .map(([k, v]) => `${k}: ${v}`)
    .filter((l) => !l.endsWith(': '))
    .join('\n')
  return body ? `\n\n${title}\n${body}` : ''
}

export function toInvoiceFromDraft(
  id: string,
  draft: InvoiceDraftInput,
  options: { forceDraft?: boolean } = {},
): Invoice {
  const price = toNumberOrUndefined(draft.price) ?? 0
  const dhlCost = toNumberOrUndefined(draft.dhlCost)
  const partialPaid =
    draft.status === 'unpaid' || draft.status === 'returned'
      ? 0
      : draft.status === 'paid'
        ? price
        : toNumberOrUndefined(draft.partialPaid)
  const weight = draft.weight ? draft.weight : undefined

  const shipperName = draft.shipperSameAsClient ? draft.client : draft.shipperName
  const shipperPhone = draft.shipperSameAsClient ? draft.phone : draft.shipperPhone

  const extraDetails =
    formatBlock('المرسل (SHIPPER)', [
      ['الاسم', shipperName.trim()],
      ['الجوال', shipperPhone.trim()],
      ['العنوان', draft.shipperAddress.trim()],
    ]) +
    formatBlock('المستلم (RECEIVER)', [
      ['الاسم', draft.receiverName.trim()],
      ['الجوال', draft.receiverPhone.trim()],
      ['العنوان', draft.receiverAddress.trim()],
      ['الدولة', draft.receiverCountry.trim()],
    ])

  // Re-saving unchanged shipper / receiver data must not append the same blocks again.
  const base = draft.details || ''
  const alreadyThere = extraDetails && base.trimEnd().endsWith(extraDetails.trim())
  const details = `${base}${alreadyThere ? '' : extraDetails}`.trim() || undefined

  return {
    id,
    client: draft.client || '—',
    client_id: draft.clientId || undefined,
    phone: draft.phone || undefined,
    client_email: draft.clientEmail || undefined,
    awb: draft.awb || undefined,
    carrier: draft.carrier || undefined,
    date: draft.date || new Date().toISOString().slice(0, 10),
    status: draft.status,
    payment: draft.payment || undefined,
    payment_method: draft.payment || undefined,
    price,
    partialPaid,
    dhlCost,
    weight,
    final_weight: draft.final_weight || undefined,
    dimensions: draft.dimensions || undefined,
    daily_report_value: parseDailyDecimal(draft.dailyReportValue ?? ''),
    daily_report_weight: parseDailyDecimal(draft.dailyReportWeight ?? ''),
    itemType: draft.itemType || undefined,
    details,
    shipperName: shipperName.trim() || undefined,
    shipperPhone: shipperPhone.trim() || undefined,
    shipperAddress: draft.shipperAddress.trim() || undefined,
    receiverName: draft.receiverName.trim() || undefined,
    receiverPhone: draft.receiverPhone.trim() || undefined,
    receiverAddress: draft.receiverAddress.trim() || undefined,
    receiverCountry: draft.receiverCountry.trim() || undefined,
    codeType: draft.codeType,
    collection_category: draft.collection_category || undefined,
    isDraft: Boolean(options.forceDraft || !draft.client || !draft.phone),
    items: draft.items,
    ...(draft.confirmReversal ? { confirm_reversal: true } : {}),
    ...(draft.reversalReason ? { reversal_reason: draft.reversalReason } : {}),
  }
}

/**
 * The saved shipper of an invoice for the edit form (invoices.sender / sender_phone /
 * sender_address). «Shipper = Client» only when the saved shipper IS the client;
 * an invoice without a saved shipper opens with empty fields — never defaulted to
 * the client, so a later save cannot overwrite the real shipper kept in the notes.
 */
function shipperFromInvoice(inv: Invoice): Pick<InvoiceDraftInput, 'shipperSameAsClient' | 'shipperName' | 'shipperPhone' | 'shipperAddress'> {
  const name = (inv.shipperName ?? inv.sender ?? '').trim()
  const phone = (inv.shipperPhone ?? inv.sender_phone ?? '').trim()
  const address = (inv.shipperAddress ?? inv.sender_address ?? '').trim()
  const client = (inv.client ?? '').trim()
  const sameAsClient = !!name && name === client && (!phone || phone === (inv.phone ?? '').trim()) && !address
  return sameAsClient
    ? { shipperSameAsClient: true, shipperName: '', shipperPhone: '', shipperAddress: '' }
    : { shipperSameAsClient: false, shipperName: name, shipperPhone: phone, shipperAddress: address }
}

export function toDraftFromInvoice(inv: Invoice): InvoiceDraftInput {
  return {
    client: inv.client ?? '',
    phone: inv.phone ?? '',
    clientEmail: inv.client_email ?? (inv as any).email ?? '',
    collection_category: (inv as any).collection_category ?? 'B',
    itemType: inv.itemType ?? 'شحن دولي',
    carrier: inv.carrier ?? 'DHL Express',
    awb: inv.awb ?? '',
    price: String(inv.price ?? ''),
    // Money: always two decimals (154.9 → "154.90").
    dhlCost: inv.dhlCost !== undefined && inv.dhlCost !== null
      ? (Number.isFinite(Number(inv.dhlCost)) && String(inv.dhlCost).trim() !== '' ? Number(inv.dhlCost).toFixed(2) : String(inv.dhlCost))
      : '',
    weight: inv.weight !== undefined ? String(inv.weight) : '',
    final_weight: inv.final_weight !== undefined ? String(inv.final_weight) : '',
    dimensions: inv.dimensions || '',
    dailyReportValue: dailyDecimalInput(inv.daily_report_value),
    dailyReportWeight: dailyDecimalInput(inv.daily_report_weight),
    date: inv.date ? String(inv.date).slice(0, 10) : new Date().toISOString().slice(0, 10),
    status: inv.status && ['paid', 'unpaid', 'partial', 'returned'].includes(inv.status) 
      ? inv.status 
      : 'unpaid',
    partialPaid: inv.partialPaid !== undefined ? String(inv.partialPaid) : '',
    payment: inv.payment_method ?? inv.payment ?? '',
    codeType: inv.codeType ?? 'barcode',
    details: inv.details ?? '',
    ...shipperFromInvoice(inv),
    receiverName: inv.receiverName ?? '',
    receiverPhone: inv.receiverPhone ?? '',
    receiverAddress: inv.receiverAddress ?? '',
    receiverCountry: inv.receiverCountry ?? 'Saudi Arabia',
    transferReceiptUrl: (inv as any).transfer_receipt_url ?? '',
    items: (() => {
      let rawList: any[] = []
      if (typeof inv.items === 'string') {
        try { rawList = JSON.parse(inv.items) } catch {}
      } else if (Array.isArray(inv.items)) {
        rawList = inv.items
      }
      return rawList.map((it: any) => {
        const desc = it.type || it.description || 'بند'
        let t = desc
        let d = it.details || ''
        if (!it.details && desc.includes(' - ')) {
          const parts = desc.split(' - ')
          t = parts[0]
          d = parts.slice(1).join(' - ')
        }
        return {
          type: t,
          details: d,
          price: Number(it.price || it.total || it.unit_price || 0),
        }
      })
    })(),
  }
}


/** The notes («ملاحظات ووصف الفاتورة») of a brand-new invoice — editable text,
 *  one empty line between the two sections. */
export const DEFAULT_INVOICE_NOTES = 'المرسل :\n\nالمستلم :'

/** GET /invoices/:id/duplicate-template — reusable data of an existing invoice. */
export type InvoiceCopyTemplate = {
  source: { id: number; invoice_number: string | null; from_dhl_shipment: boolean }
  client: { id: number | null; name: string; phone: string; email: string }
  carrier: string
  shipping_type: string
  total: string
  weight: string
  final_weight: string
  dimensions: string
  payment_method: string
  collection_category: string
  code_type: string
  notes: string
  shipper: { same_as_client: boolean; name: string; phone: string; address: string } | null
  receiver: { name: string; phone: string; address: string; country: string; country_code: string } | null
  items: Array<{ description: string; quantity: number; unit_price: number; total: number }>
}

const ITEM_TYPES = ['شحن دولي', 'شحن داخلي', 'تغيير عنوان', 'فرق وزن', 'توصيل', 'أخرى']
const CARRIERS = ['DHL Express', 'Aramex', 'FedEx', 'SMSA', 'Naqel', 'J&T Express', 'أخرى']
const PAYMENT_ROUTES = ['تحويل بنكي', 'سداد إلكتروني']

function carrierOption(raw: string): string {
  const c = raw.trim()
  if (!c) return ''
  if (/dhl/i.test(c)) return 'DHL Express'
  return CARRIERS.find((x) => x.toLowerCase() === c.toLowerCase()) ?? 'أخرى'
}

/**
 * «نسخ الفاتورة» → the New Invoice form. Identity, payment and shipment data
 * of the original are never part of the template (Backend invoiceDuplicate),
 * and the form starts as a brand-new invoice: today, unpaid, no AWB, no
 * carrier cost. `countryNames` = the receiver-country options (English names).
 */
export function draftFromCopyTemplate(t: InvoiceCopyTemplate, todayIso: string, countryNames: string[] = []): InvoiceDraftInput {
  const base = createNewInvoiceDraftInput(todayIso)
  const receiver = t.receiver
  let receiverCountry = base.receiverCountry
  let receiverAddress = receiver?.address ?? ''
  const byName = (name: string) => countryNames.find((n) => n.toLowerCase() === name.trim().toLowerCase())
  if (receiver?.country) {
    receiverCountry = byName(receiver.country) ?? receiver.country
  } else if (receiver?.country_code) {
    let name: string | undefined
    try { name = new Intl.DisplayNames(['en'], { type: 'region' }).of(receiver.country_code) } catch { name = undefined }
    const match = name ? byName(name) : undefined
    if (receiver.country_code === 'SA') receiverCountry = 'Saudi Arabia'
    else if (match) receiverCountry = match
    else receiverAddress = [receiverAddress, name || receiver.country_code].filter(Boolean).join(' — ')
  }
  return {
    ...base,
    client: t.client.name,
    clientId: t.client.id ?? undefined,
    phone: t.client.phone,
    clientEmail: t.client.email,
    collection_category: t.collection_category || 'B',
    itemType: ITEM_TYPES.includes(t.shipping_type) ? t.shipping_type : base.itemType,
    carrier: carrierOption(t.carrier),
    price: t.total,
    weight: t.weight,
    final_weight: t.final_weight,
    dimensions: t.dimensions,
    payment: PAYMENT_ROUTES.includes(t.payment_method) ? t.payment_method : '',
    codeType: t.code_type === 'qrcode' ? 'qrcode' : 'barcode',
    // the original's notes win (even empty) — the default is for a blank invoice only
    details: t.notes,
    shipperSameAsClient: t.shipper ? t.shipper.same_as_client : true,
    shipperName: t.shipper && !t.shipper.same_as_client ? t.shipper.name : '',
    shipperPhone: t.shipper && !t.shipper.same_as_client ? t.shipper.phone : '',
    shipperAddress: t.shipper?.address ?? '',
    receiverName: receiver?.name ?? '',
    receiverPhone: receiver?.phone ?? '',
    receiverAddress,
    receiverCountry,
    items: t.items.length
      ? t.items.map((it) => {
          const desc = it.description || 'بند'
          const at = desc.indexOf(' - ')
          return {
            type: at > 0 ? desc.slice(0, at) : desc,
            details: at > 0 ? desc.slice(at + 3) : '',
            price: Number(it.total || it.unit_price || 0),
          } as InvoiceItem
        })
      : undefined,
  }
}
