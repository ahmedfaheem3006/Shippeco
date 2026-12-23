import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup, act } from '@testing-library/react'
import { CombinedPaymentDialog, STATUS_POLL_MS } from './CombinedPaymentDialog'
import { describeGroupState } from './combinedPaymentState'
import { ApiError } from '../../utils/apiClient'
import type { GroupPreview, GroupStatus, CreatedGroup } from '../../services/paymentGroupService'

const m = vi.hoisted(() => ({
  previewPaymentGroup: vi.fn(),
  createPaymentGroup: vi.fn(),
  getPaymentGroupStatus: vi.fn(),
  createPaymentLink: vi.fn(),
  copyText: vi.fn(),
  openWhatsApp: vi.fn(),
  realtime: [] as Array<(batch: Array<{ event: string; payload?: unknown }>) => void>,
}))

vi.mock('../../services/paymentGroupService', async (orig) => {
  const real = await orig<typeof import('../../services/paymentGroupService')>()
  return {
    ...real,
    previewPaymentGroup: m.previewPaymentGroup,
    createPaymentGroup: m.createPaymentGroup,
    getPaymentGroupStatus: m.getPaymentGroupStatus,
  }
})
vi.mock('../../services/paymobService', () => ({ createPaymentLink: m.createPaymentLink }))
vi.mock('../../utils/clipboard', () => ({ copyText: m.copyText }))
vi.mock('../../utils/whatsapp', () => ({ openWhatsApp: m.openWhatsApp }))
vi.mock('../../hooks/useRealtimeRefresh', async (orig) => {
  const real = await orig<typeof import('../../hooks/useRealtimeRefresh')>()
  return {
    ...real,
    useRealtimeRefresh: (_events: readonly string[], handler: (b: Array<{ event: string; payload?: unknown }>) => void) => {
      m.realtime.push(handler)
    },
  }
})

/** Deliver a socket batch to the most recently rendered subscriber. */
const emit = (batch: Array<{ event: string; payload?: unknown }>) => act(() => m.realtime[m.realtime.length - 1](batch))

const line = (id: number, num: string, total: string, paid: string, remaining: string) => ({
  invoice_id: id, invoice_number: num, total, paid_amount: paid, remaining,
  remaining_cents: Math.round(Number(remaining) * 100), payment_status: Number(paid) > 0 ? 1 : 0,
})

const preview: GroupPreview = {
  client_id: 5, client_name: 'Client A', currency: 'SAR', count: 3,
  invoices: [line(11, 'DH1001', '300.00', '0.00', '300.00'), line(12, 'DH1002', '400.00', '150.00', '250.00'), line(13, 'DH1003', '300.00', '0.00', '300.00')],
  total_cents: 85000, total: '850.00', overlapping_links: [],
}
const created: CreatedGroup = {
  ...preview, link_id: 77, reference: 'PG-000077', status: 'pending',
  payment_url: 'https://shippec.com/pay/77', expires_at: '2026-12-29T10:00:00Z', superseded_link_ids: [],
}
const status = (over: Partial<GroupStatus> = {}): GroupStatus => ({
  link_id: 77, reference: 'PG-000077', kind: 'group', state: 'pending', status: 'pending',
  amount: '850.00', paid_amount: '0.00', currency: 'SAR', client_id: 5, client_name: 'Client A',
  payment_url: created.payment_url, review_reason: null, created_at: '2026-12-22T10:00:00Z',
  paid_at: null, expires_at: created.expires_at, last_failed_at: null,
  invoices: [
    { invoice_id: 11, invoice_number: 'DH1001', allocated: '300.00', collected: '0.00', remaining: '300.00', payment_status: 0, status: null },
    { invoice_id: 12, invoice_number: 'DH1002', allocated: '250.00', collected: '0.00', remaining: '250.00', payment_status: 1, status: null },
    { invoice_id: 13, invoice_number: 'DH1003', allocated: '300.00', collected: '0.00', remaining: '300.00', payment_status: 0, status: null },
  ],
  ...over,
})
const paidStatus = () => status({
  state: 'paid', status: 'paid', paid_amount: '850.00', paid_at: '2026-12-22T10:05:00Z',
  invoices: status().invoices.map((i) => ({ ...i, collected: i.allocated, remaining: '0.00', payment_status: 2 })),
})

