import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const svc = vi.hoisted(() => ({ getInvoice: vi.fn(), getTransferReceipts: vi.fn() }))
vi.mock('../services/invoiceService', () => ({ invoiceService: svc }))

import {
  clearInvoicePdfCache,
  downloadInvoicePDF,
  invoicePdfCacheKey,
  renderInvoicePdf,
  setInvoicePdfRendererForTests,
} from './pdfGenerator'
import { defaultInvoiceTemplate } from './invoiceTemplate'
import type { Invoice } from './models'

class FakePdf {
  internal = { pageSize: { getWidth: () => 210, getHeight: () => 297 } }
  addImage() {}
  setFillColor() {}
  rect() {}
  addPage() {}
  output() { return new Blob(['%PDF-1.3 fake'], { type: 'application/pdf' }) }
}
const fakeCanvas = { width: 1588, height: 2246, toDataURL: () => 'data:image/jpeg;base64,AA==' } as unknown as HTMLCanvasElement
const renderer = vi.fn(async () => fakeCanvas)

const INV = { id: '3485', invoice_number: 'DH3485', client: 'نوف سالم', phone: '0552054914', price: 457, status: 'unpaid', date: '2026-12-01', awb: '8223571230', items: [] } as unknown as Invoice

beforeEach(() => {
  vi.clearAllMocks()
  clearInvoicePdfCache()
  Object.assign(window, { html2canvas: vi.fn(), jspdf: { jsPDF: FakePdf } })
  setInvoicePdfRendererForTests(renderer)
  svc.getInvoice.mockImplementation(async () => ({ ...INV }))
  svc.getTransferReceipts.mockResolvedValue([])
})
afterEach(() => setInvoicePdfRendererForTests(null))

describe('invoice PDF — rendered once per content, never stale, never another invoice', () => {
  it('first request renders; the same unchanged invoice is served from the cache (no render)', async () => {
    const a = await renderInvoicePdf(INV, defaultInvoiceTemplate)
    expect([a.fromCache, renderer.mock.calls.length]).toEqual([false, 1])
    expect(a.blob.type).toBe('application/pdf')
    expect(a.fileName).toBe('invoice-DH3485.pdf')
    const b = await renderInvoicePdf(INV, defaultInvoiceTemplate)
    expect([b.fromCache, renderer.mock.calls.length]).toEqual([true, 1])
    expect(b.blob).toBe(a.blob)
    // the CURRENT data is read every time (that is what detects changes)
    expect(svc.getInvoice).toHaveBeenCalledTimes(2)
    expect(svc.getInvoice).toHaveBeenLastCalledWith('3485', { fresh: true })
  })

  it('a changed invoice (amount, items, status, receipt) is rendered again — never the old PDF', async () => {
    await renderInvoicePdf(INV, defaultInvoiceTemplate)
    svc.getInvoice.mockImplementation(async () => ({ ...INV, price: 500 }))
    expect((await renderInvoicePdf(INV, defaultInvoiceTemplate)).fromCache).toBe(false)
    svc.getInvoice.mockImplementation(async () => ({ ...INV, price: 500, status: 'paid' }))
    expect((await renderInvoicePdf(INV, defaultInvoiceTemplate)).fromCache).toBe(false)
    svc.getTransferReceipts.mockResolvedValue([{ id: 1, data_url: 'data:image/png;base64,AAAA' }])
    expect((await renderInvoicePdf(INV, defaultInvoiceTemplate)).fromCache).toBe(false)
    expect(renderer).toHaveBeenCalledTimes(4)
    // a template change too
    expect((await renderInvoicePdf(INV, { ...defaultInvoiceTemplate, companyAr: 'اسم آخر' })).fromCache).toBe(false)
  })

  it('no cross-invoice leakage: another invoice id never gets this PDF; the key includes the id', async () => {
    const a = await renderInvoicePdf(INV, defaultInvoiceTemplate)
    svc.getInvoice.mockImplementation(async () => ({ ...INV, id: '3486', invoice_number: 'DH3486' }))
    const other = await renderInvoicePdf({ ...INV, id: '3486' } as Invoice, defaultInvoiceTemplate)
    expect(other.fromCache).toBe(false)
    expect(other.fileName).toBe('invoice-DH3486.pdf')
    expect(other.blob).not.toBe(a.blob)
    expect(invoicePdfCacheKey('1', '<html>x</html>')).not.toBe(invoicePdfCacheKey('2', '<html>x</html>'))
    expect(invoicePdfCacheKey('1', '<html>x</html>')).not.toBe(invoicePdfCacheKey('1', '<html>y</html>'))
  })

  it('double click while rendering → one render, one fetch', async () => {
    const [a, b] = await Promise.all([renderInvoicePdf(INV, defaultInvoiceTemplate), renderInvoicePdf(INV, defaultInvoiceTemplate)])
    expect(a).toBe(b)
    expect(renderer).toHaveBeenCalledTimes(1)
    expect(svc.getInvoice).toHaveBeenCalledTimes(1)
  })

  it('download: a PDF file (application/pdf, invoice-DH3485.pdf) — no new tab', async () => {
    const created: Blob[] = []
    const createURL = vi.fn((b: Blob) => { created.push(b); return 'blob:pdf' })
    Object.assign(URL, { createObjectURL: createURL, revokeObjectURL: vi.fn() })
    const clicks: HTMLAnchorElement[] = []
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { clicks.push(this) })
    const open = vi.spyOn(window, 'open').mockImplementation(() => null)
    const out = await downloadInvoicePDF(INV, defaultInvoiceTemplate)
    expect(out?.fileName).toBe('invoice-DH3485.pdf')
    expect(created[0].type).toBe('application/pdf')
    expect(clicks[0].download).toBe('invoice-DH3485.pdf')
    expect(clicks[0].href).toBe('blob:pdf')
    expect(open).not.toHaveBeenCalled()
    click.mockRestore()
    open.mockRestore()
  })
})
