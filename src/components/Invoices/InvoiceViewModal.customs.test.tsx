import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor, cleanup } from '@testing-library/react'
import { InvoiceViewModal } from './InvoiceViewModal'
import type { Invoice } from '../../utils/models'

const s = vi.hoisted(() => ({ role: 'employee', getCustomsInfo: vi.fn() }))

vi.mock('../../hooks/useAuthStore', () => ({
  useAuthStore: Object.assign(
    (selector: (st: { user: { id: number; username: string; role: string } }) => unknown) => selector({ user: { id: 1, username: 't', role: s.role } }),
    { getState: () => ({ token: 't', logout: vi.fn() }) },
  ),
}))
vi.mock('../../hooks/useSettingsStore', () => ({ useSettingsStore: (sel: (x: { invoiceTemplate: null }) => unknown) => sel({ invoiceTemplate: null }) }))
vi.mock('../../hooks/useRealtimeRefresh', () => ({ PAYMENT_EVENTS: [], batchTouchesInvoice: () => false, useRealtimeRefresh: () => undefined }))
vi.mock('../../services/invoiceService', () => ({
  invoiceService: { getTransferReceipts: vi.fn().mockResolvedValue([]), getInvoice: vi.fn().mockRejectedValue(new Error('offline')) },
}))
vi.mock('../../services/customsDeclarationService', async (orig) => {
  const real = await orig<typeof import('../../services/customsDeclarationService')>()
  return { ...real, getCustomsInfo: s.getCustomsInfo }
})

const inv: Invoice = {
  id: '9901', invoice_number: 'DH9901', client: 'Client', phone: '0551234567', date: '2026-12-01', status: 'unpaid',
  price: 300, total: 300, remaining: 300, awb: '1234567890', sender: 'Synthetic Sender', sender_address: 'Milano, Italy',
} as Invoice

const open = () => render(
  <InvoiceViewModal open invoice={inv} onClose={() => {}} onEdit={() => {}} onAddItem={() => {}} onCollect={() => {}} onDelete={() => {}} onRefresh={() => {}} />
)

beforeEach(() => {
  vi.clearAllMocks()
  s.role = 'employee'
  s.getCustomsInfo.mockResolvedValue({ invoiceId: 9901, eligible: true, problems: [], messages: [], awbs: ['1234567890'], awb: '1234567890', senderName: 'Synthetic Sender', senderSource: 'invoice', invoiceDate: '01/12/2026', origin: 'IT', filename: 'C.C 1234567890.pdf' })
})
afterEach(cleanup)

describe('InvoiceViewModal — «تنزيل PDF الجمارك»', () => {
  it('sits directly below «نسخ رسالة البوليصة وتتبعها» and keeps the existing actions', async () => {
    open()
    const customs = await screen.findByTestId('invoice-view-customs-pdf')
    const copyRow = screen.getByTestId('invoice-view-copy-messages')
    expect(copyRow.nextElementSibling).toBe(customs)
    expect(screen.getByTestId('invoice-view-copy-shipment-message')).toBeInTheDocument()
    expect(screen.getByTestId('invoice-view-copy-payment-message')).toBeInTheDocument()
    await waitFor(() => expect(s.getCustomsInfo).toHaveBeenCalledWith('9901', null, expect.anything()))
    expect(screen.getByTestId('invoice-view-customs-pdf-button')).toHaveTextContent('تنزيل PDF الجمارك')
  })

  it('is not shown to a viewer (the Backend refuses them too)', async () => {
    s.role = 'viewer'
    open()
    await screen.findByTestId('invoice-view-copy-messages')
    expect(screen.queryByTestId('invoice-view-customs-pdf')).toBeNull()
    expect(s.getCustomsInfo).not.toHaveBeenCalled()
  })

  it('re-checks eligibility after the sender name is edited and saved (no page refresh)', async () => {
    const view = open()
    await waitFor(() => expect(s.getCustomsInfo).toHaveBeenCalledTimes(1))
    view.rerender(
      <InvoiceViewModal open invoice={{ ...inv, sender: 'Edited Sender' } as Invoice} onClose={() => {}} onEdit={() => {}} onAddItem={() => {}} onCollect={() => {}} onDelete={() => {}} onRefresh={() => {}} />
    )
    await waitFor(() => expect(s.getCustomsInfo).toHaveBeenCalledTimes(2))
  })

  it('re-checks eligibility when the notes holding a legacy «المرسل (SHIPPER)» block change', async () => {
    const view = open()
    await waitFor(() => expect(s.getCustomsInfo).toHaveBeenCalledTimes(1))
    view.rerender(
      <InvoiceViewModal open invoice={{ ...inv, details: 'المرسل (SHIPPER)\nالاسم: Synthetic Sender' } as Invoice} onClose={() => {}} onEdit={() => {}} onAddItem={() => {}} onCollect={() => {}} onDelete={() => {}} onRefresh={() => {}} />
    )
    await waitFor(() => expect(s.getCustomsInfo).toHaveBeenCalledTimes(2))
  })
})
