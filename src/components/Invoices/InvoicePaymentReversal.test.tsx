import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react'
import { InvoiceWizardModal } from './InvoiceWizardModal'
import { InvoiceViewModal } from './InvoiceViewModal'
import { toDraftFromInvoice } from '../../utils/invoiceWizard'
import type { Invoice, InvoiceReceipt } from '../../utils/models'

const mockState = vi.hoisted(() => ({
  role: 'admin' as 'admin' | 'accountant' | 'employee' | 'viewer',
  getTransferReceipts: vi.fn(),
  getInvoice: vi.fn(),
  reversePayment: vi.fn(),
  rejectTransferReceipt: vi.fn(),
}))

vi.mock('../../hooks/useAuthStore', () => ({
  useAuthStore: (selector: (s: { user: { id: number; username: string; role: string } }) => unknown) =>
    selector({ user: { id: 1, username: 'tester', role: mockState.role } }),
}))

vi.mock('../../hooks/useSettingsStore', () => ({
  useSettingsStore: (selector: (s: { invoiceTemplate: null }) => unknown) => selector({ invoiceTemplate: null }),
}))

vi.mock('../../hooks/useRealtimeRefresh', () => ({
  PAYMENT_EVENTS: ['PAYMENT_SUCCESS', 'INVOICE_UPDATED'],
  batchTouchesInvoice: () => false,
  useRealtimeRefresh: () => undefined,
}))

vi.mock('../../services/invoiceService', () => ({
  invoiceService: {
    getTransferReceipts: (...args: unknown[]) => mockState.getTransferReceipts(...args),
    getInvoice: (...args: unknown[]) => mockState.getInvoice(...args),
    reversePayment: (...args: unknown[]) => mockState.reversePayment(...args),
    rejectTransferReceipt: (...args: unknown[]) => mockState.rejectTransferReceipt(...args),
    deleteTransferReceipt: vi.fn(),
  },
}))

vi.mock('../shared/SearchableClientInput', () => ({
  SearchableClientInput: ({ nameValue, phoneValue }: { nameValue: string; phoneValue: string }) => (
    <div>
      <span>{nameValue}</span>
      <span>{phoneValue}</span>
    </div>
  ),
}))

function makePaidDh3661(): Invoice {
  return {
    id: '3661',
    invoice_number: 'DH3661',
    client: 'عميل تجربة',
    phone: '0551234567',
    date: '2026-12-01',
    status: 'paid',
    price: 500,
    total: 500,
    paid_amount: 500,
    partialPaid: 500,
    partial_paid: 500,
    remaining: 0,
    payment: 'تحويل بنكي',
    payment_method: 'تحويل بنكي',
  }
}

const pendingReceipt: InvoiceReceipt = {
  id: 101,
  invoice_id: 3661,
  data_url: 'data:image/png;base64,AAAA',
  status: 'pending',
  created_at: '2026-12-01T10:00:00Z',
}

const rejectedReceipt: InvoiceReceipt = {
  id: 101,
  invoice_id: 3661,
  data_url: 'data:image/png;base64,AAAA',
  status: 'rejected',
  rejection_reason: 'إيصال سداد غير صحيح',
  created_at: '2026-12-01T10:00:00Z',
}

beforeEach(() => {
  vi.clearAllMocks()
  mockState.role = 'admin'
  mockState.getTransferReceipts.mockResolvedValue([pendingReceipt])
})

afterEach(() => {
  cleanup()
})

