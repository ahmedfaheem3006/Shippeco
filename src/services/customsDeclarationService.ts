/**
 * «تنزيل PDF الجمارك» — Italian export customs declaration of one invoice
 * (Backend: GET /api/invoices/:id/customs-pdf[/info]). The PDF is generated
 * server-side from a sanitized template; the browser only downloads it.
 */
import { api, ApiError } from '../utils/apiClient'
import { useAuthStore } from '../hooks/useAuthStore'
import { env } from '../utils/env'
import { can } from '../utils/permissions'
import type { SessionUser } from '../utils/models'

export type CustomsProblem =
  | 'AWB_MISSING'
  | 'AWB_SELECTION_REQUIRED'
  | 'AWB_NOT_ON_INVOICE'
  | 'SENDER_MISSING'
  | 'SENDER_CONFLICT'
  | 'SENDER_UNSUPPORTED_SCRIPT'
  | 'INVOICE_DATE_MISSING'
  | 'NOT_ITALIAN_SHIPMENT'

export interface CustomsMessage { code: CustomsProblem; ar: string; en: string }
/** Non-blocking reminder (the download stays available). */
export interface CustomsNotice { code: 'ORIGIN_UNVERIFIED'; ar: string; en: string }

export interface CustomsInfo {
  invoiceId: number
  eligible: boolean
  problems: CustomsProblem[]
  messages: CustomsMessage[]
  awbs: string[]
  awb: string | null
  senderName: string | null
  /** Resolved by the Backend (the same resolver as the PDF): invoice field → notes SHIPPER block → DHL shipment → Shipper = Client. */
  senderSource: 'invoice' | 'invoice_notes' | 'dhl_shipment' | 'shipper_same_as_client' | null
  senderCandidates?: string[]
  noticeMessages?: CustomsNotice[]
  invoiceDate: string | null
  origin: 'IT' | 'other' | 'unknown'
  filename: string | null
}

/**
 * Same rule as the Backend route: the effective `customs_pdf.generate`
 * permission (role default — every staff role except viewer — plus any
 * per-user grant / revoke). The server enforces it regardless.
 */
export function canDownloadCustomsPdf(user: Pick<SessionUser, 'role' | 'permissions'> | null | undefined): boolean {
  return can(user, 'customs_pdf.generate')
}

function isCustomsInfo(v: unknown): v is CustomsInfo {
  const o = v as Partial<CustomsInfo> | null
  return !!o && typeof o === 'object' && !Array.isArray(o)
    && typeof o.eligible === 'boolean' && Array.isArray(o.problems) && Array.isArray(o.messages) && Array.isArray(o.awbs)
}

const q = (awb?: string | null) => (awb ? `?awb=${encodeURIComponent(awb)}` : '')

export async function getCustomsInfo(invoiceId: number | string, awb?: string | null, signal?: AbortSignal): Promise<CustomsInfo> {
  const data = await api.get<unknown>(`/invoices/${encodeURIComponent(String(invoiceId))}/customs-pdf/info${q(awb)}`, { signal })
  // An unexpected payload must never break the invoice modal: report it as a failed check.
  if (!isCustomsInfo(data)) throw new ApiError('استجابة غير متوقعة من الخادم', 502, 'BAD_RESPONSE')
  return data
}

/** Thrown when the Backend refuses to generate the PDF (missing data, not Italian, …). */
export class CustomsPdfError extends ApiError {
  readonly messages: CustomsMessage[]
  readonly awbs: string[]
  constructor(message: string, status: number, code: string | undefined, details: { messages?: CustomsMessage[]; awbs?: string[] } | undefined) {
    super(message, status, code, details)
    this.messages = details?.messages ?? []
    this.awbs = details?.awbs ?? []
  }
}

export async function downloadCustomsPdf(invoiceId: number | string, awb?: string | null): Promise<{ blob: Blob; filename: string }> {
  const token = useAuthStore.getState().token
  const res = await fetch(`${env.apiUrl}/invoices/${encodeURIComponent(String(invoiceId))}/customs-pdf${q(awb)}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    cache: 'no-store',
  })
  if (res.status === 401) {
    useAuthStore.getState().logout()
    throw new CustomsPdfError('جلسة العمل منتهية. الرجاء تسجيل الدخول مجدداً.', 401, 'UNAUTHORIZED', undefined)
  }
  if (!res.ok) {
    const json = await res.json().catch(() => null)
    throw new CustomsPdfError(json?.error?.message || 'تعذر إنشاء PDF الجمارك', res.status, json?.error?.code, json?.error?.details)
  }
  const blob = await res.blob()
  if (blob.type && blob.type !== 'application/pdf') throw new CustomsPdfError('استجابة غير متوقعة من الخادم', 502, 'BAD_RESPONSE', undefined)
  const cd = res.headers.get('content-disposition') ?? ''
  const filename = /filename="([^"]+)"/.exec(cd)?.[1] ?? (awb ? `C.C ${awb}.pdf` : 'C.C.pdf')
  return { blob, filename }
}
