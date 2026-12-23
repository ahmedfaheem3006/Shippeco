import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react'
import { CustomsPdfButton, CUSTOMS_DRAFT_NOTICE } from './CustomsPdfButton'
import type { CustomsInfo } from '../../services/customsDeclarationService'

const m = vi.hoisted(() => ({
  getCustomsInfo: vi.fn(),
  downloadCustomsPdf: vi.fn(),
  downloadBlob: vi.fn(),
  toast: { loading: vi.fn(), success: vi.fn(), error: vi.fn(), dismiss: vi.fn() },
}))

vi.mock('../../services/customsDeclarationService', async (orig) => {
  const real = await orig<typeof import('../../services/customsDeclarationService')>()
  return { ...real, getCustomsInfo: m.getCustomsInfo, downloadCustomsPdf: m.downloadCustomsPdf }
})
vi.mock('../../utils/download', () => ({ downloadBlob: m.downloadBlob }))
vi.mock('react-hot-toast', () => ({ toast: m.toast }))

const base: CustomsInfo = {
  invoiceId: 7, eligible: true, problems: [], messages: [], awbs: ['0012345678'], awb: '0012345678',
  senderName: 'Giulia Mittente', senderSource: 'dhl_shipment', invoiceDate: '07/03/2026', origin: 'IT', filename: 'C.C 0012345678.pdf',
}

beforeEach(() => {
  vi.clearAllMocks()
})
afterEach(cleanup)

describe('CustomsPdfButton («تنزيل PDF الجمارك»)', () => {
  it('downloads «C.C {AWB}.pdf» once, shows loading and the draft notice', async () => {
    m.getCustomsInfo.mockResolvedValue(base)
    let resolve!: (v: { blob: Blob; filename: string }) => void
    m.downloadCustomsPdf.mockReturnValue(new Promise((r) => { resolve = r }))
    render(<CustomsPdfButton invoiceId={7} />)
    const btn = await screen.findByTestId('invoice-view-customs-pdf-button')
    await waitFor(() => expect(btn).not.toBeDisabled())
    expect(btn).toHaveTextContent('تنزيل PDF الجمارك')
    expect(btn).toHaveAttribute('aria-label', expect.stringContaining('Download Customs PDF'))

    fireEvent.click(btn)
    fireEvent.click(btn) // double click → still one request
    expect(m.downloadCustomsPdf).toHaveBeenCalledTimes(1)
    expect(m.downloadCustomsPdf).toHaveBeenCalledWith(7, '0012345678')
    await waitFor(() => expect(btn).toBeDisabled())
    expect(m.toast.loading).toHaveBeenCalled()

    const blob = new Blob(['%PDF-1.4'], { type: 'application/pdf' })
    resolve({ blob, filename: 'C.C 0012345678.pdf' })
    await waitFor(() => expect(m.downloadBlob).toHaveBeenCalledWith('C.C 0012345678.pdf', blob))
    expect(m.toast.success).toHaveBeenCalledWith(expect.stringContaining(CUSTOMS_DRAFT_NOTICE), expect.anything())
    await waitFor(() => expect(btn).not.toBeDisabled())
  })

  it('a non-Italian shipment is shown as unavailable with the reason and never downloads', async () => {
    m.getCustomsInfo.mockResolvedValue({
      ...base, eligible: false, problems: ['NOT_ITALIAN_SHIPMENT'], origin: 'other',
      messages: [{ code: 'NOT_ITALIAN_SHIPMENT', ar: 'إقرار الجمارك الإيطالية متاح فقط للشحنات المرسلة من إيطاليا.', en: 'Only for shipments sent from Italy.' }],
    })
    render(<CustomsPdfButton invoiceId={8} />)
    const btn = await screen.findByTestId('invoice-view-customs-pdf-button')
    await waitFor(() => expect(btn).toHaveAttribute('aria-disabled', 'true'))
    expect(screen.getByTestId('invoice-view-customs-pdf-reason')).toHaveTextContent('متاح فقط للشحنات المرسلة من إيطاليا')
    fireEvent.click(btn)
    expect(m.downloadCustomsPdf).not.toHaveBeenCalled()
    expect(m.toast.error).toHaveBeenCalledWith(expect.stringContaining('Only for shipments sent from Italy.'), expect.anything())
  })

  it('several AWBs: asks which one, then downloads the chosen AWB', async () => {
    m.getCustomsInfo.mockResolvedValue({
      ...base, eligible: false, awb: null, awbs: ['7770007777', '7770008888'], problems: ['AWB_SELECTION_REQUIRED'],
      messages: [{ code: 'AWB_SELECTION_REQUIRED', ar: 'اختر البوليصة', en: 'Choose one' }], filename: null,
    })
    m.downloadCustomsPdf.mockResolvedValue({ blob: new Blob(['x'], { type: 'application/pdf' }), filename: 'C.C 7770008888.pdf' })
    render(<CustomsPdfButton invoiceId={9} />)
    const btn = await screen.findByTestId('invoice-view-customs-pdf-button')
    await waitFor(() => expect(btn).not.toBeDisabled())
    expect(btn).not.toHaveAttribute('aria-disabled')
    fireEvent.click(btn)
    expect(m.downloadCustomsPdf).not.toHaveBeenCalled()
    fireEvent.click(await screen.findByRole('button', { name: '7770008888' }))
    await waitFor(() => expect(m.downloadCustomsPdf).toHaveBeenCalledWith(9, '7770008888'))
    await waitFor(() => expect(m.downloadBlob).toHaveBeenCalledWith('C.C 7770008888.pdf', expect.any(Blob)))
  })

  it('a server refusal shows the Arabic and English message and keeps the button usable', async () => {
    m.getCustomsInfo.mockResolvedValue(base)
    const { CustomsPdfError } = await import('../../services/customsDeclarationService')
    m.downloadCustomsPdf.mockRejectedValue(new CustomsPdfError('x', 422, 'SENDER_MISSING', {
      messages: [{ code: 'SENDER_MISSING', ar: 'اسم المرسل غير موجود', en: 'The sender name is missing' }],
    }))
    render(<CustomsPdfButton invoiceId={10} />)
    const btn = await screen.findByTestId('invoice-view-customs-pdf-button')
    await waitFor(() => expect(btn).not.toBeDisabled())
    fireEvent.click(btn)
    await waitFor(() => expect(m.toast.error).toHaveBeenCalledWith('اسم المرسل غير موجود\nThe sender name is missing', expect.anything()))
    expect(m.downloadBlob).not.toHaveBeenCalled()
    await waitFor(() => expect(btn).not.toBeDisabled())
  })

  it('re-checks eligibility when the invoice data changes', async () => {
    m.getCustomsInfo.mockResolvedValue(base)
    const { rerender } = render(<CustomsPdfButton invoiceId={11} revision="a" />)
    await waitFor(() => expect(m.getCustomsInfo).toHaveBeenCalledTimes(1))
    rerender(<CustomsPdfButton invoiceId={11} revision="b" />)
    await waitFor(() => expect(m.getCustomsInfo).toHaveBeenCalledTimes(2))
  })
})

