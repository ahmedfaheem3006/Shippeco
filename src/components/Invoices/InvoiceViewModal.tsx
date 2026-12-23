import { useEffect, useMemo, useState, useCallback } from 'react'
import { formatDailyValue, formatDailyWeight } from '../../utils/dailyReport'
import type { Invoice, InvoiceItem, InvoiceReceipt } from '../../utils/models'
import { invoiceService } from '../../services/invoiceService'
import styles from './InvoiceViewModal.module.css'
import {
  X, CheckCircle2, Circle, AlertTriangle, RotateCcw,
  Phone, Package, Truck, DollarSign, FileText, Send,
  Edit3, Trash2, Plus, Calendar, Hash, CreditCard,
  ArrowUpRight, ArrowDownRight, User, MapPin, Box, Scale,
  Loader2, CreditCard as PaymobIcon, Copy, Check,
  ExternalLink, Link, ShieldAlert
} from 'lucide-react'
import { createPaymentLink } from '../../services/paymobService'
import { createPortal } from 'react-dom'
import { PAYMENT_EVENTS, batchTouchesInvoice, useRealtimeRefresh } from '../../hooks/useRealtimeRefresh'
import { api } from '../../utils/apiClient'
import { useAuthStore } from '../../hooks/useAuthStore'
import { InvoiceEmailStatus } from './InvoiceEmailStatus'
import { useSettingsStore } from '../../hooks/useSettingsStore'
import { shareInvoiceWhatsApp } from '../../utils/pdfGenerator'
import { Download, MessageCircle, ClipboardCopy } from 'lucide-react'
import { useInvoicePdfDownload } from '../../hooks/useInvoicePdfDownload'
import { copyInvoicePaymentMessage, copyShipmentTrackingMessage } from '../../utils/invoiceMessageActions'
import { NO_SHIPMENT_AWB_MESSAGE, invoiceShipmentAwb } from '../../utils/invoiceMessages'
import { CustomsPdfButton } from './CustomsPdfButton'
import { canDownloadCustomsPdf } from '../../services/customsDeclarationService'
import { can } from '../../utils/permissions'
import { toast } from 'react-hot-toast'
import { PROFIT_STATUS_CLASS, PROFIT_STATUS_LABEL, fmtSigned } from '../../utils/invoiceProfit'

type Props = {
  open: boolean
  invoice: Invoice | null
  onClose: () => void
  onEdit: () => void
  onAddItem: () => void
  onCollect: () => void
  onDelete: () => void
  onRefresh?: () => void
}

function getInvItems(inv: Invoice): InvoiceItem[] {
  let items: unknown = inv.items
  if (typeof items === 'string') {
    try { items = JSON.parse(items) } catch { items = [] }
  }
  const price = Number(inv.price || inv.total || 0)
  if (Array.isArray(items) && items.length) {
    const list = items.map((it: any) => {
      const desc = it.type || it.description || 'بند'
      let t = desc
      let d = it.details || ''
      if (!it.details && desc.includes(' - ')) {
        const parts = desc.split(' - ')
        t = parts[0]
        d = parts.slice(1).join(' - ')
      }
      return {
        type: t,
        details: d,
        price: Number(it.price || it.total || it.unit_price || 0),
      }
    })

    const sum = list.reduce((s, it) => s + it.price, 0)
    const diff = price - sum
    if (diff > 0.1) {
      list.unshift({
        type: inv.itemType || 'شحن دولي',
        details: '',
        price: diff,
      })
    }
    return list
  }
  return [{
    type: inv.itemType || 'شحن دولي',
    details: '',
    price,
  }]
}

function StatusBadge({ status }: { status: Invoice['status'] }) {
  if (status === 'paid')
    return <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-green-700 dark:text-green-400 bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800/30"><CheckCircle2 size={14} /> مدفوعة بالكامل</span>
  if (status === 'partial')
    return <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-yellow-700 dark:text-yellow-400 bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800/20"><AlertTriangle size={14} /> مدفوعة جزئياً</span>
  if (status === 'returned')
    return <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-purple-700 dark:text-purple-400 bg-purple-50 dark:bg-purple-900/20 border border-purple-200 dark:border-purple-800/30"><RotateCcw size={14} /> مرتجعة</span>
  return <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800/30"><Circle size={14} /> بانتظار الدفع</span>
}

