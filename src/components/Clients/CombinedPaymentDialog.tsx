import { useCallback, useEffect, useId, useRef, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  ExternalLink,
  Loader2,
  MessageCircle,
  RefreshCw,
  ShieldAlert,
  X,
  XCircle,
} from 'lucide-react'
import { Dialog } from '../shared/Dialog'
import { ApiError } from '../../utils/apiClient'
import { copyText } from '../../utils/clipboard'
import { openWhatsApp } from '../../utils/whatsapp'
import { createPaymentLink } from '../../services/paymobService'
import {
  TERMINAL_GROUP_STATES,
  createPaymentGroup,
  getPaymentGroupStatus,
  paymentGroupErrorText,
  previewPaymentGroup,
  type GroupPreview,
  type GroupStatus,
} from '../../services/paymentGroupService'
import { PAYMENT_EVENTS, batchTouchesLink, useRealtimeRefresh } from '../../hooks/useRealtimeRefresh'
import { describeGroupState, sar, when, type View } from './combinedPaymentState'

/** One selected invoice as the profile knows it (only used for a single-invoice link). */
export type SelectedInvoice = { id: number; invoice_number: string | null; remaining: number }

type Props = {
  open: boolean
  clientId: number
  clientName: string
  clientPhone?: string | null
  /** The employee's selection, already limited to payable invoices. */
  invoices: SelectedInvoice[]
  onClose: () => void
  /** A link was created — the caller clears its selection. */
  onCreated?: () => void
  /** Money landed on the link — the caller re-reads balances. */
  onPaymentApplied?: () => void
}

/** How often to ask the server while waiting, and for how long at most. */
export const STATUS_POLL_MS = 5000
export const STATUS_POLL_MAX = 360 // 30 minutes

type Created = {
  linkId: number | null
  url: string
  reference: string | null
  total: string
  count: number
  invoiceNumbers: string[]
  expiresAt: string | null
  alreadyExisted: boolean
  superseded: number
}

const TONE_CLASS: Record<View['tone'], string> = {
  wait: 'bg-slate-50 border-slate-200 text-slate-700 dark:bg-slate-800/60 dark:border-slate-700 dark:text-slate-200',
  busy: 'bg-sky-50 border-sky-200 text-sky-800 dark:bg-sky-900/20 dark:border-sky-800 dark:text-sky-200',
  ok: 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-900/20 dark:border-emerald-800 dark:text-emerald-200',
  warn: 'bg-amber-50 border-amber-200 text-amber-800 dark:bg-amber-900/20 dark:border-amber-800 dark:text-amber-200',
  bad: 'bg-red-50 border-red-200 text-red-800 dark:bg-red-900/20 dark:border-red-800 dark:text-red-200',
}

function ToneIcon({ tone }: { tone: View['tone'] }) {
  if (tone === 'ok') return <CheckCircle2 size={18} aria-hidden />
  if (tone === 'busy') return <Loader2 size={18} className="animate-spin" aria-hidden />
  if (tone === 'warn') return <ShieldAlert size={18} aria-hidden />
  if (tone === 'bad') return <XCircle size={18} aria-hidden />
  return <Clock size={18} aria-hidden />
}

