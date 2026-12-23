import { describe, expect, it } from 'vitest'
import { computeBackStep, createNewInvoiceDraftInput, toDraftFromInvoice, toInvoiceFromDraft } from './invoiceWizard'
import type { Invoice } from './models'

describe('invoiceWizard helpers', () => {
  it('creates expected defaults', () => {
    const draft = createNewInvoiceDraftInput('2026-03-16')
    expect(draft.itemType).toBe('شحن دولي')
    expect(draft.carrier).toBe('DHL Express')
    expect(draft.status).toBe('unpaid')
    expect(draft.codeType).toBe('barcode')
    expect(draft.date).toBe('2026-03-16')
  })

  it('computes back step like legacy', () => {
    expect(computeBackStep('calc', 2)).toBe(1)
    expect(computeBackStep('direct', 2)).toBe(0)
    expect(computeBackStep('calc', 1)).toBe(0)
  })

  it('maps draft to invoice and marks draft when missing required fields', () => {
    const draft = createNewInvoiceDraftInput('2026-03-16')
    draft.client = ''
    draft.phone = ''
    draft.price = '10'
    const inv = toInvoiceFromDraft('1', draft)
    expect(inv.id).toBe('1')
    expect(inv.price).toBe(10)
    expect(inv.isDraft).toBe(true)
  })

  it('forces draft when requested', () => {
    const draft = createNewInvoiceDraftInput('2026-03-16')
    draft.client = 'A'
    draft.phone = '05'
    const inv = toInvoiceFromDraft('1', draft, { forceDraft: true })
    expect(inv.isDraft).toBe(true)
  })

  it('resets partialPaid to 0 when status is changed to unpaid and forwards reversal metadata', () => {
    const draft = createNewInvoiceDraftInput('2026-03-16')
    draft.client = 'عميل'
    draft.phone = '0551234567'
    draft.price = '500'
    draft.partialPaid = '500'
    draft.status = 'unpaid'
    draft.confirmReversal = true
    draft.reversalReason = 'إيصال خاطئ'

    const inv = toInvoiceFromDraft('3661', draft)
    expect(inv.status).toBe('unpaid')
    expect(inv.partialPaid).toBe(0)
    expect(inv.confirm_reversal).toBe(true)
    expect(inv.reversal_reason).toBe('إيصال خاطئ')
  })
})

describe('invoiceWizard — shipper («بيانات المرسل (Shipper)») on edit', () => {
  const legacy = (over: Partial<Invoice> = {}) => ({
    id: '4273', client: 'Synthetic Client', phone: '0500000000', price: 100,
    details: 'المستلم (RECEIVER)\nالاسم: Synthetic Receiver\n\nالمرسل (SHIPPER)\nالاسم: Synthetic Sender',
    ...over,
  }) as Invoice

  it('loads the saved sender into the form', () => {
    const d = toDraftFromInvoice(legacy({ sender: 'Synthetic Sender', sender_phone: '+39 1', sender_address: 'Milano' }))
    expect(d.shipperSameAsClient).toBe(false)
    expect(d.shipperName).toBe('Synthetic Sender')
    expect(d.shipperPhone).toBe('+39 1')
    expect(d.shipperAddress).toBe('Milano')
  })

  it('a legacy invoice without a saved sender opens unticked and empty (never defaulted to the client)', () => {
    const d = toDraftFromInvoice(legacy())
    expect(d.shipperSameAsClient).toBe(false)
    expect(d.shipperName).toBe('')
    // Saving it unchanged keeps the notes and does not add a client «SHIPPER» block.
    const inv = toInvoiceFromDraft('4273', d)
    expect(inv.shipperName).toBeUndefined()
    expect(inv.details?.match(/المرسل \(SHIPPER\)/g)).toHaveLength(1)
    expect(inv.details).toContain('الاسم: Synthetic Sender')
  })

  it('ticks «Shipper = Client» only when the saved sender is the client', () => {
    expect(toDraftFromInvoice(legacy({ sender: 'Synthetic Client' })).shipperSameAsClient).toBe(true)
    expect(toDraftFromInvoice(legacy({ sender: 'Synthetic Client', sender_address: 'Milano' })).shipperSameAsClient).toBe(false)
    expect(toDraftFromInvoice(legacy({ sender: 'Someone Else' })).shipperSameAsClient).toBe(false)
  })

  it('re-saving unchanged shipper / receiver data does not append the same blocks again', () => {
    const d = createNewInvoiceDraftInput('2026-12-01')
    d.client = 'Synthetic Client'
    d.phone = '0500000000'
    d.shipperSameAsClient = false
    d.shipperName = 'Synthetic Sender'
    d.receiverName = 'Synthetic Receiver'
    const first = toInvoiceFromDraft('1', d)
    const again = toInvoiceFromDraft('1', { ...d, details: first.details ?? '' })
    expect(again.details).toBe(first.details)
    expect(again.details?.match(/المرسل \(SHIPPER\)/g)).toHaveLength(1)
  })
})
