import type { ShipmentProfit } from '../utils/models'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { api } from '../utils/apiClient'
import {
  computeProfitRange,
  formatSar,
  isLocalInvoice,
  type ProfitPeriod,
  type ProfitTab,
  type ProfitInvoiceRow,
  type ProfitSummary,
  type ClientProfitRow,
  type MonthlyProfitRow,
  type ProfitChartPoint,
} from '../utils/profitReport'

const PAGE_SIZE = 50

/* ═══════════════════════════════════════════════════
   FETCH — /profit-data only. Profit is per SHIPMENT (AWB) and is computed by
   the backend; the browser never recomputes it from a page of invoices.
   ═══════════════════════════════════════════════════ */

async function fetchProfitData(params: {
  date_from: string
  date_to: string
  local_only: boolean
  search: string
  page: number
  limit: number
}) {
  const qs = new URLSearchParams({
    date_from: params.date_from,
    date_to: params.date_to,
    local_only: params.local_only ? '1' : '0',
    search: params.search,
    page: String(params.page),
    limit: String(params.limit),
  })
  const result = await api.get(`/invoices/profit-data?${qs}`)
  if (!result || !(result.summary || result.invoices)) throw new Error('تعذر تحميل تقرير الأرباح من الخادم')
  return result
}

/** One invoice row of the report: the invoice + its SHIPMENT's result (from the backend). */
export function toProfitReportRow(inv: any): ProfitInvoiceRow {
  const shipment: ShipmentProfit | null = inv.shipment ?? null
  const invoiceCost = Number(inv.dhlCost) || 0
  const counted = !!shipment && (shipment.status === 'profit' || shipment.status === 'loss' || shipment.status === 'break_even')
  return {
    id: String(inv.id || ''),
    invoiceNumber: inv.invoiceNumber || String(inv.id || ''),
    client: inv.client || '—',
    awb: inv.awb || '',
    carrier: inv.carrier || '—',
    status: inv.status || 'unpaid',
    date: inv.date || '—',
    price: Number(inv.price) || 0,
    // the DHL cost recorded on THIS invoice (the shipment's total cost is in `shipment`)
    cost: invoiceCost > 0 ? invoiceCost : null,
    profit: counted ? shipment!.net : null,
    marginPct: counted ? shipment!.margin_pct : null,
    hasCost: counted,
    losing: shipment?.status === 'loss',
    isLocal: isLocalInvoice(inv),
    weight: inv.weight ? Number(inv.weight) : null,
    finalWeight: String(inv.finalWeight || ''),
    shipment,
    shared: (shipment?.invoice_count ?? 1) > 1,
    raw: inv,
  }
}

/* ═══════════════════════════════════════════════════
   HOOK
   ═══════════════════════════════════════════════════ */