export function CombinedPaymentDialog({ open, clientId, clientName, clientPhone, invoices, onClose, onCreated, onPaymentApplied }: Props) {
  const headingId = useId()
  const isGroup = invoices.length > 1
  const ids = invoices.map((i) => i.id)
  const idsKey = ids.join(',')

  const [preview, setPreview] = useState<GroupPreview | null>(null)
  const [previewing, setPreviewing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [supersede, setSupersede] = useState(false)
  const [creating, setCreating] = useState(false)
  const [created, setCreated] = useState<Created | null>(null)
  const [copied, setCopied] = useState(false)
  const [status, setStatus] = useState<GroupStatus | null>(null)
  const [pollsLeft, setPollsLeft] = useState(STATUS_POLL_MAX)
  const creatingRef = useRef(false)
  const appliedRef = useRef<string | null>(null)

  /* ── preview (server prices the selection) ── */
  const loadPreview = useCallback(async (opts?: { keepError?: boolean }) => {
    if (!isGroup) return
    setPreviewing(true)
    if (!opts?.keepError) setError(null)
    try {
      const p = await previewPaymentGroup(clientId, idsKey.split(',').map(Number))
      setPreview(p)
    } catch (e) {
      setPreview(null)
      setError(paymentGroupErrorText(e))
    } finally {
      setPreviewing(false)
    }
  }, [clientId, idsKey, isGroup])

  // Every time the dialog opens it starts clean (reset during render, not in an effect).
  const [wasOpen, setWasOpen] = useState(false)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      setCreated(null)
      setStatus(null)
      setNotice(null)
      setSupersede(false)
      setCopied(false)
      setPollsLeft(STATUS_POLL_MAX)
      setError(null)
      setPreviewing(isGroup)
    }
  }

  // …and the server prices the current selection.
  useEffect(() => {
    if (!open || !isGroup) return
    let cancelled = false
    previewPaymentGroup(clientId, idsKey.split(',').map(Number)).then(
      (p) => { if (!cancelled) { setPreview(p); setPreviewing(false) } },
      (e: unknown) => { if (!cancelled) { setPreview(null); setError(paymentGroupErrorText(e)); setPreviewing(false) } },
    )
    return () => { cancelled = true }
  }, [open, isGroup, clientId, idsKey])

  /* ── create ONE link ── */
  const create = async () => {
    if (creatingRef.current) return
    creatingRef.current = true
    setCreating(true)
    setError(null)
    setNotice(null)
    try {
      if (isGroup) {
        if (!preview) return
        const g = await createPaymentGroup({ clientId, invoiceIds: ids, expectedTotal: preview.total, supersede })
        setCreated({
          linkId: g.link_id,
          url: g.payment_url,
          reference: g.reference,
          total: g.total,
          count: g.count,
          invoiceNumbers: g.invoices.map((i) => i.invoice_number || `#${i.invoice_id}`),
          expiresAt: g.expires_at,
          alreadyExisted: false,
          superseded: g.superseded_link_ids?.length || 0,
        })
      } else {
        const inv = invoices[0]
        const phone = (clientPhone || '').trim()
        if (!phone) {
          setError('أضف رقم جوال العميل أولاً — يشترطه Paymob لرابط الفاتورة الواحدة.')
          return
        }
        const r = await createPaymentLink({
          invoice_id: inv.id,
          amount: Math.round(inv.remaining * 100) / 100,
          client_name: clientName,
          client_phone: phone,
          description: `دفع الفاتورة ${inv.invoice_number || inv.id} للعميل ${clientName}`,
        })
        const url = r.payment_url_full || r.payment_url || r.payment_link
        if (!url) throw new Error('لم يُرجع الخادم رابط الدفع')
        setCreated({
          linkId: r.link_id ?? null,
          url,
          reference: null,
          total: String(inv.remaining),
          count: 1,
          invoiceNumbers: [inv.invoice_number || `#${inv.id}`],
          expiresAt: null,
          alreadyExisted: Boolean(r.already_exists),
          superseded: 0,
        })
      }
      onCreated?.()
    } catch (e) {
      const code = e instanceof ApiError ? e.code : undefined
      setError(paymentGroupErrorText(e))
      // The server refused because the facts changed — show the fresh numbers.
      if (code === 'STALE_TOTAL' || code === 'OVERLAPPING_LINKS' || code === 'INVOICE_NOT_PAYABLE') {
        if (code === 'STALE_TOTAL') setNotice('تم تحديث المبالغ من الخادم — راجعها ثم أنشئ الرابط.')
        void loadPreview({ keepError: true })
      }
    } finally {
      creatingRef.current = false
      setCreating(false)
    }
  }

  /* ── live status: socket events + bounded polling ── */
  const linkId = created?.linkId ?? null
  const terminal = status ? TERMINAL_GROUP_STATES.includes(status.state) : false

  const applyStatus = useCallback((s: GroupStatus) => {
    setStatus(s)
    const moneyIn = s.state === 'paid' || s.state === 'partially_paid' || s.state === 'review'
    // Per link: a new link never inherits the previous link's mark.
    const mark = `${s.link_id}:${s.state}:${s.paid_amount}`
    if (moneyIn && appliedRef.current !== mark) {
      appliedRef.current = mark
      onPaymentApplied?.()
    }
  }, [onPaymentApplied])

  const fetchStatus = useCallback(async () => {
    if (!linkId) return
    try {
      applyStatus(await getPaymentGroupStatus(linkId))
    } catch {
      /* transient — the next tick retries */
    }
  }, [linkId, applyStatus])

  // First read as soon as a link exists (later reads: polling + socket events).
  useEffect(() => {
    if (!open || !linkId) return
    let cancelled = false
    getPaymentGroupStatus(linkId).then((s) => { if (!cancelled) applyStatus(s) }, () => { /* the poll retries */ })
    return () => { cancelled = true }
  }, [open, linkId, applyStatus])

  useEffect(() => {
    if (!open || !linkId || terminal || pollsLeft <= 0) return
    const t = setTimeout(() => {
      setPollsLeft((n) => n - 1)
      void fetchStatus()
    }, STATUS_POLL_MS)
    return () => clearTimeout(t)
  }, [open, linkId, terminal, pollsLeft, fetchStatus, status])

  useRealtimeRefresh(PAYMENT_EVENTS, (batch) => {
    if (open && linkId && batchTouchesLink(batch, linkId, ids)) void fetchStatus()
  })

  /* ── share ── */
  const copy = async () => {
    if (!created) return
    try {
      await copyText(created.url)
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    } catch {
      setError('تعذّر النسخ تلقائياً — حدّد الرابط وانسخه يدوياً.')
    }
  }

  const shareMessage = created
    ? [
        `مرحباً ${clientName}،`,
        created.count > 1
          ? `رابط دفع موحّد لـ ${created.count} فواتير (${created.invoiceNumbers.join('، ')})`
          : `رابط دفع الفاتورة ${created.invoiceNumbers[0]}`,
        `المبلغ: ${sar(created.total)}`,
        created.url,
        'شكراً لتعاملكم مع شيب بيك',
      ].join('\n')
    : ''

  const share = () => {
    if (!created || !clientPhone) return
    if (!openWhatsApp(clientPhone, shareMessage)) setError('رقم جوال العميل غير صالح لواتساب.')
  }

  const view = describeGroupState(status)
  const overlap = preview?.overlapping_links || []
  const canCreate = isGroup ? Boolean(preview) && !previewing && (overlap.length === 0 || supersede) : invoices.length === 1
  const singleTotal = !isGroup && invoices[0] ? invoices[0].remaining : 0

  return (
    <Dialog open={open} onRequestClose={onClose} labelledBy={headingId} panelClassName="sm:max-w-xl">
      <div data-testid="combined-payment-dialog" className="flex flex-col max-h-[85vh]">
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-200 dark:border-slate-700">
          <h2 id={headingId} className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
            <CreditCard size={18} className="text-indigo-500" aria-hidden />
            {isGroup ? 'رابط دفع موحّد' : 'رابط دفع'} — {clientName}
          </h2>
          <button type="button" onClick={onClose} aria-label="إغلاق" className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700">
            <X size={18} />
          </button>
        </div>

        <div className="px-5 py-4 overflow-y-auto space-y-4 text-sm">
          {!created && (
            <>
              {isGroup && previewing && (
                <div className="space-y-2" data-testid="combined-payment-loading" aria-busy="true">
                  {[0, 1, 2].map((i) => (
                    <div key={i} className="h-9 rounded-lg bg-slate-100 dark:bg-slate-700/60 animate-pulse" />
                  ))}
                </div>
              )}

              {isGroup && preview && !previewing && (
                <>
                  <p className="text-slate-600 dark:text-slate-300">
                    سيُنشأ <strong>رابط واحد</strong> يغطي <strong data-testid="combined-payment-count">{preview.count}</strong> فواتير بالمتبقي الفعلي على كل فاتورة:
                  </p>
                  <div className="rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
                    <table className="w-full text-xs">
                      <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500">
                        <tr>
                          <th className="text-start px-3 py-2 font-bold">الفاتورة</th>
                          <th className="text-start px-3 py-2 font-bold">الإجمالي</th>
                          <th className="text-start px-3 py-2 font-bold">المدفوع</th>
                          <th className="text-start px-3 py-2 font-bold">المتبقي</th>
                        </tr>
                      </thead>
                      <tbody>
                        {preview.invoices.map((l) => (
                          <tr key={l.invoice_id} className="border-t border-slate-100 dark:border-slate-700" data-testid="combined-payment-line">
                            <td className="px-3 py-2 font-inter font-bold">{l.invoice_number || `#${l.invoice_id}`}</td>
                            <td className="px-3 py-2 font-inter">{sar(l.total)}</td>
                            <td className="px-3 py-2 font-inter text-emerald-600">{sar(l.paid_amount)}</td>
                            <td className="px-3 py-2 font-inter text-red-600 font-bold">{sar(l.remaining)}</td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot className="bg-indigo-50/60 dark:bg-indigo-900/20">
                        <tr className="border-t border-slate-200 dark:border-slate-700">
                          <td colSpan={3} className="px-3 py-2 font-bold">الإجمالي المستحق</td>
                          <td className="px-3 py-2 font-inter font-black text-indigo-700 dark:text-indigo-300" data-testid="combined-payment-total">
                            {sar(preview.total)}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>

                  {overlap.length > 0 && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 dark:bg-amber-900/20 dark:border-amber-800 p-3 space-y-2" data-testid="combined-payment-overlap">
                      <p className="flex items-center gap-2 font-bold text-amber-800 dark:text-amber-200">
                        <AlertTriangle size={16} aria-hidden /> بعض الفواتير لديها روابط دفع سارية
                      </p>
                      <ul className="text-xs text-amber-800 dark:text-amber-200 list-disc ps-5">
                        {overlap.map((o) => (
                          <li key={o.link_id}>
                            {o.reference || `#${o.link_id}`} — {sar(o.amount)} — {when(o.created_at)}
                            {Number(o.paid_amount) > 0 ? ' (عليه تحصيل — لن يُلغى)' : ''}
                          </li>
                        ))}
                      </ul>
                      <label className="flex items-center gap-2 text-xs font-bold text-amber-900 dark:text-amber-100 cursor-pointer">
                        <input type="checkbox" checked={supersede} onChange={(e) => setSupersede(e.target.checked)} data-testid="combined-payment-supersede" />
                        إلغاء الروابط السابقة غير المدفوعة واستبدالها بهذا الرابط
                      </label>
                    </div>
                  )}
                </>
              )}

              {!isGroup && invoices[0] && (
                <p className="text-slate-600 dark:text-slate-300">
                  رابط دفع للفاتورة <strong className="font-inter">{invoices[0].invoice_number || `#${invoices[0].id}`}</strong> بالمتبقي{' '}
                  <strong className="font-inter">{sar(singleTotal)}</strong>.
                </p>
              )}
            </>
          )}

          {created && (
            <div className="space-y-3" data-testid="combined-payment-created">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 dark:bg-emerald-900/20 dark:border-emerald-800 p-3">
                <p className="flex items-center gap-2 font-bold text-emerald-800 dark:text-emerald-200">
                  <CheckCircle2 size={16} aria-hidden />
                  {created.alreadyExisted ? 'يوجد رابط سارٍ لهذه الفاتورة — هذا هو' : created.count > 1 ? `تم إنشاء رابط موحّد لـ ${created.count} فواتير` : 'تم إنشاء رابط الدفع'}
                </p>
                <p className="text-xs text-emerald-700 dark:text-emerald-300 mt-1">
                  {created.invoiceNumbers.join('، ')} — الإجمالي <span className="font-inter font-bold">{sar(created.total)}</span>
                  {created.reference ? <> — المرجع <span className="font-inter">{created.reference}</span></> : null}
                </p>
                {created.expiresAt && <p className="text-xs text-emerald-700/80 dark:text-emerald-300/80 mt-1">صالح حتى {when(created.expiresAt)}</p>}
                {created.superseded > 0 && <p className="text-xs text-emerald-700/80 mt-1">أُلغي {created.superseded} رابط سابق غير مدفوع.</p>}
              </div>

              <div className="flex items-stretch gap-2">
                <input
                  readOnly
                  value={created.url}
                  onFocus={(e) => e.currentTarget.select()}
                  dir="ltr"
                  aria-label="رابط الدفع"
                  data-testid="combined-payment-url"
                  className="flex-1 min-w-0 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-inter text-xs"
                />
                <button
                  type="button"
                  onClick={copy}
                  data-testid="combined-payment-copy"
                  className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold transition active:scale-95"
                >
                  {copied ? <CheckCircle2 size={14} aria-hidden /> : <Copy size={14} aria-hidden />}
                  {copied ? 'تم النسخ' : 'نسخ'}
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {clientPhone && (
                  <button type="button" onClick={share} data-testid="combined-payment-whatsapp" className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition active:scale-95">
                    <MessageCircle size={14} aria-hidden /> إرسال عبر واتساب
                  </button>
                )}
                <a href={created.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800">
                  <ExternalLink size={14} aria-hidden /> فتح صفحة الدفع
                </a>
              </div>

              {created.linkId && (
                <div className={`rounded-xl border p-3 ${TONE_CLASS[view.tone]}`} role="status" aria-live="polite" data-testid="combined-payment-status" data-state={status?.state || 'pending'}>
                  <div className="flex items-center justify-between gap-2">
                    <p className="flex items-center gap-2 font-bold">
                      <ToneIcon tone={view.tone} /> {view.title}
                    </p>
                    <button type="button" onClick={() => { setPollsLeft(STATUS_POLL_MAX); void fetchStatus() }} aria-label="تحديث الحالة" className="p-1 rounded-md hover:bg-black/5">
                      <RefreshCw size={14} />
                    </button>
                  </div>
                  {view.hint && <p className="text-xs mt-1 opacity-90">{view.hint}</p>}
                  {status && status.invoices.length > 0 && (status.state === 'paid' || status.state === 'partially_paid' || status.state === 'review') && (
                    <ul className="text-xs mt-2 space-y-0.5" data-testid="combined-payment-allocations">
                      {status.invoices.map((i) => (
                        <li key={i.invoice_id} className="flex justify-between gap-2">
                          <span className="font-inter">{i.invoice_number || `#${i.invoice_id}`}</span>
                          <span className="font-inter">
                            {sar(i.collected)} {i.payment_status === 2 ? '✓ مدفوعة' : `— متبقٍ ${sar(i.remaining)}`}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                  {!terminal && pollsLeft <= 0 && <p className="text-xs mt-1">توقّف التحديث التلقائي — اضغط زر التحديث للتحقق.</p>}
                </div>
              )}
            </div>
          )}

          {notice && <p className="text-xs font-bold text-sky-700 dark:text-sky-300" role="status">{notice}</p>}
          {error && (
            <p className="flex items-start gap-2 text-xs font-bold text-red-600 dark:text-red-400" role="alert" data-testid="combined-payment-error">
              <AlertTriangle size={14} className="mt-0.5 shrink-0" aria-hidden /> {error}
            </p>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 px-5 py-3 border-t border-slate-200 dark:border-slate-700">
          {!created ? (
            <>
              {isGroup && error && !previewing && (
                <button type="button" onClick={() => void loadPreview()} className="px-3 py-2 rounded-lg text-xs font-bold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800">
                  إعادة المعاينة
                </button>
              )}
              <button type="button" onClick={onClose} className="px-3 py-2 rounded-lg text-xs font-bold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800">
                إلغاء
              </button>
              <button
                type="button"
                onClick={create}
                disabled={!canCreate || creating}
                data-testid="combined-payment-create"
                className="flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-sm transition active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {creating ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <CreditCard size={14} aria-hidden />}
                {creating ? 'جاري إنشاء الرابط…' : isGroup ? 'إنشاء رابط موحّد' : 'إنشاء الرابط'}
              </button>
            </>
          ) : (
            <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold">
              تم
            </button>
          )}
        </div>
      </div>
    </Dialog>
  )
}
