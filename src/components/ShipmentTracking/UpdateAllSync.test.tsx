import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import type { UpdateAllRun, UpdateAllStatus } from '../../services/shipmentTracking.service'

vi.mock('react-hot-toast', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

import { AutoSweepNote, UpdateAllButton, UpdateAllProgress, UpdateAllSummary } from './UpdateAllSync'

afterEach(() => cleanup())

const run = (over: Partial<UpdateAllRun> = {}): UpdateAllRun => ({
  id: 7, status: 'running', pause_reason: null, total: 1500, processed: 250, remaining: 1250, percent: 16.7, updated: 180, unchanged: 45, synced_meanwhile: 0,
  delivered_skipped: 20, no_longer_tracked: 0, failed: 5, failed_breakdown: { dhl_no_data: 3, rejected: 1, temporary: 1 }, failures: [],
  started_at: '2026-11-30T12:00:00Z', finished_at: null, duration_seconds: 75, started_by: 1, ...over,
})
const status: UpdateAllStatus = {
  eligible: 1121, delivered: 4698, run: null, other_running: null, blocked: null,
  auto: { interval_minutes: 15, enabled: true, last_cycle_at: '2026-11-30T12:00:05Z', last_success_at: null, next_slot_at: '2026-11-30T12:15:00.000Z', continuing: false },
}

describe('«تحديث كل البوليصات من DHL» — English (LTR) and Arabic (RTL)', () => {
  it('button: «Update All Shipments from DHL» / «تحديث كل البوليصات من DHL»; while running: «Updating shipments from DHL...»', () => {
    render(<UpdateAllButton status={status} running={false} onOpen={() => undefined} lang="en" />)
    expect(screen.getByTestId('update-all-button').textContent).toContain('Update All Shipments from DHL')
    cleanup()
    render(<UpdateAllButton status={status} running onOpen={() => undefined} lang="en" />)
    expect(screen.getByTestId('update-all-button').textContent).toContain('Updating shipments from DHL...')
    cleanup()
    render(<UpdateAllButton status={status} running={false} onOpen={() => undefined} />)
    expect(screen.getByTestId('update-all-button').textContent).toContain('تحديث كل البوليصات من DHL')
  })

  it('progress in English: Processed 250 / 1,500, Updated, Unchanged, Delivered skipped, Failed, Remaining, 16.7%, left-to-right', () => {
    render(<UpdateAllProgress run={run()} blocked={null} lang="en" />)
    const p = screen.getByTestId('update-all-progress')
    expect(p.getAttribute('dir')).toBe('ltr')
    expect(p.textContent).toContain('Updating shipments from DHL...')
    expect(within(p).getByTestId('update-all-processed').textContent).toBe('Processed: 250 / 1,500 · 16.7%')
    for (const label of ['Updated180', 'Unchanged45', 'Delivered skipped20', 'Failed5', 'Remaining1,250']) expect(p.textContent).toContain(label)
  })

  it('progress in Arabic is right-to-left; a budget pause is explained', () => {
    render(<UpdateAllProgress run={run({ status: 'paused', pause_reason: 'budget_exhausted' })} blocked={null} />)
    const p = screen.getByTestId('update-all-progress')
    expect(p.getAttribute('dir')).toBe('rtl')
    expect(p.textContent).toContain('توقف مؤقتًا لبلوغ حد طلبات DHL اليومي — يُستأنف تلقائيًا في اليوم التالي.')
  })

  it('summary in English: "DHL shipment synchronization completed" only without failures', () => {
    const { rerender } = render(<MemoryRouter><UpdateAllSummary run={run({ status: 'completed', failed: 0, remaining: 0, processed: 1500, percent: 100, finished_at: '2026-11-30T12:09:00Z', duration_seconds: 540 })} onDismiss={() => undefined} lang="en" /></MemoryRouter>)
    let done = screen.getByTestId('update-all-done')
    expect(done.getAttribute('dir')).toBe('ltr')
    expect(done.textContent).toContain('DHL shipment synchronization completed')
    expect(done.textContent).toContain('Duration9m 0s')
    expect(done.textContent).toContain('Total checked1,500')
    rerender(<MemoryRouter><UpdateAllSummary run={run({ status: 'completed', failed: 2, failures: [{ awb: '1234567890', reason: 'temporary', error_code: 'DHL_SERVER', attempts: 3, normalized_status: 'IN_TRANSIT' }] })} onDismiss={() => undefined} lang="en" /></MemoryRouter>)
    done = screen.getByTestId('update-all-done')
    expect(done.textContent).toContain('DHL shipment synchronization completed — 2 could not be updated')
    expect(done.textContent).toContain('Temporary — the automatic sync retries it')
  })

  it('the automatic sweep note (English)', () => {
    render(<AutoSweepNote status={status} lang="en" />)
    expect(screen.getByTestId('auto-sweep-note').textContent).toContain('Automatic DHL update every 15 minutes for every undelivered shipment — even with SHIPPEC closed')
  })
})