export function InvoiceViewModal({ open, invoice, onClose, onEdit, onAddItem, onCollect, onDelete, onRefresh }: Props) {
  const [loadingFull, setLoadingFull] = useState(false)
  const [fullInvoice, setFullInvoice] = useState<Invoice | null>(null)
  const [receipts, setReceipts] = useState<InvoiceReceipt[]>([])
  const [receiptLightbox, setReceiptLightbox] = useState<string | null>(null)
  const [creatingLink, setCreatingLink] = useState(false)
  const [copied] = useState(false)
  const [localToast, setLocalToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null)
  const [reverseModalOpen, setReverseModalOpen] = useState(false)
  const [reverseReason, setReverseReason] = useState('')
  const [reversing, setReversing] = useState(false)

  const user = useAuthStore(s => s.user)
  const isAdmin = user?.role === 'admin'
  const canReversePayment = can(user, 'payments.reverse')
  const invoiceTemplate = useSettingsStore(s => s.invoiceTemplate)
  const pdf = useInvoicePdfDownload()
  const [copyingMessage, setCopyingMessage] = useState<'payment' | 'shipment' | null>(null)

  // الفاتورة النهائية المعروضة
  const displayInv = fullInvoice ?? invoice

  // عند فتح المودال → جلب البيانات الكاملة من DB
  const loadFull = useCallback(async (opts: { fresh?: boolean } = {}) => {
    if (!invoice?.id) return
    setLoadingFull(true)
    try {
      const data = await invoiceService.getInvoice(String(invoice.id), { fresh: opts.fresh })

      // Parse items
      let items: InvoiceItem[] = []
      try {
        items = typeof data.items === 'string' ? JSON.parse(data.items) : (data.items || [])
      } catch { items = [] }

      const fullData: Invoice = { ...invoice, ...data, items }
      setFullInvoice(fullData)

    } catch {
      setFullInvoice(null)
    } finally {
      setLoadingFull(false)
    }
  }, [invoice?.id, invoice?.daftra_id])

  useEffect(() => {
    if (!open || !invoice?.id) {
      setReceipts([])
      return
    }
    invoiceService.getTransferReceipts(invoice.id).then(setReceipts).catch((err) => {
      console.error('[InvoiceViewModal] Failed to load transfer receipts:', err)
    })
  }, [open, invoice?.id])

  useEffect(() => {
    if (open && invoice) {
      loadFull()
    } else {
      setFullInvoice(null)
    }
  }, [open, invoice?.id, loadFull])

  // ── Live payment status ──
  // The backend records Paymob payments itself (webhook + reconciliation)
  // and pushes an event; just reload this invoice when it is concerned.
  // (Replaces browser polling that also force-marked invoices paid.)
  useRealtimeRefresh(PAYMENT_EVENTS, (batch) => {
    if (open && batchTouchesInvoice(batch, invoice?.id)) void loadFull({ fresh: true })
  })

  const openPaymobForm = async (action: 'open' | 'copy') => {
    if (!displayInv) return
    if (displayInv.status === 'paid') {
      setLocalToast({ type: 'error', message: 'الفاتورة مدفوعة بالفعل!' })
      setTimeout(() => setLocalToast(null), 3000)
      return
    }
    if (displayInv.status === 'returned') {
      setLocalToast({ type: 'error', message: 'الفاتورة مرتجعة، لا يمكن الدفع.' })
      setTimeout(() => setLocalToast(null), 3000)
      return
    }

    setCreatingLink(true)
    let newWindow: Window | null = null;
    
    if (action === 'open' && window.innerWidth < 768) {
      newWindow = window.open('', '_blank');
    }

    try {
      const res = await createPaymentLink({
        invoice_id: String(displayInv.id),
        amount: remainingAmount,
        client_name: displayInv.client,
        client_phone: displayInv.phone || '0500000000',
        client_email: (displayInv as any).email || undefined,
        description: `دفع فاتورة #${displayInv.invoice_number || displayInv.id}`
      })

      if (res?.already_exists) {
        if (!window.confirm(action === 'open' ? 'رابط دفع معلق موجود بالفعل لهذه الفاتورة. هل تريد استخدامه؟' : 'رابط دفع معلق موجود بالفعل لهذه الفاتورة. هل تريد نسخ الرابط القديم؟')) {
          setCreatingLink(false);
          return;
        }
      }

      const url = (res as any).payment_url_full || (res as any).payment_url || (res as any).payment_link || (res as any).url
      if (url) {
        if (action === 'open') {
          if (newWindow) {
            newWindow.location.href = url!;
          } else {
            window.open(url!, '_blank')
          }
          setLocalToast({ type: 'success', message: res.already_exists ? 'تم فتح الرابط الموجود مسبقاً' : 'تم إنشاء رابط الدفع وفتحه بنجاح' })
        } else {
          // Copy action
          let success = false;
          if (window.innerWidth < 768) {
            try {
              const el = document.createElement('textarea');
              el.value = url; el.style.position = 'fixed'; el.style.left = '-9999px';
              document.body.appendChild(el); el.focus(); el.select(); 
              success = document.execCommand('copy');
              document.body.removeChild(el);
            } catch { success = false; }
          }
          if (!success) {
            try { 
              await navigator.clipboard.writeText(url); 
              success = true; 
            } catch {
              try {
                const el = document.createElement('textarea');
                el.value = url; el.style.position = 'fixed'; el.style.left = '-9999px';
                document.body.appendChild(el); el.select(); 
                success = document.execCommand('copy');
                document.body.removeChild(el);
              } catch { success = false; }
            }
          }
          if (success) {
            setLocalToast({ type: 'success', message: 'تم نسخ رابط الدفع بنجاح' })
          } else {
            setLocalToast({ type: 'error', message: 'فشل النسخ التلقائي. الرابط: ' + url })
          }
        }
        
        try {
          await api.post('/audit/write', {
            action: res.already_exists ? 'payment_link_existing' : 'payment_link',
            entityType: 'invoice',
            entityId: parseInt(String(displayInv.id), 10),
            newData: { amount: remainingAmount, url }
          })
        } catch { /* silent */ }
      }
    } catch (err: any) {
      console.error('[Paymob] Error:', err)
      setLocalToast({ type: 'error', message: err.message || 'فشل إنشاء رابط الدفع' })
      if (newWindow) newWindow.close();
    } finally {
      setCreatingLink(false)
      setTimeout(() => setLocalToast(null), 4000)
    }
  }

  // «نسخ رسالة مطالبة الواتس» / «نسخ رسالة البوليصة وتتبعها» — the same shared
  // builders as the invoices table; nothing is sent, opened or created.
  const copyMessage = async (kind: 'payment' | 'shipment') => {
    if (!displayInv || copyingMessage) return
    if (kind === 'shipment' && !invoiceShipmentAwb(displayInv)) {
      toast.error(NO_SHIPMENT_AWB_MESSAGE, { id: `copy-awb-${displayInv.id}` })
      return
    }
    setCopyingMessage(kind)
    try {
      await (kind === 'payment' ? copyInvoicePaymentMessage(displayInv.id) : copyShipmentTrackingMessage(displayInv.id))
    } finally {
      setCopyingMessage(null)
    }
  }

  // legacy empty functions to replace the old ones
  const handlePaymob = async () => openPaymobForm('open')
  const handleCopyLink = async () => openPaymobForm('copy')

  const activeReceipts = useMemo(() => receipts.filter((r) => r.status !== 'rejected'), [receipts])
  const rejectedReceipts = useMemo(() => receipts.filter((r) => r.status === 'rejected'), [receipts])

  const handleReverseToUnpaid = async () => {
    if (!displayInv || reversing || !canReversePayment) return
    setReversing(true)
    try {
      const res = await invoiceService.reversePayment(displayInv.id, {
        reason: reverseReason.trim() || 'إيصال سداد غير صحيح — إرجاع الفاتورة إلى غير مدفوعة',
        reject_receipts: true,
        confirm_reversal: true,
      })
      setFullInvoice(res.invoice)
      const freshReceipts = await invoiceService.getTransferReceipts(displayInv.id).catch(() => [])
      setReceipts(freshReceipts)
      setReverseModalOpen(false)
      setReverseReason('')
      onRefresh?.()
      setLocalToast({
        type: 'success',
        message: 'تم عكس السداد وإرجاع الفاتورة إلى غير مدفوعة بنجاح · Invoice reverted to unpaid',
      })
      setTimeout(() => setLocalToast(null), 5000)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : undefined
      setLocalToast({
        type: 'error',
        message: msg || 'فشل عكس السداد · Failed to reverse payment',
      })
      setTimeout(() => setLocalToast(null), 5000)
    } finally {
      setReversing(false)
    }
  }

  const items = useMemo(() => (displayInv ? getInvItems(displayInv) : []), [displayInv])
  const total = useMemo(() => {
    // Use invoice total first (from DB), fallback to items sum
    const invTotal = Number(displayInv?.price || displayInv?.total || 0)
    if (invTotal > 0) return invTotal
    return items.reduce((s, it) => s + (Number(it.price) || 0), 0)
  }, [displayInv, items])

  const paidAmount = useMemo(() => {
    if (!displayInv) return 0
    if (displayInv.status === 'paid') return total
    // Read from all possible field names
    const paid = Number(
      (displayInv as any).paid_amount ?? 
      displayInv.partialPaid ?? 
      displayInv.partial_paid ?? 
      0
    )
    return paid
  }, [displayInv, total])

  const remainingAmount = useMemo(() => {
    if (!displayInv) return 0
    if (displayInv.status === 'paid') return 0
    return Math.max(0, total - paidAmount)
  }, [displayInv, total, paidAmount])

  const dhlCost = Number(displayInv?.dhl_cost || displayInv?.dhlCost || (displayInv as any)?.dhl_cost || 0)
  // Profit / loss is per SHIPMENT (all invoices of the same AWB) — from the backend, never recomputed here.
  const shipment = displayInv?.shipment ?? null
  // Internal figures: only with the matching permission (the server strips them too).
  const showCosts = can(user, 'costs.view')
  const showShipmentProfit = showCosts && can(user, 'profit.view')

  if (!open || !displayInv) return null

  // Portaled to <body> like the shared Dialog: an animated page wrapper
  // cannot capture `position: fixed`, so the window always opens on screen
  // without moving the list behind it.
  return createPortal(
    <div className={`${styles.overlay} font-cairo`} role="dialog" aria-modal="true" dir="rtl" data-testid="invoice-view-modal">
      <div className={styles.modal}>

        {/* Local Toast */}
        {localToast && (
          <div className={`fixed top-6 left-1/2 -translate-x-1/2 z-[300] px-6 py-3 rounded-2xl shadow-2xl border flex items-center gap-3 animate-in fade-in slide-in-from-top-4 duration-300 ${
            localToast.type === 'success' 
              ? 'bg-green-600 text-white border-green-500' 
              : 'bg-red-600 text-white border-red-500'
          }`}>
            <div className="flex items-center gap-3">
              {localToast.type === 'success' ? <CheckCircle2 size={20} /> : <AlertTriangle size={20} />}
              <span className="font-bold text-sm whitespace-nowrap">{localToast.message}</span>
            </div>
            <button 
              onClick={() => setLocalToast(null)}
              className="p-1 hover:bg-white/20 rounded-full transition-colors ml-1"
              title="إغلاق"
            >
              <X size={16} />
            </button>
          </div>
        )}

        {/* ═══ Header ═══ */}
        <div className={styles.header}>
          <div className="flex items-center gap-3">
            <div className="p-2 bg-indigo-50 dark:bg-indigo-900/20 text-indigo-600 dark:text-indigo-400 rounded-xl border border-indigo-100 dark:border-indigo-800/20 hidden sm:flex">
              <FileText size={22} />
            </div>
            <div>
              <h2 className={styles.title}>
                <span className="flex items-center gap-2">
                  فاتورة #{displayInv.invoice_number || displayInv.daftra_id || displayInv.id}
                  {displayInv.isDraft && <span className="text-[9px] bg-gray-200 dark:bg-slate-700 text-gray-500 px-2 py-0.5 rounded uppercase font-inter">مسودة</span>}
                  {loadingFull && (
                    <span className="inline-flex items-center gap-1 text-[9px] bg-blue-50 dark:bg-blue-900/20 text-blue-500 px-2 py-0.5 rounded">
                      <Loader2 size={10} className="animate-spin" />
                      جاري التحميل...
                    </span>
                  )}
                </span>
              </h2>
              <div className="text-xs text-gray-500 dark:text-gray-400 font-semibold mt-0.5">
                <span className="text-gray-400">العميل:</span>{' '}
                <span className="text-gray-900 dark:text-white">{displayInv.client}</span>
                {displayInv.phone && <span className="text-green-500 mr-2">· {displayInv.phone}</span>}
                {displayInv.daftra_id && <span className="text-indigo-500 mr-2">· دفترة #{displayInv.daftra_id}</span>}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <button type="button" className={styles.close} onClick={onClose} aria-label="Close">
              <X size={18} />
            </button>
          </div>
        </div>

        {/* ═══ Body ═══ */}
        <div className={styles.body}>

          {/* ─── بيانات أساسية ─── */}
          <div className={styles.topGrid}>
            <div className={styles.card}>
              <div className={styles.k}><Calendar size={13} /> الحالة</div>
              <StatusBadge status={displayInv.status} />
            </div>
            <div className={styles.card}>
              <div className={styles.k}><Calendar size={13} /> التاريخ</div>
              <div className={styles.v}>{String(displayInv.date).slice(0, 10) || '—'}</div>
            </div>
            <div className={styles.card}>
              <div className={styles.k}><Phone size={13} /> جوال العميل</div>
              <div className={`${styles.v} ${styles.mono}`} dir="ltr">{displayInv.phone || '—'}</div>
            </div>
            <div className={styles.card}>
              <div className={styles.k}><Hash size={13} /> رقم دفترة</div>
              <div className={`${styles.v} ${styles.mono}`}>{displayInv.daftra_id ? `#${displayInv.daftra_id}` : '—'}</div>
            </div>
          </div>

          {/* ─── بيانات الشحن ─── */}
          <div className={styles.topGrid} style={{ marginTop: 12 }}>
            <div className={styles.card}>
              <div className={styles.k}><Package size={13} /> رقم البوليصة (AWB)</div>
              <div className={`${styles.v} ${styles.mono}`} dir="ltr">{displayInv.awb || '—'}</div>
            </div>
            <div className={styles.card}>
              <div className={styles.k}><Truck size={13} /> شركة الشحن</div>
              <div className={styles.v}>{displayInv.carrier || '—'}</div>
            </div>
          </div>

          {/* ─── المرسل والمستلم ─── */}
          {(displayInv.sender || displayInv.receiver || displayInv.sender_phone || displayInv.receiver_phone) && (
            <div style={{ marginTop: 12 }} className="bg-blue-50/50 dark:bg-blue-900/5 rounded-xl border border-blue-100 dark:border-blue-800/20 overflow-hidden">
              <div className="bg-blue-50 dark:bg-blue-900/10 px-4 py-2.5 border-b border-blue-100 dark:border-blue-800/20 text-xs font-bold text-blue-600 dark:text-blue-400 flex items-center gap-1.5">
                <Truck size={13} /> معلومات التوجيه اللوجستي
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4">
                {/* المرسل */}
                <div className="flex flex-col gap-2 p-3 bg-white dark:bg-slate-800 rounded-lg border border-gray-100 dark:border-slate-700">
                  <div className="text-[10px] font-bold text-blue-500 flex items-center gap-1 uppercase tracking-wider">
                    <Send size={10} /> المُرسل (Shipper)
                  </div>
                  <div className="text-sm font-bold text-gray-900 dark:text-white">
                    {displayInv.sender || displayInv.shipperName || '—'}
                  </div>
                  {(displayInv.sender_phone || displayInv.shipperPhone) && (
                    <div className="text-xs text-gray-500 font-inter" dir="ltr">
                      <Phone size={10} className="inline mr-1" />
                      {displayInv.sender_phone || displayInv.shipperPhone}
                    </div>
                  )}
                  {(displayInv.sender_address || displayInv.shipperAddress) && (
                    <div className="text-xs text-gray-500 flex items-start gap-1">
                      <MapPin size={10} className="mt-0.5 shrink-0" />
                      <span className="leading-relaxed">{displayInv.sender_address || displayInv.shipperAddress}</span>
                    </div>
                  )}
                </div>

                {/* المستلم */}
                <div className="flex flex-col gap-2 p-3 bg-white dark:bg-slate-800 rounded-lg border border-gray-100 dark:border-slate-700">
                  <div className="text-[10px] font-bold text-green-500 flex items-center gap-1 uppercase tracking-wider">
                    <User size={10} /> المُستلم (Receiver)
                  </div>
                  <div className="text-sm font-bold text-gray-900 dark:text-white">
                    {displayInv.receiver || displayInv.receiverName || '—'}
                  </div>
                  {(displayInv.receiver_phone || displayInv.receiverPhone) && (
                    <div className="text-xs text-gray-500 font-inter" dir="ltr">
                      <Phone size={10} className="inline mr-1" />
                      {displayInv.receiver_phone || displayInv.receiverPhone}
                    </div>
                  )}
                  {(displayInv.receiver_address || displayInv.receiverAddress) && (
                    <div className="text-xs text-gray-500 flex items-start gap-1">
                      <MapPin size={10} className="mt-0.5 shrink-0" />
                      <span className="leading-relaxed">{displayInv.receiver_address || displayInv.receiverAddress}</span>
                    </div>
                  )}
                  {(displayInv.receiver_country || displayInv.receiverCountry) && (
                    <div className="text-[10px] text-indigo-500 font-bold mt-1">
                      🌍 {displayInv.receiver_country || displayInv.receiverCountry}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ─── الوزن والأبعاد ─── */}
          {(displayInv.weight || displayInv.final_weight || displayInv.dimensions) && (
            <div className={styles.topGrid} style={{ marginTop: 12, gridTemplateColumns: '1fr 1fr 1fr' }}>
              <div className={styles.card}>
                <div className={styles.k}><Scale size={13} /> وزن المحاسبة</div>
                <div className={styles.v}>{displayInv.weight ? `${displayInv.weight} كجم` : '—'}</div>
              </div>
              <div className={styles.card} style={{ background: displayInv.final_weight ? 'rgba(245, 158, 11, 0.08)' : undefined, borderColor: displayInv.final_weight ? 'rgba(245, 158, 11, 0.2)' : undefined }}>
                <div className={styles.k} style={{ color: displayInv.final_weight ? '#d97706' : undefined }}>
                  <Scale size={13} /> الوزن الفعلي
                </div>
                <div className={styles.v} style={{ color: displayInv.final_weight ? '#b45309' : undefined, fontFamily: 'var(--mono)' }}>
                  {displayInv.final_weight ? `${displayInv.final_weight} كجم` : '—'}
                </div>
              </div>
              <div className={styles.card}>
                <div className={styles.k}><Box size={13} /> الأبعاد</div>
                <div className={styles.v}>{displayInv.dimensions || '—'}</div>
              </div>
            </div>
          )}

          {/* ─── بيانات التقرير اليومي (معلومات فقط — لا تدخل في الربح) ─── */}
          <div className={styles.topGrid} style={{ marginTop: 12, gridTemplateColumns: '1fr 1fr' }} data-testid="daily-report-view">
            <div className={styles.card}>
              <div className={styles.k}><CreditCard size={13} /> القيمة بالتقرير اليومي</div>
              <div className={styles.v} style={{ fontFamily: 'var(--mono)' }}>{formatDailyValue(displayInv.daily_report_value)}</div>
            </div>
            <div className={styles.card}>
              <div className={styles.k}><Scale size={13} /> الوزن بالتقرير اليومي</div>
              <div className={styles.v} style={{ fontFamily: 'var(--mono)' }}>{formatDailyWeight(displayInv.daily_report_weight)}</div>
            </div>
          </div>

          {/* ─── ملخص مالي ─── */}
          <div style={{ marginTop: 16 }} className="bg-white dark:bg-slate-800 rounded-xl border border-gray-200 dark:border-slate-700 overflow-hidden">
            <div className="grid grid-cols-3 divide-x divide-gray-100 dark:divide-slate-700 rtl:divide-x-reverse">
              <div className="p-3 text-center">
                <div className="text-[10px] font-bold text-gray-400 mb-1 flex items-center justify-center gap-1">
                  <DollarSign size={11} /> الإجمالي
                </div>
                <div className="font-inter font-black text-lg text-gray-900 dark:text-white">{total.toFixed(2)}</div>
                <div className="text-[9px] text-gray-400">ر.س</div>
              </div>
              <div className="p-3 text-center">
                <div className="text-[10px] font-bold text-green-600 dark:text-green-400 mb-1 flex items-center justify-center gap-1">
                  <ArrowUpRight size={11} /> المدفوع
                </div>
                <div className="font-inter font-black text-lg text-green-600 dark:text-green-400">{paidAmount.toFixed(2)}</div>
                <div className="text-[9px] text-green-500/70">ر.س</div>
              </div>
              <div className="p-3 text-center">
                <div className="text-[10px] font-bold text-red-500 dark:text-red-400 mb-1 flex items-center justify-center gap-1">
                  <ArrowDownRight size={11} /> المتبقي
                </div>
                <div className={`font-inter font-black text-lg ${remainingAmount > 0 ? 'text-red-500 dark:text-red-400' : 'text-green-600 dark:text-green-400'}`}>
                  {remainingAmount > 0 ? remainingAmount.toFixed(2) : '0.00'}
                </div>
                <div className="text-[9px] text-gray-400">ر.س</div>
              </div>
            </div>

            {/* Progress bar */}
            {total > 0 && (
              <div className="px-3 pb-3">
                <div className="w-full bg-gray-100 dark:bg-slate-700 h-2 rounded-full overflow-hidden">
                  <div className="h-full bg-green-500 rounded-full transition-all duration-700" style={{ width: `${Math.min(100, (paidAmount / total) * 100)}%` }} />
                </div>
                <div className="flex justify-between mt-1 text-[9px] font-bold">
                  <span className="text-green-600 dark:text-green-400">{total > 0 ? ((paidAmount / total) * 100).toFixed(0) : 0}% محصّل</span>
                  <span className="text-gray-400">{total.toFixed(2)} ر.س</span>
                </div>
              </div>
            )}
            {/* Payment Method */}
            {(displayInv as any).payment_method && (
              <div className="px-3 pb-3 pt-2 border-t border-gray-100 dark:border-slate-700 mt-2">
                <div className="flex items-center gap-2 text-xs font-bold text-gray-500 dark:text-gray-400">
                  <span>مسار إتمام الدفع:</span>
                  <span className="text-gray-900 dark:text-white px-2 py-0.5 bg-gray-50 dark:bg-slate-900 rounded-md border border-gray-200 dark:border-slate-600">
                    {(displayInv as any).payment_method}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* ─── تكلفة الناقل على هذه الفاتورة ─── */}
          {showCosts && dhlCost > 0 && (
            <div style={{ marginTop: 12 }} className="flex items-center gap-2 px-3 py-2.5 bg-orange-50 dark:bg-orange-900/10 border border-orange-100 dark:border-orange-800/20 rounded-lg">
              <Truck size={14} className="text-orange-500" />
              <span className="text-xs font-bold text-orange-700 dark:text-orange-400">تكلفة الناقل على هذه الفاتورة:</span>
              <span className="text-xs font-inter font-bold text-orange-600">{dhlCost.toFixed(2)} ر.س</span>
            </div>
          )}

          {/* ─── ربحية الشحنة (كل فواتير نفس AWB معًا) ─── */}
          {showShipmentProfit && shipment && (
            <div style={{ marginTop: 8 }} className="px-3 py-2.5 bg-gray-50 dark:bg-slate-900/40 border border-gray-200 dark:border-slate-700 rounded-lg space-y-2" data-testid="shipment-profit">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-gray-700 dark:text-gray-300">
                  ربحية الشحنة{shipment.awb ? <> <span dir="ltr" className="font-inter">{shipment.awb}</span></> : ''}
                </span>
                <span className={`px-2 py-0.5 rounded-md border text-[11px] font-bold ${PROFIT_STATUS_CLASS[shipment.status]}`}>
                  {PROFIT_STATUS_LABEL[shipment.status]}
                  {shipment.net !== null && <> <span dir="ltr" className="font-inter">{fmtSigned(shipment.net)}</span> ر.س</>}
                </span>
                {shipment.invoice_count > 1 && (
                  <span className="text-[10px] font-bold text-indigo-500 dark:text-indigo-400">مشترك — شحنة {shipment.invoice_count} فواتير</span>
                )}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                <div><div className="text-gray-400 font-bold">إيراد الشحنة</div><div className="font-inter font-bold text-gray-900 dark:text-white">{shipment.revenue.toFixed(2)}</div></div>
                <div><div className="text-gray-400 font-bold">تكلفة DHL للشحنة</div><div className="font-inter font-bold text-gray-900 dark:text-white">{shipment.cost > 0 ? shipment.cost.toFixed(2) : '—'}</div></div>
                <div><div className="text-gray-400 font-bold">هامش الربح (من الإيراد)</div><div className="font-inter font-bold text-gray-900 dark:text-white">{shipment.margin_pct !== null ? `${shipment.margin_pct}%` : '—'}</div></div>
                <div><div className="text-gray-400 font-bold">الزيادة على التكلفة</div><div className="font-inter font-bold text-gray-900 dark:text-white">{shipment.markup_pct !== null ? `${shipment.markup_pct}%` : '—'}</div></div>
              </div>
              {shipment.invoices && shipment.invoices.length > 1 && (
                <table className="w-full text-[11px]">
                  <thead>
                    <tr className="text-gray-400 font-bold text-start">
                      <th className="text-start py-1">فاتورة</th><th className="text-start">التاريخ</th><th className="text-start">المبلغ</th><th className="text-start">تكلفة DHL</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shipment.invoices.map((m) => (
                      <tr key={m.id} className={String(m.id) === String(displayInv.id) ? 'font-bold text-indigo-600 dark:text-indigo-400' : 'text-gray-700 dark:text-gray-300'}>
                        <td className="py-0.5 font-inter">{m.invoice_number}{m.payment_status === 3 ? ' (مرتجعة)' : ''}</td>
                        <td className="font-inter">{m.invoice_date ?? '—'}</td>
                        <td className="font-inter">{m.total.toFixed(2)}</td>
                        <td className="font-inter">{m.dhl_cost > 0 ? m.dhl_cost.toFixed(2) : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              {shipment.repeated_cost && (
                <div className="text-[10px] font-bold text-amber-600">⚠ نفس مبلغ التكلفة مسجل على أكثر من فاتورة في هذه الشحنة — يحتاج مراجعة</div>
              )}
              <div className="text-[10px] text-gray-400">النتيجة للشحنة كاملة (كل فواتيرها معًا)، وليست لهذه الفاتورة منفردة.</div>
            </div>
          )}

          {/* ─── طريقة الدفع ─── */}
          {displayInv.payment && (
            <div style={{ marginTop: 8 }} className="flex items-center gap-2 px-3 py-2 bg-indigo-50 dark:bg-indigo-900/10 border border-indigo-100 dark:border-indigo-800/20 rounded-lg">
              <CreditCard size={14} className="text-indigo-500" />
              <span className="text-xs font-bold text-indigo-700 dark:text-indigo-400">طريقة الدفع:</span>
              <span className="text-xs font-semibold text-indigo-600">{displayInv.payment}</span>
            </div>
          )}

          {/* ─── بريد تأكيد الدفع للعميل (admin/accountant) ─── */}
          <InvoiceEmailStatus invoiceId={displayInv.id} />

          {/* ─── سند التحويل البنكي (المعتمدة / قيد المراجعة فقط) ─── */}
          {activeReceipts.length > 0 && (
            <div style={{ marginTop: 8 }} className="bg-emerald-50 dark:bg-emerald-900/10 border border-emerald-200 dark:border-emerald-800/20 rounded-xl overflow-hidden">
              <div className="px-4 py-2.5 border-b border-emerald-100 dark:border-emerald-800/20 flex items-center gap-2">
                <CreditCard size={14} className="text-emerald-500" />
                <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
                  سند التحويل البنكي {activeReceipts.length > 1 ? `(${activeReceipts.length} صور)` : ''}
                </span>
              </div>
              <div className="p-3 grid grid-cols-2 sm:grid-cols-3 gap-2">
                {activeReceipts.map((r) => {
                  const isImage = r.data_url.startsWith('data:image') || /\.(png|jpe?g|gif|webp)$/i.test(r.data_url)
                  return isImage ? (
                    <img
                      key={r.id}
                      src={r.data_url}
                      alt="سند التحويل"
                      onClick={() => setReceiptLightbox(r.data_url)}
                      className="w-full h-28 object-cover rounded-lg border border-emerald-200 dark:border-emerald-800/30 bg-white dark:bg-slate-900 cursor-zoom-in"
                    />
                  ) : (
                    <a
                      key={r.id}
                      href={r.data_url}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center justify-center w-full h-28 rounded-lg border border-emerald-200 dark:border-emerald-800/30 bg-white dark:bg-slate-900 text-xs font-bold text-emerald-700 dark:text-emerald-400"
                    >
                      ملف PDF
                    </a>
                  )
                })}
              </div>
            </div>
          )}

          {rejectedReceipts.length > 0 && (
            <div style={{ marginTop: 8 }} className="bg-red-50/70 dark:bg-red-900/10 border border-red-200 dark:border-red-800/30 rounded-xl p-3 space-y-1.5" data-testid="view-rejected-receipts">
              <div className="flex items-center gap-1.5 text-xs font-bold text-red-700 dark:text-red-400">
                <ShieldAlert size={14} />
                <span>إيصالات مرفوضة / غير صالحة ({rejectedReceipts.length}) · Rejected / Invalid Receipts</span>
              </div>
              {rejectedReceipts.map((r) => (
                <div key={r.id} className="text-[11px] text-red-700 dark:text-red-300 bg-white/80 dark:bg-slate-900/60 rounded-lg px-2.5 py-1.5 border border-red-100 dark:border-red-900/30 flex justify-between gap-2">
                  <span className="font-bold">#{r.id} — مرفوض</span>
                  <span className="truncate text-gray-600 dark:text-gray-300">{r.rejection_reason || 'لا يُعتد به كإثبات سداد'}</span>
                </div>
              ))}
            </div>
          )}

          {Array.isArray(displayInv.payments) && displayInv.payments.length > 0 && (
            <div style={{ marginTop: 8 }} className="bg-gray-50 dark:bg-slate-800/60 border border-gray-200 dark:border-slate-700 rounded-xl p-3 space-y-1.5" data-testid="view-payment-history">
              <div className="text-xs font-bold text-gray-700 dark:text-gray-300">سجل حركات الدفع · Payment Transactions</div>
              <div className="space-y-1">
                {displayInv.payments.map((p) => (
                  <div key={p.id} className="flex items-center justify-between gap-2 text-[11px] bg-white dark:bg-slate-900 px-2.5 py-1.5 rounded-lg border border-gray-100 dark:border-slate-700">
                    <span className={`font-mono font-bold ${Number(p.amount) < 0 ? 'text-red-600 dark:text-red-400' : 'text-gray-900 dark:text-white'}`}>
                      {Number(p.amount).toFixed(2)} SAR
                    </span>
                    <span className="text-gray-500 truncate flex-1">{p.reversal_reason || p.notes || p.payment_method || '—'}</span>
                    <span className={`px-1.5 py-0.5 rounded font-bold text-[10px] ${
                      p.status === 'reversed'
                        ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300'
                        : p.status === 'reversal'
                          ? 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300'
                          : 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300'
                    }`}>
                      {p.status === 'reversed' ? 'معكوس · Reversed' : p.status === 'reversal' ? 'قيد عكسي · Reversal' : 'مسجّل · Posted'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {receiptLightbox && (
            <div
              className="fixed inset-0 z-[90] bg-black/80 flex items-center justify-center p-6"
              onClick={() => setReceiptLightbox(null)}
            >
              <img src={receiptLightbox} alt="سند التحويل" className="max-w-full max-h-full rounded-xl object-contain" />
            </div>
          )}

          {/* ─── بنود الفاتورة ─── */}
          <div className={styles.items}>
            <div className="bg-white dark:bg-slate-800 rounded-xl border border-gray-200 dark:border-slate-700 overflow-hidden">
              <div className="bg-gray-50 dark:bg-slate-700/50 px-4 py-2.5 border-b border-gray-200 dark:border-slate-700 flex items-center justify-between">
                <span className="text-xs font-bold text-gray-700 dark:text-gray-300">بنود الفاتورة</span>
                <span className="text-[10px] font-bold text-gray-500 bg-white dark:bg-slate-800 px-2 py-0.5 rounded-md border border-gray-200 dark:border-slate-700">
                  {items.length} عنصر
                </span>
              </div>
              <div className="divide-y divide-gray-100 dark:divide-slate-700/50">
                {items.map((it, idx) => (
                  <div key={`${it.type}-${idx}`} className={styles.itemRow}>
                    <div className="flex flex-col gap-1 min-w-0 flex-1" style={{ padding: '12px 16px' }}>
                      <span className={styles.badge}>{it.type}</span>
                      {it.details && (
                        <span className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed whitespace-pre-wrap" style={{ display: '-webkit-box', WebkitLineClamp: 4, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                          {it.details}
                        </span>
                      )}
                    </div>
                    <div className="font-inter font-bold text-sm text-yellow-600 dark:text-yellow-500 shrink-0 whitespace-nowrap" style={{ padding: '12px 16px' }}>
                      {Number(it.price || 0).toFixed(2)} <span className="text-[10px]">ر.س</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {displayInv.details && (
            <div style={{ marginTop: 12 }} className="bg-gray-50 dark:bg-slate-800/50 rounded-xl border border-gray-200 dark:border-slate-700 p-3">
              <div className="text-[10px] font-bold text-gray-400 mb-1 flex items-center gap-1"><FileText size={10} /> تفاصيل إضافية</div>
              <div className="text-xs text-gray-600 dark:text-gray-300 leading-relaxed whitespace-pre-wrap">{displayInv.details}</div>
            </div>
          )}

          {/* ─── ملاحظات الإدارة (Admins Only) ─── */}
          {isAdmin && displayInv.notes && (
            <div style={{ marginTop: 12 }} className="bg-amber-50 dark:bg-amber-900/10 border border-amber-200 dark:border-amber-800/30 rounded-xl p-3">
              <div className="text-[10px] font-bold text-amber-600 mb-1 flex items-center gap-1">🔒 ملاحظات الإدارة (خاصة)</div>
              <div className="text-xs text-amber-700 dark:text-amber-400 font-mono leading-relaxed whitespace-pre-wrap">
                {displayInv.notes}
              </div>
            </div>
          )}

          <div className="flex flex-wrap gap-2 mt-2">
            <button
              onClick={handlePaymob}
              disabled={creatingLink || displayInv.status === 'paid' || displayInv.status === 'returned'}
              className="flex-1 min-w-[120px] justify-center items-center gap-1.5 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-bold transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-sm shadow-blue-500/20"
            >
              {creatingLink ? <Loader2 size={16} className="animate-spin" /> : <ExternalLink size={16} />}
              رابط دفع
            </button>
            <button
              onClick={handleCopyLink}
              disabled={creatingLink || displayInv.status === 'paid' || displayInv.status === 'returned'}
              className="flex-1 min-w-[120px] justify-center items-center gap-1.5 px-4 py-2.5 bg-gray-50 dark:bg-slate-700 text-gray-700 dark:text-gray-200 rounded-xl text-sm font-bold hover:bg-gray-100 dark:hover:bg-slate-600 transition-all border border-gray-200 dark:border-slate-600 disabled:opacity-50"
            >
              {creatingLink ? <Loader2 size={16} className="animate-spin" /> : <Link size={16} />}
              نسخ الرابط
            </button>
          </div>

          <div className="flex flex-wrap gap-2 mt-2" data-testid="invoice-view-copy-messages">
            {displayInv.status !== 'returned' && (
              <button
                type="button"
                onClick={() => void copyMessage('payment')}
                disabled={copyingMessage !== null}
                data-testid="invoice-view-copy-payment-message"
                className="flex-1 min-w-[150px] inline-flex justify-center items-center gap-1.5 px-3 py-2.5 rounded-xl text-sm font-bold transition-all border border-[#25d366]/40 text-[#128c4a] dark:text-[#25d366] bg-[#25d366]/5 hover:bg-[#25d366]/10 disabled:opacity-50"
              >
                {copyingMessage === 'payment' ? <Loader2 size={16} className="animate-spin" /> : <ClipboardCopy size={16} />}
                نسخ رسالة مطالبة الواتس
              </button>
            )}
            <button
              type="button"
              onClick={() => void copyMessage('shipment')}
              disabled={copyingMessage !== null}
              aria-disabled={!invoiceShipmentAwb(displayInv) || undefined}
              title={invoiceShipmentAwb(displayInv) ? 'نسخ رسالة البوليصة وتتبعها' : NO_SHIPMENT_AWB_MESSAGE}
              data-testid="invoice-view-copy-shipment-message"
              className={`flex-1 min-w-[150px] inline-flex justify-center items-center gap-1.5 px-3 py-2.5 rounded-xl text-sm font-bold transition-all border border-blue-200 dark:border-blue-800/50 text-blue-700 dark:text-blue-300 bg-blue-50/60 dark:bg-blue-900/10 hover:bg-blue-50 disabled:opacity-50 ${invoiceShipmentAwb(displayInv) ? '' : 'opacity-50 cursor-not-allowed'}`}
            >
              {copyingMessage === 'shipment' ? <Loader2 size={16} className="animate-spin" /> : <Truck size={16} />}
              نسخ رسالة البوليصة وتتبعها
            </button>
          </div>

          {/* «تنزيل PDF الجمارك» — directly below «نسخ رسالة البوليصة وتتبعها» */}
          {!displayInv.isDraft && canDownloadCustomsPdf(user) && (
            <CustomsPdfButton
              invoiceId={displayInv.id}
              revision={`${displayInv.awb ?? ''}|${displayInv.sender ?? ''}|${displayInv.sender_phone ?? ''}|${displayInv.sender_address ?? ''}|${displayInv.date ?? ''}|${displayInv.details ?? ''}|${displayInv.notes ?? ''}`}
            />
          )}
          

        </div>

        {/* ═══ Footer ═══ */}
        <div className={styles.footer}>
          {(can(user, 'payment_links.create') && !displayInv.isDraft && displayInv.status !== 'paid' && displayInv.status !== 'returned' && displayInv.phone) && (
            <button type="button" className={styles.btnGhost} onClick={onCollect} style={{ color: '#25d366', borderColor: 'rgba(37,211,102,0.3)' }}>
              <Send size={14} style={{ display: 'inline', marginLeft: 4 }} /> مطالبة واتساب
            </button>
          )}
          {can(user, 'invoices.create') && (
            <button type="button" className={styles.btnGhost} onClick={onAddItem}>
              <Plus size={14} style={{ display: 'inline', marginLeft: 4 }} /> إضافة بند
            </button>
          )}
          {can(user, 'invoices.update') && (
            <button type="button" className={styles.btnPrimary} onClick={onEdit}>
              <Edit3 size={14} style={{ display: 'inline', marginLeft: 4 }} /> {displayInv.isDraft ? 'إكمال' : 'تعديل'}
            </button>
          )}
          {canReversePayment && (displayInv.status === 'paid' || displayInv.status === 'partial') && (
            <button
              type="button"
              data-testid="view-reverse-payment-btn"
              onClick={() => setReverseModalOpen(true)}
              disabled={reversing}
              className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 dark:bg-amber-900/20 dark:hover:bg-amber-900/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/40 font-bold text-xs transition-all disabled:opacity-50"
            >
              <RotateCcw size={14} /> إرجاع لغير مدفوعة
            </button>
          )}
          
          <button 
            type="button" 
            onClick={handlePaymob}
            disabled={creatingLink}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-white font-bold transition-all shadow-lg active:scale-95 disabled:opacity-50 disabled:grayscale"
            style={{ 
              background: 'linear-gradient(135deg, #6366f1 0%, #a855f7 100%)',
              boxShadow: '0 4px 12px rgba(168, 85, 247, 0.3)'
            }}
          >
            {creatingLink ? (
              <Loader2 size={16} className="animate-spin" />
            ) : (
              <PaymobIcon size={16} />
            )}
            Paymob
          </button>

          {/* Manual check button removed as polling is now automatic */}

          <button 
            type="button" 
            onClick={handleCopyLink}
            disabled={creatingLink}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl transition-all border shadow-sm active:scale-95 disabled:opacity-50"
            style={{ 
              backgroundColor: copied ? '#f0fdf4' : '#fff',
              borderColor: copied ? '#22c55e' : '#e2e8f0',
              color: copied ? '#16a34a' : '#64748b'
            }}
            title="نسخ رابط الدفع"
          >
            {copied ? <Check size={16} /> : <Copy size={16} />}
          </button>
          <div style={{ flex: 1 }} />

          {displayInv && invoiceTemplate && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void pdf.download(displayInv, invoiceTemplate)}
                disabled={pdf.isBusy(displayInv.id)}
                aria-busy={pdf.isBusy(displayInv.id) || undefined}
                data-testid="invoice-view-pdf"
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 font-bold text-xs transition-all active:scale-95 disabled:opacity-60"
                title="تحميل PDF"
              >
                {pdf.isBusy(displayInv.id) ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
                <span className="hidden sm:inline">PDF</span>
              </button>
              
              <button
                type="button"
                onClick={() => shareInvoiceWhatsApp(displayInv, invoiceTemplate)}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-green-50 hover:bg-green-100 text-green-600 border border-green-200 font-bold text-xs transition-all active:scale-95"
                title="مشاركة عبر واتساب"
              >
                <MessageCircle size={16} />
                <span className="hidden sm:inline">واتساب</span>
              </button>
            </div>
          )}

          <div style={{ width: 12 }} />

          {can(user, 'invoices.delete') && (
            <button type="button" className={styles.btnDanger} onClick={onDelete}>
              <Trash2 size={14} style={{ display: 'inline', marginLeft: 4 }} /> حذف
            </button>
          )}
        </div>
      </div>

      {reverseModalOpen && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" role="alertdialog" aria-modal="true" data-testid="view-reverse-confirm-dialog">
          <div className="bg-white dark:bg-slate-800 w-full max-w-md rounded-2xl shadow-2xl border border-amber-200 dark:border-amber-800/40 p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 shrink-0">
                <RotateCcw size={20} />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-black text-gray-900 dark:text-white">
                  تأكيد إرجاع الفاتورة إلى غير مدفوعة · Revert to Unpaid
                </h3>
                <p className="text-xs text-gray-600 dark:text-gray-300 leading-relaxed">
                  سيصبح المدفوع 0.00 ر.س والمتبقي {total.toFixed(2)} ر.س، مع رفض الإيصالات النشطة ({activeReceipts.length}) وعكس حركات الدفع المسجلة وتحديث التقارير ورصيد العميل.
                </p>
              </div>
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="view-reverse-reason" className="text-xs font-bold text-gray-600 dark:text-gray-300">
                السبب · Reason
              </label>
              <input
                id="view-reverse-reason"
                type="text"
                value={reverseReason}
                onChange={(e) => setReverseReason(e.target.value)}
                placeholder="إيصال سداد غير صحيح / Incorrect payment receipt"
                className="w-full bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-gray-900 dark:text-white outline-none focus:ring-2 focus:ring-amber-500/40"
              />
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={reversing}
                onClick={() => setReverseModalOpen(false)}
                className="px-4 py-2 text-xs font-bold rounded-xl border border-gray-200 dark:border-slate-700 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-slate-700 disabled:opacity-50"
              >
                إلغاء · Cancel
              </button>
              <button
                type="button"
                disabled={reversing}
                data-testid="view-confirm-reverse-btn"
                onClick={() => void handleReverseToUnpaid()}
                className="px-4 py-2 text-xs font-bold rounded-xl bg-amber-600 hover:bg-amber-700 text-white flex items-center gap-1.5 shadow-md disabled:opacity-50"
              >
                {reversing && <Loader2 size={14} className="animate-spin" />}
                تأكيد الإرجاع · Confirm Revert
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  , document.body)
}
