import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

const invoices = vi.hoisted(() => ({ createInvoice: vi.fn(), getDuplicateTemplate: vi.fn(), updateInvoice: vi.fn(), deleteInvoice: vi.fn() }))
vi.mock('../services/invoiceService', () => ({ invoiceService: invoices }))
vi.mock('../services/clientService', () => ({ clientService: { createClient: vi.fn() } }))
const apiGet = vi.hoisted(() => vi.fn())
const apiPost = vi.hoisted(() => vi.fn())
vi.mock('../utils/apiClient', async (orig) => ({ ...(await orig<typeof import('../utils/apiClient')>()), api: { get: apiGet, post: apiPost } }))
vi.mock('../hooks/useAuthStore', () => ({
  useAuthStore: Object.assign((sel: (s: unknown) => unknown) => sel({ user: { id: 1, role: 'employee' }, token: 't' }), { getState: () => ({ token: 't', user: { id: 1, role: 'employee' } }) }),
}))
const toasts = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
vi.mock('react-hot-toast', () => ({ toast: Object.assign(vi.fn(), toasts) }))

import { COPY_LOAD_FAILED, NewInvoicePage } from './NewInvoicePage'
import type { InvoiceCopyTemplate } from '../utils/invoiceWizard'

const TEMPLATE: InvoiceCopyTemplate = {
  source: { id: 3485, invoice_number: 'DH3485', from_dhl_shipment: true },
  client: { id: 77, name: 'نوف سالم', phone: '0552054914', email: 'nouf@example.com' },
  carrier: 'DHL', shipping_type: '', total: '457.00', weight: '17.00', final_weight: '15.50', dimensions: 'inc 16*18*18',
  payment_method: 'تحويل بنكي', collection_category: 'C', code_type: 'barcode',
  notes: 'المرسل :\nمؤسسة الأمل\n\nالمستلم :\nشركة دبي',
  shipper: null,
  receiver: { name: 'Ahmed Ali', phone: '+971500000000', address: 'Dubai Marina', country: '', country_code: 'AE' },
  items: [{ description: 'شحن دولي - كرتون', quantity: 1, unit_price: 457, total: 457 }],
}

afterEach(() => cleanup())
beforeEach(() => {
  vi.clearAllMocks()
  apiGet.mockResolvedValue({ invoice_number: 'DH9000' })
  invoices.createInvoice.mockResolvedValue({ id: '9001' })
  invoices.getDuplicateTemplate.mockResolvedValue(TEMPLATE)
})

const renderAt = (url: string) => render(
  <MemoryRouter initialEntries={[url]}>
    <Routes>
      <Route path="/new-invoice" element={<NewInvoicePage />} />
      <Route path="/invoices" element={<div data-testid="invoices-list" />} />
    </Routes>
  </MemoryRouter>,
)
const notes = () => screen.getByPlaceholderText('اكتب الملاحظات والتفاصيل هنا...') as HTMLTextAreaElement
const value = (placeholder: string) => (screen.getByPlaceholderText(placeholder) as HTMLInputElement).value

describe('«ملاحظات ووصف الفاتورة» — the default of a new invoice', () => {
  it('a blank new invoice starts with «المرسل :» / empty line / «المستلم :» — real, editable text (not a placeholder)', async () => {
    renderAt('/new-invoice')
    fireEvent.click(await screen.findByRole('button', { name: /إدخال يدوي مباشر/ }))
    expect(notes().value).toBe('المرسل :\n\nالمستلم :')
    expect(notes().value).not.toContain('إدخال يدوي')
    fireEvent.change(notes(), { target: { value: 'المرسل : أحمد\n\nالمستلم : خالد' } })
    expect(notes().value).toBe('المرسل : أحمد\n\nالمستلم : خالد')
    fireEvent.change(notes(), { target: { value: '' } })
    expect(notes().value).toBe('')
  })
})

