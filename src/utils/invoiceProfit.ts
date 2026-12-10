/**
 * Profitability is per SHIPMENT (carrier + AWB), computed by the backend only
 * (same rule for the list, invoice view, profit report, dashboard, exports and
 * loss alerts):
 *   revenue = Σ totals of the shipment's invoices (returned ones excluded)
 *   cost    = Σ DHL costs recorded on those invoices
 *   net     = revenue − cost, only when the shipment has a DHL cost
 *   margin  = net ÷ revenue × 100      markup = net ÷ cost × 100
 * Every invoice of a shipment shows the shipment's result. An invoice without
 * a valid AWB is a shipment on its own. The browser never recomputes it.
 */
import type { Invoice, ShipmentProfit } from './models'

export type ProfitFilter = '' | 'profit' | 'loss' | 'break_even' | 'no_cost'
export type ProfitStatus = NonNullable<Invoice['profit_status']>

export const PROFIT_FILTER_OPTIONS: { key: ProfitFilter; label: string }[] = [
  { key: '', label: 'كل الفواتير (الربحية)' },
  { key: 'profit', label: 'رابحة' },
  { key: 'loss', label: 'خاسرة' },
  { key: 'break_even', label: 'متعادلة (صافي = 0)' },
  { key: 'no_cost', label: 'بدون تكلفة DHL' },
]

export const PROFIT_STATUS_LABEL: Record<ProfitStatus, string> = {
  profit: 'ربح',
  loss: 'خسارة',
  break_even: 'تعادل',
  no_cost: 'بدون تكلفة',
  returned: 'مرتجعة',
}

export const PROFIT_STATUS_CLASS: Record<ProfitStatus, string> = {
  profit: 'bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-400 border-green-200 dark:border-green-800/40',
  loss: 'bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-400 border-red-200 dark:border-red-800/40',
  break_even: 'bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-800/40',
  no_cost: 'bg-gray-50 dark:bg-slate-800 text-gray-400 dark:text-gray-500 border-gray-200 dark:border-slate-700',
  returned: 'bg-purple-50 dark:bg-purple-900/20 text-purple-600 dark:text-purple-400 border-purple-200 dark:border-purple-800/40',
}

/** Summary of the WHOLE filter (not the page). Counts = shipments, unless named invoice*. */
export type InvoiceProfitSummary = {
  unit?: 'shipment'
  count: number
  invoiceCount?: number
  shipmentCount?: number
  multiInvoiceShipments?: number
  revenue: number
  invoiceRevenue?: number
  countedCount: number
  countedRevenue: number
  cost: number
  net: number
  marginPct: number | null
  markupPct?: number | null
  profitCount: number
  lossCount: number
  breakEvenCount: number
  noCostCount: number
  returnedCount?: number
  reviewCount?: number
  lossTotal: number
}

/**
 * The SHIPMENT result of an invoice, as the backend sent it. null when the row
 * did not come with one (never guessed from this invoice alone: an invoice
 * without its own cost may belong to a profitable shipment, and one invoice
 * below the cost may be covered by another invoice of the same AWB).
 */
export function profitStatusOf(inv: Invoice): ProfitStatus | null {
  return inv.shipment?.status ?? inv.profit_status ?? null
}

export function netProfitOf(inv: Invoice): number | null {
  if (inv.shipment) return inv.shipment.net
  return inv.net_profit ?? null
}

/** The row belongs to a shipment shared with other invoices (same AWB). */
export function isSharedShipment(inv: Pick<Invoice, 'shipment'>): boolean {
  return (inv.shipment?.invoice_count ?? 1) > 1
}

const money = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** Tooltip text: how the shipment result is made (revenue of N invoices − DHL cost). */
export function shipmentTooltip(s: ShipmentProfit): string {
  const lines = [
    `شحنة ${s.awb ?? '—'} — ${s.invoice_count} فواتير`,
    `إيراد الشحنة: ${money(s.revenue)} ر.س`,
    `تكلفة DHL للشحنة: ${s.cost > 0 ? money(s.cost) + ' ر.س' : 'غير مسجلة'}`,
  ]
  if (s.net !== null) lines.push(`صافي الشحنة: ${fmtSigned(s.net)} ر.س`)
  if (s.margin_pct !== null) lines.push(`هامش الربح: ${s.margin_pct}% من الإيراد`)
  lines.push('النتيجة لكل الفواتير معًا — لا تُحسب لكل فاتورة منفردة')
  if (s.repeated_cost) lines.push('⚠ نفس مبلغ التكلفة مسجل على أكثر من فاتورة — يحتاج مراجعة')
  return lines.join('\n')
}

export const fmtSigned = (n: number) =>
  (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

const round2 = (n: number) => Math.round(n * 100) / 100

/**
 * The ONE profit formula set (same as the Backend's utils/invoiceProfit.ts):
 *   profit = revenue − cost
 *   margin = profit ÷ revenue × 100   (1,000 / 800 → 20 %)
 *   markup = profit ÷ cost × 100      (1,000 / 800 → 25 %)
 * null where the divisor is 0 — never Infinity / NaN.
 */
export function profitMetrics(revenue: number, cost: number): { profit: number; marginPct: number | null; markupPct: number | null } {
  const r = Number(revenue) || 0
  const c = Number(cost) || 0
  return {
    profit: round2(r - c),
    marginPct: r > 0 ? round2(((r - c) * 100) / r) : null,
    markupPct: c > 0 ? round2(((r - c) * 100) / c) : null,
  }
}
