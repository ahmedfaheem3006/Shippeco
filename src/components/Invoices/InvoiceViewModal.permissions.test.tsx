import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { InvoiceViewModal } from './InvoiceViewModal'
import type { Invoice } from '../../utils/models'

/**
 * UI visibility follows the same permissions the Backend enforces
 * (services/permissions.ts + middleware/redactFinance.ts): what the role may
 * not do or see is not shown — the server refuses / strips it as well.
 */
const s = vi.hoisted(() => ({ user: { id: 1, username: 't', role: 'employee' } as { id: number; username: string; role: string; permissions?: string[] } }))

vi.mock('../../hooks/useAuthStore', () => ({
  useAuthStore: Object.assign(
    (selector: (st: { user: typeof s.user }) => unknown) => selector({ user: s.user }),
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
  return { ...real, getCustomsInfo: vi.fn().mockResolvedValue({ eligible: false, problems: [], messages: [], awbs: [] }) }
})

const inv = {
  id: '8801', invoice_number: 'DH8801', client: 'Client', phone: '0551234567', date: '2026-12-01', status: 'unpaid',
  price: 300, total: 300, remaining: 300, awb: '8801000000', dhl_cost: 120.5,
  shipment: { unit_key: 'DHL:8801000000', key: 'DHL:8801000000', awb: '8801000000', awb_state: 'ok', invoice_count: 1, active_invoice_count: 1, revenue: 300, cost: 120.5, net: 179.5, status: 'profit', margin_pct: 59.83, markup_pct: 148.96, invoices: [] },
} as unknown as Invoice

const open = () => render(
  <InvoiceViewModal open invoice={inv} onClose={() => {}} onEdit={() => {}} onAddItem={() => {}} onCollect={() => {}} onDelete={() => {}} onRefresh={() => {}} />
)

beforeEach(() => { s.user = { id: 1, username: 't', role: 'employee' } })
afterEach(cleanup)

describe('InvoiceViewModal — permission-consistent visibility', () => {
  it('employee (default role): no carrier cost, no shipment profit, no delete / reversal', async () => {
    open()
    await screen.findByText('DH8801', { exact: false })
    expect(screen.queryByText('تكلفة الناقل على هذه الفاتورة:')).toBeNull()
    expect(screen.queryByTestId('shipment-profit')).toBeNull()
    expect(screen.queryByText(/حذف/)).toBeNull()
    expect(screen.getByText(/تعديل/)).toBeInTheDocument() // invoices.update is an employee default
  })

  it('viewer: read-only — no edit, add item, WhatsApp claim or delete', async () => {
    s.user = { id: 2, username: 'v', role: 'viewer' }
    open()
    await screen.findByText('DH8801', { exact: false })
    for (const label of [/تعديل/, /إضافة بند/, /مطالبة واتساب/, /حذف/]) expect(screen.queryByText(label)).toBeNull()
  })

  it('accountant: sees the carrier cost and the shipment profit', async () => {
    s.user = { id: 3, username: 'a', role: 'accountant' }
    open()
    expect(await screen.findByText('تكلفة الناقل على هذه الفاتورة:')).toBeInTheDocument()
    expect(screen.getByTestId('shipment-profit')).toBeInTheDocument()
  })

  it('an explicit costs.view + profit.view grant (server-sent list) shows them to an employee', async () => {
    s.user = { id: 4, username: 'e', role: 'employee', permissions: ['invoices.view', 'invoices.update', 'costs.view', 'profit.view'] }
    open()
    expect(await screen.findByText('تكلفة الناقل على هذه الفاتورة:')).toBeInTheDocument()
    expect(screen.getByTestId('shipment-profit')).toBeInTheDocument()
  })
})
