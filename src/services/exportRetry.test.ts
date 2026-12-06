import { afterEach, describe, expect, it, vi } from 'vitest'
import { EXPORT_MAX_RETRIES, fetchExportWithRetry, retryDelayMs } from './exportService'
import { profitMetrics } from '../utils/invoiceProfit'
import { canViewAuditLog } from '../utils/auditLog'

const res = (status: number, headers: Record<string, string> = {}) => new Response(status === 200 ? 'file' : '{}', { status, headers })

afterEach(() => vi.unstubAllGlobals())

describe('export downloads and HTTP 429 (finding #10)', () => {
  it('a 429 is retried after the server\'s Retry-After, then the file arrives — one GET per attempt, never a POST', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(res(429, { 'Retry-After': '3' })).mockResolvedValueOnce(res(200))
    vi.stubGlobal('fetch', fetchMock)
    const waits: number[] = []
    const r = await fetchExportWithRetry('/api/invoices/export?format=xlsx', { headers: {} }, { wait: async (ms) => { waits.push(ms) } })
    expect(r.status).toBe(200)
    expect(waits).toEqual([3000])
    expect(fetchMock).toHaveBeenCalledTimes(2)
    for (const call of fetchMock.mock.calls) expect(call[1].method).toBe('GET')
  })

  it('repeated 429s: bounded (max retries), exponential backoff with jitter, then the 429 is returned for a clear message', async () => {
    const fetchMock = vi.fn().mockImplementation(async () => res(429))
    vi.stubGlobal('fetch', fetchMock)
    const waits: number[] = []
    const r = await fetchExportWithRetry('/api/x/export', { headers: {} }, { wait: async (ms) => { waits.push(ms) } })
    expect(r.status).toBe(429)
    expect(fetchMock).toHaveBeenCalledTimes(EXPORT_MAX_RETRIES + 1)
    expect(waits).toHaveLength(EXPORT_MAX_RETRIES)
    expect(waits[0]).toBeGreaterThanOrEqual(500)
    expect(waits[0]).toBeLessThanOrEqual(1000)
    expect(waits[2]).toBeGreaterThanOrEqual(2000)
    expect(waits[2]).toBeLessThanOrEqual(4000)
  })

  it('other errors are not retried (no duplicate work); a cancelled download stops waiting', async () => {
    const fetchMock = vi.fn().mockResolvedValue(res(500))
    vi.stubGlobal('fetch', fetchMock)
    expect((await fetchExportWithRetry('/api/x/export', { headers: {} })).status).toBe(500)
    expect(fetchMock).toHaveBeenCalledTimes(1)

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(res(429, { 'Retry-After': '30' })))
    const ctrl = new AbortController()
    const p = fetchExportWithRetry('/api/x/export', { headers: {}, signal: ctrl.signal })
    setTimeout(() => ctrl.abort(), 10)
    await expect(p).rejects.toThrow(/abort/i)
  })

  it('Retry-After as seconds or HTTP date; capped; jitter stays within its window', () => {
    expect(retryDelayMs('2', 0)).toBe(2000)
    expect(retryDelayMs('9999', 0)).toBe(60000)
    expect(retryDelayMs(new Date(Date.now() + 5000).toUTCString(), 0)).toBeGreaterThan(3000)
    expect(retryDelayMs(null, 0, () => 0)).toBe(500)
    expect(retryDelayMs(null, 0, () => 1)).toBe(1000)
    expect(retryDelayMs(null, 10, () => 1)).toBe(15000)
  })
})

describe('profit margin (finding #8)', () => {
  it('margin = profit ÷ revenue; markup = profit ÷ cost', () => {
    expect(profitMetrics(1000, 800)).toEqual({ profit: 200, marginPct: 20, markupPct: 25 })
    expect(profitMetrics(457, 210)).toEqual({ profit: 247, marginPct: 54.05, markupPct: 117.62 })
    expect(profitMetrics(0, 50).marginPct).toBeNull()
    expect(profitMetrics(250, 0).markupPct).toBeNull()
  })
})

describe('audit log visibility (finding #5)', () => {
  it('only the roles the Backend allows see «سجل العمليات»', () => {
    expect(['admin', 'manager'].map(canViewAuditLog)).toEqual([true, true])
    expect(['accountant', 'employee', 'viewer', '', null, undefined].map(canViewAuditLog)).toEqual([false, false, false, false, false, false])
  })
})