const selection = [
  { id: 11, invoice_number: 'DH1001', remaining: 300 },
  { id: 12, invoice_number: 'DH1002', remaining: 250 },
  { id: 13, invoice_number: 'DH1003', remaining: 300 },
]

function renderDialog(props: Partial<Parameters<typeof CombinedPaymentDialog>[0]> = {}) {
  const onCreated = vi.fn()
  const onPaymentApplied = vi.fn()
  const onClose = vi.fn()
  render(
    <CombinedPaymentDialog
      open clientId={5} clientName="Client A" clientPhone="0551234567"
      invoices={selection} onClose={onClose} onCreated={onCreated} onPaymentApplied={onPaymentApplied}
      {...props}
    />,
  )
  return { onCreated, onPaymentApplied, onClose }
}

beforeEach(() => {
  vi.clearAllMocks()
  m.realtime.length = 0
  m.copyText.mockResolvedValue('ok')
  m.openWhatsApp.mockReturnValue(true)
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('CombinedPaymentDialog — one link for several invoices', () => {
  it('shows the server preview (count, remaining per invoice, exact total) and creates ONE link with the server total', async () => {
    m.previewPaymentGroup.mockResolvedValue(preview)
    let resolveCreate!: (v: CreatedGroup) => void
    m.createPaymentGroup.mockReturnValue(new Promise((r) => { resolveCreate = r }))
    m.getPaymentGroupStatus.mockResolvedValue(status())
    const { onCreated } = renderDialog()

    expect(await screen.findByTestId('combined-payment-total')).toHaveTextContent('850.00 ر.س')
    expect(m.previewPaymentGroup).toHaveBeenCalledWith(5, [11, 12, 13])
    expect(screen.getByTestId('combined-payment-count')).toHaveTextContent('3')
    const lines = screen.getAllByTestId('combined-payment-line')
    expect(lines).toHaveLength(3)
    expect(lines[1]).toHaveTextContent('DH1002')
    expect(lines[1]).toHaveTextContent('250.00 ر.س') // partially paid → its REMAINING, not its total

    const btn = screen.getByTestId('combined-payment-create')
    fireEvent.click(btn)
    fireEvent.click(btn) // double click → still one link
    expect(m.createPaymentGroup).toHaveBeenCalledTimes(1)
    expect(m.createPaymentGroup).toHaveBeenCalledWith({ clientId: 5, invoiceIds: [11, 12, 13], expectedTotal: '850.00', supersede: false })
    expect(await screen.findByText('جاري إنشاء الرابط…')).toBeInTheDocument()

    resolveCreate(created)
    expect(await screen.findByTestId('combined-payment-url')).toHaveValue('https://shippec.com/pay/77')
    expect(screen.getByTestId('combined-payment-created')).toHaveTextContent('تم إنشاء رابط موحّد لـ 3 فواتير')
    expect(screen.getByTestId('combined-payment-created')).toHaveTextContent('PG-000077')
    expect(onCreated).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByTestId('combined-payment-copy'))
    await waitFor(() => expect(m.copyText).toHaveBeenCalledWith('https://shippec.com/pay/77'))
    expect(await screen.findByText('تم النسخ')).toBeInTheDocument()

    fireEvent.click(screen.getByTestId('combined-payment-whatsapp'))
    const [phone, msg] = m.openWhatsApp.mock.calls[0]
    expect(phone).toBe('0551234567')
    expect(msg).toContain('DH1001، DH1002، DH1003')
    expect(msg).toContain('850.00 ر.س')
    expect(msg).toContain('https://shippec.com/pay/77')

    expect(await screen.findByTestId('combined-payment-status')).toHaveAttribute('data-state', 'pending')
    expect(screen.getByTestId('combined-payment-status')).toHaveTextContent('بانتظار الدفع')
  })

  it('blocks creation while other live links cover the invoices until the employee chooses to replace them', async () => {
    m.previewPaymentGroup.mockResolvedValue({
      ...preview,
      overlapping_links: [{ link_id: 40, reference: 'PG-000040', amount: '300.00', created_at: '2026-12-20T09:00:00Z', invoice_ids: [11], paid_amount: '0.00' }],
    })
    m.createPaymentGroup.mockResolvedValue({ ...created, superseded_link_ids: [40] })
    m.getPaymentGroupStatus.mockResolvedValue(status())
    renderDialog()

    expect(await screen.findByTestId('combined-payment-overlap')).toHaveTextContent('PG-000040')
    const btn = screen.getByTestId('combined-payment-create')
    expect(btn).toBeDisabled()
    fireEvent.click(screen.getByTestId('combined-payment-supersede'))
    expect(btn).not.toBeDisabled()
    fireEvent.click(btn)
    await waitFor(() => expect(m.createPaymentGroup).toHaveBeenCalledWith(expect.objectContaining({ supersede: true })))
    expect(await screen.findByText('أُلغي 1 رابط سابق غير مدفوع.')).toBeInTheDocument()
  })

  it('when balances changed (STALE_TOTAL) it explains, re-reads the server numbers and creates nothing', async () => {
    m.previewPaymentGroup
      .mockResolvedValueOnce(preview)
      .mockResolvedValueOnce({ ...preview, total: '700.00', total_cents: 70000, invoices: [preview.invoices[0], { ...preview.invoices[1], paid_amount: '300.00', remaining: '100.00' }, preview.invoices[2]] })
    m.createPaymentGroup.mockRejectedValue(new ApiError('stale', 409, 'STALE_TOTAL'))
    renderDialog()

    await screen.findByTestId('combined-payment-total')
    fireEvent.click(screen.getByTestId('combined-payment-create'))
    expect(await screen.findByTestId('combined-payment-error')).toHaveTextContent('تغيّرت أرصدة الفواتير')
    await waitFor(() => expect(screen.getByTestId('combined-payment-total')).toHaveTextContent('700.00 ر.س'))
    expect(m.previewPaymentGroup).toHaveBeenCalledTimes(2)
    expect(screen.queryByTestId('combined-payment-created')).not.toBeInTheDocument()
  })

  it('shows the server refusal for paid/returned/foreign invoices and offers no create', async () => {
    m.previewPaymentGroup.mockRejectedValue(new ApiError('x', 422, 'INVOICE_NOT_PAYABLE'))
    renderDialog()
    expect(await screen.findByTestId('combined-payment-error')).toHaveTextContent('مدفوعة بالكامل أو مرتجعة')
    expect(screen.getByTestId('combined-payment-create')).toBeDisabled()

    cleanup()
    m.previewPaymentGroup.mockRejectedValue(new ApiError('x', 422, 'INVOICE_OTHER_CLIENT'))
    renderDialog()
    expect(await screen.findByTestId('combined-payment-error')).toHaveTextContent('تخص عميلاً آخر')

    cleanup()
    m.previewPaymentGroup.mockRejectedValue(new ApiError('Forbidden', 403))
    renderDialog()
    expect(await screen.findByTestId('combined-payment-error')).toHaveTextContent('ليست لديك صلاحية')
  })
})

describe('CombinedPaymentDialog — live status without a page refresh', () => {
  async function createLink() {
    m.previewPaymentGroup.mockResolvedValue(preview)
    m.createPaymentGroup.mockResolvedValue(created)
    const handlers = renderDialog()
    await screen.findByTestId('combined-payment-total')
    fireEvent.click(screen.getByTestId('combined-payment-create'))
    await screen.findByTestId('combined-payment-status')
    return handlers
  }

  it('a PAYMENT_SUCCESS socket event for this link flips it to «confirmed», lists every invoice and refreshes balances once', async () => {
    m.getPaymentGroupStatus.mockResolvedValue(status())
    const { onPaymentApplied } = await createLink()
    await waitFor(() => expect(m.getPaymentGroupStatus).toHaveBeenCalledWith(77))
    expect(onPaymentApplied).not.toHaveBeenCalled()

    // An event for another link is ignored.
    const before = m.getPaymentGroupStatus.mock.calls.length
    await emit([{ event: 'PAYMENT_SUCCESS', payload: { link_id: 999, invoice_ids: [500] } }])
    expect(m.getPaymentGroupStatus.mock.calls.length).toBe(before)

    m.getPaymentGroupStatus.mockResolvedValue(paidStatus())
    await emit([{ event: 'PAYMENT_SUCCESS', payload: { link_id: 77, invoice_ids: [11, 12, 13] } }])
    await waitFor(() => expect(screen.getByTestId('combined-payment-status')).toHaveAttribute('data-state', 'paid'))
    expect(screen.getByTestId('combined-payment-status')).toHaveTextContent('تم تأكيد الدفع')
    const alloc = screen.getByTestId('combined-payment-allocations')
    for (const n of ['DH1001', 'DH1002', 'DH1003']) expect(alloc).toHaveTextContent(n)
    expect(alloc).toHaveTextContent('250.00 ر.س')
    expect(onPaymentApplied).toHaveBeenCalledTimes(1)

    // Paymob retries → same state → no second refresh.
    await emit([{ event: 'PAYMENT_SUCCESS', payload: { link_id: 77 } }])
    await waitFor(() => expect(m.getPaymentGroupStatus.mock.calls.length).toBeGreaterThan(before + 1))
    expect(onPaymentApplied).toHaveBeenCalledTimes(1)
  })

  it('without socket events, bounded polling picks the payment up and stops once it is final', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    m.getPaymentGroupStatus.mockResolvedValue(status())
    const { onPaymentApplied } = await createLink()
    await waitFor(() => expect(m.getPaymentGroupStatus).toHaveBeenCalledTimes(1))

    m.getPaymentGroupStatus.mockResolvedValue(status({ state: 'processing' }))
    await act(async () => { await vi.advanceTimersByTimeAsync(STATUS_POLL_MS) })
    await waitFor(() => expect(screen.getByTestId('combined-payment-status')).toHaveAttribute('data-state', 'processing'))
    expect(screen.getByTestId('combined-payment-status')).toHaveTextContent('جاري معالجة الدفع')

    m.getPaymentGroupStatus.mockResolvedValue(paidStatus())
    await act(async () => { await vi.advanceTimersByTimeAsync(STATUS_POLL_MS) })
    await waitFor(() => expect(screen.getByTestId('combined-payment-status')).toHaveAttribute('data-state', 'paid'))
    expect(onPaymentApplied).toHaveBeenCalledTimes(1)

    const calls = m.getPaymentGroupStatus.mock.calls.length
    await act(async () => { await vi.advanceTimersByTimeAsync(STATUS_POLL_MS * 4) })
    expect(m.getPaymentGroupStatus.mock.calls.length).toBe(calls) // final → no more polling
  })
})

