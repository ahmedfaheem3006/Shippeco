import { describe, expect, it, vi, beforeEach } from 'vitest'

const postMock = vi.fn()
const putMock = vi.fn()
vi.mock('./unifiedService', () => ({
  unifiedService: {
    post: (...args: unknown[]) => postMock(...args),
    put: (...args: unknown[]) => putMock(...args),
  },
}))

import { invoiceService } from './invoiceService'
import { createNewInvoiceDraftInput, toDraftFromInvoice, toInvoiceFromDraft } from '../utils/invoiceWizard'

beforeEach(() => {
  vi.clearAllMocks()
  postMock.mockResolvedValue({ id: 1 })
  putMock.mockResolvedValue({ success: true, data: { id: 1 } })
})

const draftWithShipper = () => {
  const d = createNewInvoiceDraftInput('2026-12-01')
  d.client = 'Test Client'
  d.phone = '0500000000'
  d.awb = '0012345678'
  d.price = '100'
  d.shipperSameAsClient = false
  d.shipperName = '  Synthetic   Sender '
  d.shipperPhone = '+39 000 000 0000'
  d.shipperAddress = 'Via Esempio 1, Milano, Italy'
  return d
}

describe('invoiceService — «بيانات المرسل (Shipper)» is saved as structured sender fields', () => {
  it('create sends the form shipper as sender / sender_phone / sender_address', async () => {
    await invoiceService.createInvoice(toInvoiceFromDraft('', draftWithShipper()))
    const body = postMock.mock.calls[0][1]
    expect(postMock.mock.calls[0][0]).toBe('/invoices')
    expect(body.sender).toBe('Synthetic   Sender') // trimmed; the Backend collapses inner spaces
    expect(body.sender_phone).toBe('+39 000 000 0000')
    expect(body.sender_address).toBe('Via Esempio 1, Milano, Italy')
  })

  it('Shipper = Client sends the client as the sender', async () => {
    const d = draftWithShipper()
    d.shipperSameAsClient = true
    d.shipperName = ''
    d.shipperPhone = ''
    d.shipperAddress = ''
    await invoiceService.createInvoice(toInvoiceFromDraft('', d))
    const body = postMock.mock.calls[0][1]
    expect(body.sender).toBe('Test Client')
    expect(body.sender_phone).toBe('0500000000')
    expect(body.sender_address).toBeUndefined()
  })

  it('an empty shipper is not sent (the saved value is kept, never blanked by accident)', async () => {
    const d = draftWithShipper()
    d.shipperName = ''
    d.shipperPhone = ''
    d.shipperAddress = ''
    await invoiceService.updateInvoice('5', toInvoiceFromDraft('5', d))
    const body = putMock.mock.calls[0][1]
    expect(body).not.toHaveProperty('sender', expect.anything())
    expect(body.sender).toBeUndefined()
    expect(body.sender_phone).toBeUndefined()
  })

  it('edit: an edited shipper name is sent on update', async () => {
    const draft = toDraftFromInvoice({ id: '5', client: 'Test Client', phone: '0500000000', sender: 'Old Sender', price: 100 } as never)
    expect(draft.shipperName).toBe('Old Sender')
    draft.shipperName = 'New Sender'
    await invoiceService.updateInvoice('5', toInvoiceFromDraft('5', draft))
    expect(putMock.mock.calls[0][0]).toBe('/invoices/5')
    expect(putMock.mock.calls[0][1].sender).toBe('New Sender')
  })
})