describe('Invoice DH3661 payment reversal UX', () => {
  it('blocks unauthorized employee from reverting a paid invoice to unpaid in the edit modal', async () => {
    mockState.role = 'employee'
    const onSave = vi.fn()
    render(
      <InvoiceWizardModal
        open
        onClose={() => {}}
        onSave={onSave}
        initialDraft={toDraftFromInvoice(makePaidDh3661())}
        initialStep={2}
        editingInvoiceId="3661"
      />
    )

    fireEvent.change(screen.getByLabelText('حالة السداد'), { target: { value: 'unpaid' } })

    expect(screen.getByTestId('payment-reversal-notice')).toHaveTextContent('غير مصرح بعكس السداد')
    const submitBtn = screen.getByTestId('invoice-wizard-submit')
    expect(submitBtn).toBeDisabled()
    fireEvent.click(submitBtn)
    expect(onSave).not.toHaveBeenCalled()
  })

  it('requires confirmation from admin, resets partialPaid to 0, and sends confirm_reversal + reason', async () => {
    const onSave = vi.fn()
    render(
      <InvoiceWizardModal
        open
        onClose={() => {}}
        onSave={onSave}
        initialDraft={toDraftFromInvoice(makePaidDh3661())}
        initialStep={2}
        editingInvoiceId="3661"
      />
    )

    await waitFor(() => expect(mockState.getTransferReceipts).toHaveBeenCalledWith('3661'))

    fireEvent.change(screen.getByLabelText('حالة السداد'), { target: { value: 'unpaid' } })
    expect(screen.getByTestId('payment-reversal-notice')).toHaveTextContent('تنبيه محاسبي')

    fireEvent.change(screen.getByLabelText(/سبب عكس السداد/), {
      target: { value: 'صورة الإيصال لا تخص هذه الفاتورة' },
    })

    fireEvent.click(screen.getByTestId('invoice-wizard-submit'))
    expect(onSave).not.toHaveBeenCalled()
    expect(screen.getByTestId('payment-reversal-confirm-dialog')).toBeInTheDocument()

    fireEvent.click(screen.getByTestId('confirm-payment-reversal-btn'))
    expect(onSave).toHaveBeenCalledTimes(1)
    const [savedDraft] = onSave.mock.calls[0]
    expect(savedDraft.status).toBe('unpaid')
    expect(savedDraft.partialPaid).toBe('0')
    expect(savedDraft.confirmReversal).toBe(true)
    expect(savedDraft.reversalReason).toBe('صورة الإيصال لا تخص هذه الفاتورة')
  })

  it('updates InvoiceViewModal immediately without manual page refresh when admin reverts DH3661', async () => {
    const paidInv = makePaidDh3661()
    const unpaidInv: Invoice = {
      ...paidInv,
      status: 'unpaid',
      paid_amount: 0,
      partialPaid: 0,
      partial_paid: 0,
      remaining: 500,
      payments: [
        { id: 1, amount: 500, payment_method: 'bank_transfer', status: 'reversed', reversal_reason: 'إيصال خاطئ' },
        { id: 2, amount: -500, payment_method: 'bank_transfer', status: 'reversal', reversal_of_payment_id: 1, notes: 'إيصال خاطئ' },
      ],
    }

    mockState.getInvoice.mockResolvedValue(paidInv)
    mockState.getTransferReceipts
      .mockResolvedValueOnce([pendingReceipt])
      .mockResolvedValueOnce([rejectedReceipt])
    mockState.reversePayment.mockResolvedValue({
      invoice: unpaidInv,
      reversedPaymentsCount: 1,
      rejectedReceiptsCount: 1,
      alreadyUnpaid: false,
    })

    const onRefresh = vi.fn()
    render(
      <InvoiceViewModal
        open
        invoice={paidInv}
        onClose={() => {}}
        onEdit={() => {}}
        onAddItem={() => {}}
        onCollect={() => {}}
        onDelete={() => {}}
        onRefresh={onRefresh}
      />
    )

    await waitFor(() => expect(mockState.getInvoice).toHaveBeenCalled())
    fireEvent.click(screen.getByTestId('view-reverse-payment-btn'))
    expect(screen.getByTestId('view-reverse-confirm-dialog')).toBeInTheDocument()

    fireEvent.click(screen.getByTestId('view-confirm-reverse-btn'))

    await waitFor(() => expect(mockState.reversePayment).toHaveBeenCalledWith('3661', expect.objectContaining({
      reject_receipts: true,
      confirm_reversal: true,
    })))

    await waitFor(() => {
      expect(screen.getByText('بانتظار الدفع')).toBeInTheDocument()
      expect(screen.getByTestId('view-rejected-receipts')).toBeInTheDocument()
      expect(screen.getByTestId('view-payment-history')).toBeInTheDocument()
    })
    expect(onRefresh).toHaveBeenCalledTimes(1)
  })
})