const SENDER_MISSING_MSG = {
  code: 'SENDER_MISSING' as const,
  ar: 'اسم المرسل غير موجود في بيانات الفاتورة أو الشحنة — أضفه من «تعديل» ← «بيانات المرسل (Shipper)» ← «الاسم».',
  en: 'The sender name is missing — add it via Edit → Shipper details → Name.',
}

describe('CustomsPdfButton — sender name resolved by the Backend', () => {
  it('a sender found only in the invoice notes (historical invoice) enables the button with no missing-sender message', async () => {
    m.getCustomsInfo.mockResolvedValue({ ...base, senderName: 'Synthetic Sender', senderSource: 'invoice_notes' })
    m.downloadCustomsPdf.mockResolvedValue({ blob: new Blob(['%PDF'], { type: 'application/pdf' }), filename: 'C.C 0012345678.pdf' })
    render(<CustomsPdfButton invoiceId={4273} />)
    const btn = await screen.findByTestId('invoice-view-customs-pdf-button')
    await waitFor(() => expect(btn).not.toBeDisabled())
    expect(btn).not.toHaveAttribute('aria-disabled')
    expect(screen.queryByTestId('invoice-view-customs-pdf-reason')).toBeNull()
    expect(screen.queryByText(/اسم المرسل غير موجود/)).toBeNull()
    fireEvent.click(btn)
    await waitFor(() => expect(m.downloadBlob).toHaveBeenCalledWith('C.C 0012345678.pdf', expect.any(Blob)))
  })

  it('a genuinely missing sender is still shown (Arabic text, English in the tooltip) and never downloads', async () => {
    m.getCustomsInfo.mockResolvedValue({
      ...base, eligible: false, senderName: null, senderSource: null, problems: ['SENDER_MISSING'], messages: [SENDER_MISSING_MSG],
    })
    render(<CustomsPdfButton invoiceId={12} />)
    const btn = await screen.findByTestId('invoice-view-customs-pdf-button')
    await waitFor(() => expect(btn).toHaveAttribute('aria-disabled', 'true'))
    expect(screen.getByTestId('invoice-view-customs-pdf-reason')).toHaveTextContent('بيانات المرسل (Shipper)')
    expect(btn).toHaveAttribute('title', expect.stringContaining('Edit → Shipper details → Name'))
    fireEvent.click(btn)
    expect(m.downloadCustomsPdf).not.toHaveBeenCalled()
  })

  it('conflicting sender names in the notes are listed instead of guessed', async () => {
    m.getCustomsInfo.mockResolvedValue({
      ...base, eligible: false, senderName: null, senderSource: null, senderCandidates: ['Sender One', 'Sender Two'],
      problems: ['SENDER_CONFLICT'],
      messages: [{ code: 'SENDER_CONFLICT', ar: 'ملاحظات الفاتورة تحتوي على أكثر من اسم مرسل: Sender One، Sender Two', en: 'More than one sender: Sender One, Sender Two' }],
    })
    render(<CustomsPdfButton invoiceId={13} />)
    const btn = await screen.findByTestId('invoice-view-customs-pdf-button')
    await waitFor(() => expect(btn).toHaveAttribute('aria-disabled', 'true'))
    expect(screen.getByTestId('invoice-view-customs-pdf-reason')).toHaveTextContent('Sender One، Sender Two')
  })

  it('after the sender is saved (new revision) the button becomes available without a page refresh', async () => {
    m.getCustomsInfo.mockResolvedValueOnce({
      ...base, eligible: false, senderName: null, senderSource: null, problems: ['SENDER_MISSING'], messages: [SENDER_MISSING_MSG],
    })
    const { rerender } = render(<CustomsPdfButton invoiceId={14} revision="no-sender" />)
    const btn = await screen.findByTestId('invoice-view-customs-pdf-button')
    await waitFor(() => expect(btn).toHaveAttribute('aria-disabled', 'true'))

    m.getCustomsInfo.mockResolvedValueOnce({ ...base, senderName: 'Synthetic Sender', senderSource: 'invoice' })
    rerender(<CustomsPdfButton invoiceId={14} revision="sender-saved" />)
    await waitFor(() => expect(screen.getByTestId('invoice-view-customs-pdf-button')).not.toHaveAttribute('aria-disabled'))
    expect(screen.queryByTestId('invoice-view-customs-pdf-reason')).toBeNull()
    expect(m.getCustomsInfo).toHaveBeenCalledTimes(2)
  })

  it('an unverified origin is a reminder only: the download stays available', async () => {
    m.getCustomsInfo.mockResolvedValue({
      ...base, origin: 'unknown', senderSource: 'invoice_notes',
      noticeMessages: [{ code: 'ORIGIN_UNVERIFIED', ar: 'لا يوجد عنوان للمرسل — تأكد أن الشحنة مُصدّرة من إيطاليا.', en: 'No sender address — make sure the shipment is exported from Italy.' }],
    })
    render(<CustomsPdfButton invoiceId={15} />)
    const btn = await screen.findByTestId('invoice-view-customs-pdf-button')
    await waitFor(() => expect(btn).not.toBeDisabled())
    expect(btn).not.toHaveAttribute('aria-disabled')
    const notice = screen.getByTestId('invoice-view-customs-pdf-notice')
    expect(notice).toHaveTextContent('تأكد أن الشحنة مُصدّرة من إيطاليا')
    expect(notice).toHaveAttribute('title', expect.stringContaining('exported from Italy'))
  })

  it('a failed eligibility check keeps the button usable (the server decides on click)', async () => {
    m.getCustomsInfo.mockRejectedValue(new Error('network'))
    m.downloadCustomsPdf.mockResolvedValue({ blob: new Blob(['%PDF'], { type: 'application/pdf' }), filename: 'C.C 1.pdf' })
    render(<CustomsPdfButton invoiceId={16} />)
    const btn = await screen.findByTestId('invoice-view-customs-pdf-button')
    await waitFor(() => expect(btn).not.toBeDisabled())
    expect(btn).toHaveAttribute('title', expect.stringContaining('Could not check'))
  })
})