describe('CombinedPaymentDialog — single invoice', () => {
  it('needs the client phone (no placeholder number) and links exactly the remaining amount', async () => {
    renderDialog({ invoices: [selection[1]], clientPhone: '' })
    fireEvent.click(screen.getByTestId('combined-payment-create'))
    expect(await screen.findByTestId('combined-payment-error')).toHaveTextContent('أضف رقم جوال العميل')
    expect(m.createPaymentLink).not.toHaveBeenCalled()
    expect(m.previewPaymentGroup).not.toHaveBeenCalled()

    cleanup()
    m.createPaymentLink.mockResolvedValue({ link_id: 90, payment_url_full: 'https://shippec.com/pay/90' })
    m.getPaymentGroupStatus.mockResolvedValue(status({ link_id: 90, kind: 'single', invoices: [] }))
    renderDialog({ invoices: [selection[1]] })
    fireEvent.click(screen.getByTestId('combined-payment-create'))
    expect(await screen.findByTestId('combined-payment-url')).toHaveValue('https://shippec.com/pay/90')
    expect(m.createPaymentLink).toHaveBeenCalledWith(expect.objectContaining({ invoice_id: 12, amount: 250, client_phone: '0551234567' }))
    await waitFor(() => expect(m.getPaymentGroupStatus).toHaveBeenCalledWith(90))
  })
})

describe('describeGroupState', () => {
  it('names every payment phase', () => {
    expect(describeGroupState(status()).title).toBe('بانتظار الدفع')
    expect(describeGroupState(status({ last_failed_at: '2026-12-22T10:01:00Z' })).title).toBe('فشلت آخر محاولة دفع')
    expect(describeGroupState(status({ state: 'processing' })).title).toBe('جاري معالجة الدفع')
    expect(describeGroupState(paidStatus()).title).toBe('تم تأكيد الدفع')
    expect(describeGroupState(status({ state: 'expired' })).title).toBe('انتهت صلاحية الرابط')
    expect(describeGroupState(status({ state: 'cancelled' })).title).toBe('تم إلغاء الرابط')
    const review = describeGroupState(status({ state: 'review', review_reason: 'balance_changed:12:150.00' }))
    expect(review.title).toBe('الدفع يحتاج تسوية')
    expect(review.hint).toContain('150.00 ر.س')
  })
})