describe('«نسخ الفاتورة» — /new-invoice?copyFrom=<id>', () => {
  it('opens the form pre-filled from the original (by id from the Backend), with the original notes; a NEW unpaid invoice is created on «إصدار الفاتورة النهائية»', async () => {
    renderAt('/new-invoice?copyFrom=3485')
    expect(await screen.findByTestId('copy-invoice-banner')).toBeTruthy()
    expect(invoices.getDuplicateTemplate).toHaveBeenCalledWith('3485')
    const banner = screen.getByTestId('copy-invoice-banner').textContent!
    expect(banner).toContain('#DH3485')
    expect(banner).toContain('لن تُنشأ شحنة DHL')
    expect(value('ابحث عن العميل بالاسم...')).toBe('نوف سالم')
    expect(value('أو ابحث برقم الجوال...')).toBe('0552054914')
    expect(screen.getByTestId('invoice-linked-customer').textContent).toContain('#77')
    expect((screen.getAllByPlaceholderText('0.00')[0] as HTMLInputElement).value).toBe('457.00')
    expect(value('XXXXXXXXXX')).toBe('') // the AWB is never copied
    expect(value('الاسم الكامل')).toBe('Ahmed Ali')
    expect(value('جوال المستلم')).toBe('+971500000000')
    expect(value('المدينة، الحي، الشارع')).toBe('Dubai Marina')
    expect(notes().value).toBe(TEMPLATE.notes) // original notes win over the default
    expect(screen.getAllByTestId('copied-item').map((x) => x.textContent)).toEqual([expect.stringContaining('شحن دولي — كرتون')])

    fireEvent.click(screen.getByRole('button', { name: /إصدار الفاتورة النهائية/ }))
    await waitFor(() => expect(invoices.createInvoice).toHaveBeenCalledTimes(1))
    const payload = invoices.createInvoice.mock.calls[0][0]
    expect(payload).toMatchObject({ client: 'نوف سالم', client_id: 77, phone: '0552054914', price: 457, carrier: 'DHL Express', status: 'unpaid', paid_amount: 0, weight: '17.00', dimensions: 'inc 16*18*18', payment: 'تحويل بنكي' })
    expect(payload.awb).toBeUndefined()
    expect(payload.id).not.toBe('3485')
    expect(payload.invoice_number).toBeUndefined()
    expect(payload.paymentUrl).toBeUndefined()
    expect(payload.items).toEqual([{ type: 'شحن دولي', details: 'كرتون', price: 457 }])
    expect(payload.details.startsWith(TEMPLATE.notes)).toBe(true)
    expect(payload.receiverCountry).toBe('United Arab Emirates')
    // only the create call — the original is never updated / deleted, nothing posted elsewhere (no DHL)
    expect(invoices.updateInvoice).not.toHaveBeenCalled()
    expect(invoices.deleteInvoice).not.toHaveBeenCalled()
    expect(apiPost).not.toHaveBeenCalled()
    expect(await screen.findByTestId('invoices-list')).toBeTruthy()
  })

  it('a copied item can be removed before issuing', async () => {
    renderAt('/new-invoice?copyFrom=3485')
    await screen.findByTestId('copy-invoice-banner')
    fireEvent.click(screen.getByRole('button', { name: 'حذف البند شحن دولي' }))
    expect(screen.queryByTestId('copied-items')).toBeNull()
  })

  it('the original cannot be loaded → «تعذر تحميل بيانات الفاتورة المراد نسخها», nothing created', async () => {
    invoices.getDuplicateTemplate.mockRejectedValue(Object.assign(new Error('Invoice not found'), { status: 404 }))
    renderAt('/new-invoice?copyFrom=999999')
    expect((await screen.findByTestId('copy-invoice-error')).textContent).toContain(COPY_LOAD_FAILED)
    expect(toasts.error).toHaveBeenCalledWith(COPY_LOAD_FAILED, expect.anything())
    expect(invoices.createInvoice).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'إنشاء فاتورة جديدة فارغة' }))
    expect(await screen.findByRole('button', { name: /إدخال يدوي مباشر/ })).toBeTruthy()
  })
})