describe('canDownloadCustomsPdf', () => {
  it('staff roles except viewer by default; follows per-user permissions', async () => {
    const { canDownloadCustomsPdf } = await import('../../services/customsDeclarationService')
    expect((['admin', 'manager', 'accountant', 'employee'] as const).every((role) => canDownloadCustomsPdf({ role }))).toBe(true)
    expect(canDownloadCustomsPdf({ role: 'viewer' })).toBe(false)
    expect(canDownloadCustomsPdf(undefined)).toBe(false)
    // Effective permissions from the server win over the role default.
    expect(canDownloadCustomsPdf({ role: 'employee', permissions: ['invoices.view'] })).toBe(false)
    expect(canDownloadCustomsPdf({ role: 'viewer', permissions: ['customs_pdf.generate'] })).toBe(true)
  })

  it('a malformed info payload is reported as a failed check, not returned', async () => {
    const actual = await vi.importActual<typeof import('../../services/customsDeclarationService')>('../../services/customsDeclarationService')
    const { api } = await import('../../utils/apiClient')
    const spy = vi.spyOn(api, 'get').mockResolvedValueOnce([] as never)
    await expect(actual.getCustomsInfo(11)).rejects.toMatchObject({ code: 'BAD_RESPONSE' })
    spy.mockRestore()
  })
})
