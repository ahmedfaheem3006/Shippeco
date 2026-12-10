import { describe, expect, it } from 'vitest'
import type { Invoice, ShipmentProfit } from './models'
import { isSharedShipment, netProfitOf, profitStatusOf, shipmentTooltip } from './invoiceProfit'

const shipment = (over: Partial<ShipmentProfit> = {}): ShipmentProfit => ({
  unit_key: 'DHL:1726401681', key: '1726401681', awb: '1726401681', awb_state: 'ok',
  invoice_count: 2, active_invoice_count: 2, revenue: 307, cost: 211.21, cost_records: 1,
  repeated_cost: false, net: 95.79, status: 'profit', margin_pct: 31.2, markup_pct: 45.35, ...over,
})
const inv = (over: Partial<Invoice>): Invoice => ({ id: '1', price: 0, status: 'unpaid', ...over } as Invoice)

describe('invoice profit = the SHIPMENT result from the backend', () => {
  it('AWB 1726401681: DH3336 (184 vs 211.21) and DH3420 (123, no cost) both show the profitable shipment', () => {
    const dh3336 = inv({ invoice_number: 'DH3336', price: 184, dhl_cost: 211.21, invoice_profit_status: 'loss', invoice_net_profit: -27.21, shipment: shipment() })
    const dh3420 = inv({ invoice_number: 'DH3420', price: 123, dhl_cost: 0, invoice_profit_status: 'no_cost', shipment: shipment() })
    for (const i of [dh3336, dh3420]) {
      expect(profitStatusOf(i)).toBe('profit')
      expect(netProfitOf(i)).toBe(95.79)
      expect(isSharedShipment(i)).toBe(true)
    }
  })

  it('never guesses from the invoice alone (no shipment and no server status → unknown, not loss)', () => {
    const alone = inv({ price: 184, dhl_cost: 211.21 })
    expect(profitStatusOf(alone)).toBeNull()
    expect(netProfitOf(alone)).toBeNull()
    expect(isSharedShipment(alone)).toBe(false)
  })

  it('a single-invoice shipment is not marked shared; the server status is used as is', () => {
    const one = inv({ profit_status: 'loss', net_profit: -10, shipment: shipment({ invoice_count: 1, status: 'loss', net: -10 }) })
    expect(profitStatusOf(one)).toBe('loss')
    expect(netProfitOf(one)).toBe(-10)
    expect(isSharedShipment(one)).toBe(false)
  })

  it('collection status does not change profitability (unpaid / partial invoice of a profitable shipment)', () => {
    expect(profitStatusOf(inv({ status: 'unpaid', shipment: shipment() }))).toBe('profit')
    expect(profitStatusOf(inv({ status: 'partial', shipment: shipment() }))).toBe('profit')
  })

  it('tooltip shows how the shipment result is made', () => {
    const t = shipmentTooltip(shipment())
    expect(t).toContain('شحنة 1726401681 — 2 فواتير')
    expect(t).toContain('إيراد الشحنة: 307.00 ر.س')
    expect(t).toContain('تكلفة DHL للشحنة: 211.21 ر.س')
    expect(t).toContain('صافي الشحنة: +95.79 ر.س')
    expect(t).toContain('هامش الربح: 31.2% من الإيراد')
    expect(shipmentTooltip(shipment({ cost: 0, net: null, status: 'no_cost', margin_pct: null }))).toContain('غير مسجلة')
    expect(shipmentTooltip(shipment({ repeated_cost: true }))).toContain('يحتاج مراجعة')
  })
})