export function useProfitReportPage() {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [serverSummary, setServerSummary] = useState<ProfitSummary | null>(null)
  const [invoiceRows, setInvoiceRows] = useState<ProfitInvoiceRow[]>([])
  const [clientRows, setClientRows] = useState<ClientProfitRow[]>([])
  const [dailyRows, setDailyRows] = useState<MonthlyProfitRow[]>([])
  const [weeklyRows, setWeeklyRows] = useState<MonthlyProfitRow[]>([])
  const [monthlyRows, setMonthlyRows] = useState<MonthlyProfitRow[]>([])
  const [yearlyRows, setYearlyRows] = useState<MonthlyProfitRow[]>([])
  const [chartData, setChartData] = useState<ProfitChartPoint[]>([])
  const [pagination, setPagination] = useState({ page: 1, limit: PAGE_SIZE, total: 0, pages: 1 })

  const [period, setPeriod] = useState<ProfitPeriod>('month')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [tab, setTab] = useState<ProfitTab>('invoices')
  const [localOnly, setLocalOnly] = useState(true)
  const [currentPage, setCurrentPage] = useState(1)

  // ── Debounce Search Query ──
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(query)
    }, 500)
    return () => clearTimeout(timer)
  }, [query])

  const range = useMemo(() => computeProfitRange(period, { from, to }), [from, period, to])

  const fetchData = useCallback(
    async (pageNum?: number) => {
      setLoading(true)
      setError(null)
      const pg = pageNum ?? currentPage

      try {
        const data = await fetchProfitData({
          date_from: range.from,
          date_to: range.to,
          local_only: localOnly,
          search: debouncedQuery,
          page: pg,
          limit: PAGE_SIZE,
        })

        if (data.summary) {
          setServerSummary({
            totalCount: data.summary.totalCount || 0,
            localCount: data.summary.totalCount || 0,
            shipmentCount: data.summary.shipmentCount ?? data.summary.totalCount ?? 0,
            revenue: data.summary.revenue || 0,
            localRevenue: data.summary.revenue || 0,
            countedCount: data.summary.countedCount || 0,
            uncountedCount: data.summary.uncountedCount || 0,
            cost: data.summary.cost || 0,
            profit: data.summary.profit || 0,
            avgMarginPct: data.summary.avgMarginPct || 0,
            losingCount: data.summary.losingCount || 0,
            bestMargin: data.summary.bestMargin || 0,
            worstMargin: data.summary.worstMargin || 0,
            avgProfit: data.summary.avgProfit || 0,
          })
        }

        setInvoiceRows(Array.isArray(data.invoices) ? data.invoices.map(toProfitReportRow) : [])
        setChartData(data.chartData ?? [])
        setClientRows(data.clientRows ?? [])
        // Period rows of the WHOLE filter, per shipment, from the backend (not from this page of invoices).
        setDailyRows(data.periodRows?.daily ?? [])
        setWeeklyRows(data.periodRows?.weekly ?? [])
        setMonthlyRows(data.periodRows?.monthly ?? [])
        setYearlyRows(data.periodRows?.yearly ?? [])

        if (data.pagination) setPagination(data.pagination)
      } catch (e: any) {
        console.error('[ProfitReport] Error:', e.message)
        setError(e.message || 'فشل تحميل البيانات')
      } finally {
        setLoading(false)
      }
    },
    [range.from, range.to, localOnly, debouncedQuery, currentPage],
  )

  // ── Auto-fetch on search, period, date range, or localOnly change ──
  useEffect(() => {
    void fetchData()
  }, [fetchData])

  const refresh = useCallback(async () => {
    if (!from || !to) {
      const init = computeProfitRange(period, { from: '', to: '' })
      setFrom(init.from)
      setTo(init.to)
    }
    setCurrentPage(1)
    await fetchData(1)
  }, [fetchData, from, to, period])

  const onSetPeriod = useCallback((p: ProfitPeriod) => {
    const next = computeProfitRange(p, { from: '', to: '' })
    setPeriod(p)
    setFrom(next.from)
    setTo(next.to)
    setCurrentPage(1)
  }, [])

  const triggerSearch = useCallback(() => {
    setDebouncedQuery(query)
    setCurrentPage(1)
    void fetchData(1)
  }, [query, fetchData])

  const onSetQuery = useCallback((q: string) => { setQuery(q); setCurrentPage(1) }, [])
  const onSetTab = useCallback((t: ProfitTab) => { setTab(t); setCurrentPage(1) }, [])
  const onSetLocalOnly = useCallback((val: boolean) => { setLocalOnly(val); setCurrentPage(1) }, [])
  const onSetPage = useCallback((pg: number) => { setCurrentPage(pg); void fetchData(pg) }, [fetchData])

  const summary: ProfitSummary = serverSummary ?? {
    totalCount: 0, localCount: 0, revenue: 0, localRevenue: 0,
    countedCount: 0, uncountedCount: 0, cost: 0, profit: 0,
    avgMarginPct: 0, losingCount: 0, bestMargin: 0, worstMargin: 0, avgProfit: 0,
  }

  const summaryCards = useMemo(() => {
    const profitColor = summary.profit >= 0 ? '#22c55e' : '#ef4444'
    const shippecoCost = summary.cost + summary.profit
    return {
      revenue: { label: 'الإيرادات', value: formatSar(summary.revenue), sub: `من ${summary.totalCount} فاتورة · ${summary.shipmentCount ?? summary.totalCount} شحنة`, color: '#eab308', icon: 'revenue' as const },
      shippecoCost: { label: 'تكلفة Shippeco', value: formatSar(shippecoCost), sub: `من ${summary.countedCount} شحنة محسوبة`, color: '#8b5cf6', icon: 'margin' as const },
      cost: { label: 'تكلفة DHL', value: formatSar(summary.cost), sub: `من ${summary.countedCount} شحنة محسوبة`, color: '#ef4444', icon: 'cost' as const },
      profit: { label: 'صافي الربح', value: formatSar(summary.profit), sub: `من ${summary.countedCount} شحنة`, color: profitColor, icon: 'profit' as const },
      margin: { label: 'هامش الربح (من الإيراد)', value: `${summary.avgMarginPct.toFixed(1)}%`, sub: `صافي ÷ إيراد ${summary.countedCount} شحنة محسوبة`, color: '#6366f1', icon: 'margin' as const },
      avgProfit: { label: 'متوسط الربح / شحنة', value: formatSar(summary.avgProfit), sub: `أفضل: ${summary.bestMargin.toFixed(1)}% | أسوأ: ${summary.worstMargin.toFixed(1)}%`, color: '#06b6d4', icon: 'avg' as const },
      uncounted: { label: 'غير محسوبة', value: String(summary.uncountedCount), sub: 'شحنات بدون تكلفة DHL', color: '#9ca3af', icon: 'uncounted' as const },
      losing: { label: 'شحنات خاسرة', value: String(summary.losingCount), sub: 'تكلفة الشحنة أعلى من إيراد كل فواتيرها', color: '#ef4444', icon: 'losing' as const },
    }
  }, [summary])

  return {
    loading, error, refresh,
    period, setPeriod: onSetPeriod,
    from, setFrom, to, setTo,
    query, setQuery: onSetQuery, triggerSearch,
    tab, setTab: onSetTab,
    localOnly, setLocalOnly: onSetLocalOnly,
    range, summary, summaryCards,
    invoiceRows, allInvoiceRows: invoiceRows,
    clientRows, allClientRows: clientRows,
    dailyRows, weeklyRows, monthlyRows, yearlyRows,
    chartData,
    currentPage, setCurrentPage: onSetPage,
    totalPages: pagination.pages,
    totalClientPages: Math.ceil(clientRows.length / PAGE_SIZE) || 1,
    pageSize: PAGE_SIZE,
    totalFiltered: pagination.total,
  }
}