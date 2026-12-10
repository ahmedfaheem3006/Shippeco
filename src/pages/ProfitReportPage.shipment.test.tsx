import { describe, expect, it, vi } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { AppLayout } from '../components/AppLayout/AppLayout'
import { ProfitReportPage } from './ProfitReportPage'

/**
 * The real case: AWB 1726401681 = DH3336 (184.00, DHL cost 211.21) + DH3420 (123.00, no cost)
 * → ONE shipment: revenue 307.00, cost 211.21, net +95.79, margin 31.20 % — profitable.
 */
const shipment = {
  unit_key: 'DHL:1726401681', key: '1726401681', awb: '1726401681', awb_state: 'ok',
  invoice_count: 2, active_invoice_count: 2, revenue: 307, cost: 211.21, cost_records: 1,
  repeated_cost: false, net: 95.79, status: 'profit', margin_pct: 31.2, markup_pct: 45.35,
}

const apiGet = vi.fn(async (url: string) => {
  if (url.includes('/invoices/profit-data')) {
    return {
      summary: {
        unit: 'shipment', totalCount: 2, shipmentCount: 1, revenue: 307, countedCount: 1, uncountedCount: 0,
        cost: 211.21, profit: 95.79, avgMarginPct: 31.2, losingCount: 0, bestMargin: 31.2, worstMargin: 31.2, avgProfit: 95.79,
      },
      invoices: [
        { id: 3336, invoiceNumber: 'DH3336', client: 'عميل', date: '2026-11-02', status: 'paid', price: 184, dhlCost: 211.21, awb: '1726401681', carrier: 'DHL', shipment },
        { id: 3420, invoiceNumber: 'DH3420', client: 'عميل', date: '2026-11-05', status: 'unpaid', price: 123, dhlCost: 0, awb: '1726401681', carrier: 'DHL', shipment },
      ],
      chartData: [{ label: '2026-11', revenue: 307, cost: 211.21, profit: 95.79, count: 1 }],
      periodRows: {
        daily: [{ month: '2026-11-02', count: 1, revenue: 307, cost: 211.21, profit: 95.79, hasCostCount: 1, marginPct: 31.2 }],
        weekly: [],
        monthly: [{ month: '2026-11', count: 1, revenue: 307, cost: 211.21, profit: 95.79, hasCostCount: 1, marginPct: 31.2 }],
        yearly: [],
      },
      clientRows: [],
      pagination: { page: 1, limit: 50, total: 2, shipments: 1, pages: 1 },
    }
  }
  return {}
})

vi.mock('../utils/apiClient', () => ({ api: { get: (url: string) => apiGet(url) } }))

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={['/profit-report']}>
      <Routes>
        <Route element={<AppLayout />}>
          <Route path="/profit-report" element={<ProfitReportPage />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  )

describe('ProfitReportPage — profit per SHIPMENT (AWB)', () => {
  it('both invoices of AWB 1726401681 show the shipment result (+95.79, profitable), marked as shared', async () => {
    renderPage()
    const r3336 = (await screen.findByText('#DH3336')).closest('tr')!
    const r3420 = screen.getByText('#DH3420').closest('tr')!
    for (const row of [r3336, r3420]) {
      expect(within(row).getByText(/\+95\.79 SAR/)).toBeInTheDocument()
      expect(within(row).getByTestId('profit-shared-shipment')).toHaveTextContent('مشترك — شحنة 2 فواتير')
      expect(within(row).getByText('+31.2%')).toBeInTheDocument()
    }
    // DH3336 alone would be −27.21 — never shown as the result, and no row is a loss row
    expect(screen.queryByText(/27\.21/)).not.toBeInTheDocument()
    // the cost column is the DHL cost recorded on THAT invoice (DH3420 has none)
    expect(within(r3336).getByTestId('profit-carrier-cost')).toHaveTextContent('211.21')
    expect(within(r3420).getByTestId('profit-carrier-cost')).not.toHaveTextContent('211.21')
    // tooltip explains the shipment math
    const tip = within(r3420).getByText(/\+95\.79 SAR/).closest('td')!.getAttribute('title')!
    expect(tip).toContain('إيراد الشحنة: 307.00')
    expect(tip).toContain('تكلفة DHL للشحنة: 211.21')
  })

  it('summary cards count shipments, and period rows come from the backend (whole filter, not the page)', async () => {
    renderPage()
    expect((await screen.findAllByText('شحنات خاسرة')).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/من 2 فاتورة · 1 شحنة/).length).toBeGreaterThan(0)
    fireEvent.click(screen.getAllByText('مجمع بالشهور')[0])
    expect((await screen.findAllByText('عدد الشحنات')).length).toBeGreaterThan(0)
    // only ONE call: nothing is recomputed from /invoices/light in the browser
    expect(apiGet.mock.calls.every(([u]) => !String(u).includes('/invoices/light'))).toBe(true)
  })
})
