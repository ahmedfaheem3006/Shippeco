import { describe, expect, it } from 'vitest'
import { DEFAULT_INVOICE_NOTES, draftFromCopyTemplate, toInvoiceFromDraft, type InvoiceCopyTemplate } from './invoiceWizard'

const T: InvoiceCopyTemplate = {
  source: { id: 3485, invoice_number: 'DH3485', from_dhl_shipment: false },
  client: { id: 77, name: 'نوف سالم', phone: '0552054914', email: 'nouf@example.com' },
  carrier: 'DHL', shipping_type: 'شحن دولي', total: '457.00', weight: '17.00', final_weight: '15.50', dimensions: 'inc 16*18*18',
  payment_method: 'سداد إلكتروني', collection_category: 'C', code_type: 'barcode',
  notes: 'المرسل :\nمؤسسة الأمل\n\nالمستلم :\nشركة دبي',
  shipper: { same_as_client: false, name: 'Sender Co', phone: '0551112222', address: 'الرياض' },
  receiver: { name: 'Ahmed Ali', phone: '+971500000000', address: 'Dubai Marina', country: 'united arab emirates', country_code: '' },
  items: [{ description: 'شحن دولي - كرتون', quantity: 1, unit_price: 457, total: 457 }],
}
const COUNTRIES = ['Saudi Arabia', 'United Arab Emirates', 'Kuwait']

describe('«نسخ الفاتورة» → the New Invoice form', () => {
  it('pre-fills the reusable data; starts as a NEW invoice (today, unpaid, no AWB, no carrier cost)', () => {
    const d = draftFromCopyTemplate(T, '2026-12-01', COUNTRIES)
    expect(d).toMatchObject({
      client: 'نوف سالم', clientId: 77, phone: '0552054914', clientEmail: 'nouf@example.com', collection_category: 'C',
      itemType: 'شحن دولي', carrier: 'DHL Express', price: '457.00', weight: '17.00', final_weight: '15.50', dimensions: 'inc 16*18*18',
      payment: 'سداد إلكتروني', details: T.notes,
      shipperSameAsClient: false, shipperName: 'Sender Co', shipperPhone: '0551112222', shipperAddress: 'الرياض',
      receiverName: 'Ahmed Ali', receiverPhone: '+971500000000', receiverAddress: 'Dubai Marina', receiverCountry: 'United Arab Emirates',
      items: [{ type: 'شحن دولي', details: 'كرتون', price: 457 }],
      // never the original's identity / payment / shipment
      awb: '', date: '2026-12-01', status: 'unpaid', partialPaid: '', dhlCost: '', dailyReportValue: '', dailyReportWeight: '',
    })
    const inv = toInvoiceFromDraft('new', d)
    expect(inv.awb).toBeUndefined()
    expect(inv.status).toBe('unpaid')
    expect(inv.id).toBe('new')
    // the shipper/receiver blocks are written ONCE again (not duplicated in the notes)
    expect((inv.details!.match(/المستلم \(RECEIVER\)/g) ?? []).length).toBe(1)
    expect(inv.details!.startsWith(T.notes)).toBe(true)
  })

  it('the original notes win (even empty) — the default template is for a blank invoice only', () => {
    expect(draftFromCopyTemplate({ ...T, notes: '' }, '2026-12-01').details).toBe('')
    expect(draftFromCopyTemplate(T, '2026-12-01').details).not.toBe(DEFAULT_INVOICE_NOTES)
    expect(DEFAULT_INVOICE_NOTES).toBe('المرسل :\n\nالمستلم :')
  })

  it('a DHL-shipment receiver given by country code; unknown values stay visible instead of a wrong country', () => {
    const ae = draftFromCopyTemplate({ ...T, receiver: { name: 'A', phone: '', address: 'Marina', country: '', country_code: 'AE' } }, '2026-12-01', COUNTRIES)
    expect([ae.receiverCountry, ae.receiverAddress]).toEqual(['United Arab Emirates', 'Marina'])
    const sa = draftFromCopyTemplate({ ...T, receiver: { name: 'A', phone: '', address: 'Riyadh', country: '', country_code: 'SA' } }, '2026-12-01', COUNTRIES)
    expect(sa.receiverCountry).toBe('Saudi Arabia')
    const jp = draftFromCopyTemplate({ ...T, receiver: { name: 'A', phone: '', address: 'Tokyo', country: '', country_code: 'JP' } }, '2026-12-01', COUNTRIES)
    expect([jp.receiverCountry, jp.receiverAddress]).toEqual(['Saudi Arabia', 'Tokyo — Japan'])
    const noShipper = draftFromCopyTemplate({ ...T, shipper: null, carrier: 'Aramex', payment_method: 'شيك', items: [] }, '2026-12-01')
    expect([noShipper.shipperSameAsClient, noShipper.carrier, noShipper.payment, noShipper.items]).toEqual([true, 'Aramex', '', undefined])
  })
})
