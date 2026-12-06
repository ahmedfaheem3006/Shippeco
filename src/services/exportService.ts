/**
 * Server-side Excel/CSV exports. The file is built and streamed by the
 * backend from the database (every matching row, not the page on screen);
 * the browser only receives the finished file and saves it.
 */
import { useAuthStore } from '../hooks/useAuthStore'
import { env } from '../utils/env'
import { downloadBlob } from '../utils/download'
import type { ExportFormat } from '../utils/exportPeriods'

export type ExportParams = Record<string, string | number | boolean | undefined | null>

export class ExportError extends Error {
  readonly status: number
  constructor(message: string, status: number) {
    super(message)
    this.name = 'ExportError'
    this.status = status
  }
}

function buildUrl(endpoint: string, params: ExportParams): string {
  const qs = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === '' || v === false) continue
    qs.set(k, v === true ? '1' : String(v))
  }
  const q = qs.toString()
  return `${env.apiUrl}${endpoint}${q ? `?${q}` : ''}`
}

function authHeaders(): Record<string, string> {
  const token = useAuthStore.getState().token
  return token ? { Authorization: `Bearer ${token}` } : {}
}

/** Retries of a rate-limited (429) export request — GET only: nothing is ever created twice. */
export const EXPORT_MAX_RETRIES = 3
const BASE_DELAY_MS = 1000
const MAX_DELAY_MS = 15000

/** Wait before retry n (0-based): the server's Retry-After when given, else exponential backoff with jitter. */
export function retryDelayMs(retryAfter: string | null, attempt: number, random: () => number = Math.random): number {
  if (retryAfter) {
    const secs = Number(retryAfter)
    if (Number.isFinite(secs) && secs >= 0) return Math.min(secs * 1000, MAX_DELAY_MS * 4)
    const at = Date.parse(retryAfter)
    if (Number.isFinite(at)) return Math.min(Math.max(0, at - Date.now()), MAX_DELAY_MS * 4)
  }
  const exp = Math.min(BASE_DELAY_MS * 2 ** attempt, MAX_DELAY_MS)
  return Math.round(exp / 2 + random() * (exp / 2))
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) { reject(new DOMException('Aborted', 'AbortError')); return }
    const t = setTimeout(resolve, ms)
    signal?.addEventListener('abort', () => { clearTimeout(t); reject(new DOMException('Aborted', 'AbortError')) }, { once: true })
  })
}

/**
 * GET with bounded retries on 429 only (the server's per-user export lock or the
 * API rate limit). Other errors return at once; after the last retry the 429 is
 * returned so the caller shows a clear message. Never used for POST.
 */
export async function fetchExportWithRetry(url: string, init: { headers: Record<string, string>; signal?: AbortSignal }, opts: { maxRetries?: number; wait?: (ms: number, signal?: AbortSignal) => Promise<void> } = {}): Promise<Response> {
  const max = opts.maxRetries ?? EXPORT_MAX_RETRIES
  const wait = opts.wait ?? sleep
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, { method: 'GET', headers: init.headers, signal: init.signal })
    if (res.status !== 429 || attempt >= max) return res
    await wait(retryDelayMs(res.headers.get('Retry-After'), attempt), init.signal)
  }
}

async function readError(res: Response): Promise<ExportError> {
  let message = ''
  try {
    const body = await res.json()
    message = body?.error?.message || body?.message || ''
  } catch { /* not JSON */ }
  if (!message) {
    if (res.status === 401) message = 'انتهت الجلسة، سجّل الدخول مرة أخرى'
    else if (res.status === 403) message = 'ليست لديك صلاحية لتصدير هذه البيانات'
    else if (res.status === 429) message = 'الخادم مشغول بتصدير آخر لحسابك — أعدنا المحاولة عدة مرات دون نجاح؛ انتظر دقيقة ثم حاول مرة أخرى'
    else message = 'تعذّر تجهيز ملف التصدير، حاول مرة أخرى'
  }
  return new ExportError(message, res.status)
}

/** How many rows the export would contain (dialog preview). */
export async function fetchExportCount(endpoint: string, params: ExportParams, signal?: AbortSignal): Promise<number> {
  const res = await fetchExportWithRetry(buildUrl(endpoint, { ...params, count_only: 1 }), { headers: authHeaders(), signal })
  if (!res.ok) throw await readError(res)
  const body = await res.json()
  return Number(body?.data?.count ?? 0)
}

export function filenameFromDisposition(header: string | null): string | null {
  if (!header) return null
  const star = /filename\*=UTF-8''([^;]+)/i.exec(header)
  if (star) {
    try { return decodeURIComponent(star[1].trim()) } catch { /* fall through */ }
  }
  const plain = /filename="?([^";]+)"?/i.exec(header)
  return plain ? plain[1].trim() : null
}

/**
 * Downloads the export and hands it to the browser's save dialog.
 * `onProgress` receives the bytes received so far (the server streams).
 */
export async function downloadExport(
  endpoint: string,
  params: ExportParams,
  format: ExportFormat,
  opts: { fallbackName: string; signal?: AbortSignal; onProgress?: (bytes: number) => void },
): Promise<{ filename: string; bytes: number }> {
  const res = await fetchExportWithRetry(buildUrl(endpoint, { ...params, format }), { headers: authHeaders(), signal: opts.signal })
  if (!res.ok) throw await readError(res)

  const chunks: BlobPart[] = []
  let bytes = 0
  if (res.body) {
    const reader = res.body.getReader()
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      chunks.push(value)
      bytes += value.byteLength
      opts.onProgress?.(bytes)
    }
  } else {
    const buf = await res.arrayBuffer()
    chunks.push(buf)
    bytes = buf.byteLength
  }
  if (bytes === 0) throw new ExportError('وصل ملف فارغ من الخادم، حاول مرة أخرى', 500)

  const filename = filenameFromDisposition(res.headers.get('Content-Disposition')) || opts.fallbackName
  const type = format === 'xlsx'
    ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    : 'text/csv;charset=utf-8'
  downloadBlob(filename, new Blob(chunks, { type }))
  return { filename, bytes }
}
