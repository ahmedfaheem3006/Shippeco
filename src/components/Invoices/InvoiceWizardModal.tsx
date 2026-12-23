import { useEffect, useMemo, useRef, useState } from 'react'
import { DAILY_VALUE_LABEL, DAILY_VALUE_MAX, DAILY_WEIGHT_LABEL, DAILY_WEIGHT_MAX, dailyDecimalError } from '../../utils/dailyReport'
import type { InvoiceStatus, InvoiceReceipt } from '../../utils/models'
import type { InvoiceDraftInput, WizardMode, WizardStep } from '../../utils/invoiceWizard'
import { DEFAULT_INVOICE_NOTES, computeBackStep, createNewInvoiceDraftInput } from '../../utils/invoiceWizard'
import { COUNTRIES } from '../../legacy/dhlData'
import { computeLegacyPrice, getZoneInfoLegacy, type LegacyService } from '../../utils/dhlLegacyPricing'
import {
  X, Calculator, Edit3, Save, Zap, Home,
  DownloadCloud, UploadCloud, MapPin,
  Box, Truck, AlertCircle, Trash2, ShieldAlert, RotateCcw
} from 'lucide-react'
import { SearchableClientInput } from '../shared/SearchableClientInput'
import { ReceiptAttachmentsField } from './ReceiptAttachmentsField'
import { invoiceService } from '../../services/invoiceService'
import { useAuthStore } from '../../hooks/useAuthStore'
import { can } from '../../utils/permissions'

type Prefill = {
  price?: string
  details?: string
  dhlCost?: string
  weight?: string
}

type Props = {
  open: boolean
  onClose: () => void
  onSave: (draft: InvoiceDraftInput, options: { asDraft: boolean }, pendingReceiptFiles?: File[]) => void
  prefill?: Prefill
  title?: string
  initialDraft?: InvoiceDraftInput
  initialStep?: WizardStep
  saving?: boolean
  /** Real invoice id, only set when editing an existing invoice — used to
   *  fetch/delete its already-saved receipt images. */
  editingInvoiceId?: string | number
}

function todayIso() {
  return new Date().toISOString().slice(0, 10)
}

type CalcKind = 'economy' | 'local' | 'import' | 'export'

type CalcResult = {
  baseRate: number
  fuelAmt: number
  goGreen: number
  markup: number
  total: number
  chargeableWeight: number
  zoneLabel: string
  zoneName: string
  fuelPct: number
  profitPct: number
}
type CountryOption = { value: string; label: string }

const SA = 'SA'
const DEFAULT_FOREIGN = 'United Arab Emirates'

function getCountryLabel(value: string) {
  if (value === SA) return 'المملكة العربية السعودية'
  return COUNTRIES.find((c) => c.en === value)?.ar ?? value
}

function round2(n: number) {
  return Math.round(n * 100) / 100
}

function computeVolumetricWeight(lengthCm: number, widthCm: number, heightCm: number) {
  const v = (lengthCm * widthCm * heightCm) / 5000
  return Number.isFinite(v) ? v : 0
}

function calcKindToLegacyService(kind: CalcKind): LegacyService {
  if (kind === 'local') return 'domestic'
  if (kind === 'export') return 'export'
  return 'import'
}

export function InvoiceWizardModal({ open, onClose, onSave, prefill, title, initialDraft, initialStep, saving, editingInvoiceId }: Props) {
  const [mode, setMode] = useState<WizardMode>(() =>
    initialDraft ? 'direct' : prefill?.price || prefill?.details ? 'direct' : 'calc',
  )
  const [step, setStep] = useState<WizardStep>(() =>
    initialStep ?? (initialDraft ? 2 : prefill?.price || prefill?.details ? 2 : 0),
  )
  const [draft, setDraft] = useState<InvoiceDraftInput>(() => {
    if (initialDraft) return initialDraft
    const next = createNewInvoiceDraftInput(todayIso())
    if (prefill?.price) next.price = prefill.price
    if (prefill?.details) next.details = prefill.details
    if (prefill?.dhlCost) next.dhlCost = prefill.dhlCost
    if (prefill?.weight) next.weight = prefill.weight
    if (prefill?.price || prefill?.details) next.details = next.details || DEFAULT_INVOICE_NOTES
    return next
  })
  const [calcKind, setCalcKind] = useState<CalcKind>('import')
  const [routeFromUser, setRouteFromUser] = useState(DEFAULT_FOREIGN)
  const [routeToUser, setRouteToUser] = useState(DEFAULT_FOREIGN)
  const [calcWeight, setCalcWeight] = useState('0')
  const [calcLength, setCalcLength] = useState('')
  const [calcWidth, setCalcWidth] = useState('')
  const [calcHeight, setCalcHeight] = useState('')
  const [calcQty, setCalcQty] = useState('1')
  const [calcFuelPct, setCalcFuelPct] = useState(30)
  const [calcMarginPct, setCalcMarginPct] = useState(50)
  const [calcResult, setCalcResult] = useState<CalcResult | null>(null)
  const [calcError, setCalcError] = useState<string | null>(null)
  const priceRef = useRef<HTMLInputElement | null>(null)
  const [existingReceipts, setExistingReceipts] = useState<InvoiceReceipt[]>([])
  const [pendingReceiptFiles, setPendingReceiptFiles] = useState<File[]>([])
  const user = useAuthStore((s) => s.user)
  // Carrier cost / margin: shown and typed only with costs.view (a new invoice still stores the calculator's cost, write-only).
  const showCosts = can(user, 'costs.view')
  const canReversePayment = can(user, 'payments.reverse')
  const [reversalReason, setReversalReason] = useState('')
  const [reversalConfirmOpen, setReversalConfirmOpen] = useState(false)
  const [pendingSaveOptions, setPendingSaveOptions] = useState<{ asDraft: boolean } | null>(null)

  const initialStatus = initialDraft?.status
  const initialPaid = Number(initialDraft?.partialPaid || 0)
  const isPaymentReversal =
    Boolean(editingInvoiceId) &&
    (initialStatus === 'paid' || initialStatus === 'partial' || initialPaid > 0) &&
    (draft.status === 'unpaid' || (draft.status === 'partial' && Number(draft.partialPaid || 0) < initialPaid))
  const activeReceiptsCount = existingReceipts.filter((r) => r.status !== 'rejected').length

  useEffect(() => {
    if (!open) return
    if (step === 2 && mode === 'direct') {
      priceRef.current?.focus()
    }
  }, [mode, open, step])

  // Load already-saved receipt images when editing an existing invoice.
  // New invoices (no id yet) start with none — their images are only
  // uploaded once the invoice itself has been saved (see onSave callers).
  useEffect(() => {
    if (!open || !editingInvoiceId) {
      setExistingReceipts([])
      return
    }
    let cancelled = false
    invoiceService.getTransferReceipts(editingInvoiceId).then((list) => {
      if (!cancelled) setExistingReceipts(list)
    }).catch((err) => {
      console.error('[InvoiceWizardModal] Failed to load existing receipts:', err)
    })
    return () => { cancelled = true }
  }, [open, editingInvoiceId])

  useEffect(() => {
    if (open && step === 2) {
      if (!draft.items || draft.items.length === 0) {
        const itemPrice = Number(draft.price) || 0
        setDraft(p => ({
          ...p,
          items: [{
            type: p.itemType || 'شحن دولي',
            details: p.details || '',
            price: itemPrice
          }]
        }))
      }
    }
  }, [open, step])

  // Daily-report figures: optional, but never sent while invalid (server re-checks).
  const dailyValueError = dailyDecimalError(draft.dailyReportValue ?? '', DAILY_VALUE_LABEL, DAILY_VALUE_MAX)
  const dailyWeightError = dailyDecimalError(draft.dailyReportWeight ?? '', DAILY_WEIGHT_LABEL, DAILY_WEIGHT_MAX)

  const canSubmit = useMemo(() => {
    const hasBase = Boolean(draft.client.trim() && draft.phone.trim());
    if (!hasBase) return false;
    if (dailyValueError || dailyWeightError) return false;
    if (isPaymentReversal && !canReversePayment) return false;

    // Stricter validations if Paymob is chosen
    if (draft.payment === 'سداد إلكتروني') {
      const phone = (draft.phone || '').trim();
      const isInvalidPhone = phone === '0500000000' || phone === '500000000' || phone.includes('00000000');

      return !isInvalidPhone;
    }
    return true;
  }, [draft.client, draft.phone, draft.payment, draft.clientEmail, dailyValueError, dailyWeightError, isPaymentReversal, canReversePayment])

  const handleAttemptSave = (asDraft: boolean) => {
    if (saving || !canSubmit) return
    if (isPaymentReversal) {
      if (!canReversePayment) return
      setPendingSaveOptions({ asDraft })
      setReversalConfirmOpen(true)
      return
    }
    onSave(draft, { asDraft }, pendingReceiptFiles)
  }

  const handleConfirmReversalSave = () => {
    if (saving || !canReversePayment) return
    const opts = pendingSaveOptions ?? { asDraft: false }
    setReversalConfirmOpen(false)
    onSave(
      {
        ...draft,
        confirmReversal: true,
        reversalReason: reversalReason.trim() || 'إيصال سداد غير صحيح — إرجاع الفاتورة إلى غير مدفوعة',
      },
      opts,
      pendingReceiptFiles
    )
  }

  const backStep = useMemo(() => computeBackStep(mode, step), [mode, step])

  const countryOptions = useMemo<CountryOption[]>(
    () => [{ value: SA, label: 'المملكة العربية السعودية' }, ...COUNTRIES.map((c) => ({ value: c.en, label: c.ar }))],
    [],
  )

  const addressCountryOptions = useMemo<CountryOption[]>(
    () => [
      { value: 'Saudi Arabia', label: 'المملكة العربية السعودية' },
      ...COUNTRIES.map((c) => ({ value: c.en, label: c.ar })),
    ],
    [],
  )

  const legacyService = useMemo(() => calcKindToLegacyService(calcKind), [calcKind])
  const routeFromValue = routeFromUser
  const routeToValue = routeToUser
  const zoneInfo = useMemo(
    () => getZoneInfoLegacy(legacyService, routeFromValue, routeToValue),
    [legacyService, routeFromValue, routeToValue],
  )

  if (!open) return null

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 animate-in fade-in duration-200" role="dialog" aria-modal="true" data-testid="invoice-wizard-modal">
      <div className="bg-gray-50 dark:bg-slate-900 w-full max-w-[640px] max-h-[90vh] rounded-2xl shadow-xl flex flex-col overflow-hidden border border-gray-200 dark:border-slate-700">
        
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800">
          <div className="font-bold text-gray-900 dark:text-white text-base">{title || 'إنشاء فاتورة جديدة'}</div>
          <button type="button" className="text-gray-500 dark:text-gray-400 hover:text-red-600 dark:text-red-400 transition-colors p-1" onClick={onClose} aria-label="Close" disabled={Boolean(saving)}>
            <X size={20} />
          </button>
        </div>

        {/* Steps Tracker */}
        {step !== 0 && (
          <div className="flex items-center bg-white dark:bg-slate-800 p-3 border-b border-gray-200 dark:border-slate-700 text-sm font-bold">
            <div className={`flex items-center gap-2 flex-1 justify-center ${step === 1 ? 'text-indigo-600 dark:text-indigo-400' : 'text-gray-500 dark:text-gray-400'}`}>
              <div className={`w-6 h-6 flex items-center justify-center rounded-full text-xs ${step === 1 ? 'bg-indigo-600 hover:bg-indigo-700 text-white/20 text-indigo-600 dark:text-indigo-400 ring-2 ring-accent' : 'bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-700'}`}>1</div>
              <span>احسب السعر</span>
            </div>
            <div className="w-12 h-px bg-border"></div>
            <div className={`flex items-center gap-2 flex-1 justify-center ${step === 2 ? 'text-indigo-600 dark:text-indigo-400' : 'text-gray-500 dark:text-gray-400 opacity-50'}`}>
              <div className={`w-6 h-6 flex items-center justify-center rounded-full text-xs ${step === 2 ? 'bg-indigo-600 hover:bg-indigo-700 text-white/20 text-indigo-600 dark:text-indigo-400 ring-2 ring-accent' : 'bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-700'}`}>2</div>
              <span>بيانات العميل</span>
            </div>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          {step === 0 && (
            <div className="animate-in slide-in-from-bottom-2">
              <div className="text-center mb-6">
                <div className="text-base font-black text-gray-900 dark:text-white mb-1">كيف تريد إدخال السعر؟</div>
                <div className="text-xs text-gray-500 dark:text-gray-400 font-bold">اختر الطريقة المناسبة لإنشاء الفاتورة</div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <button
                  type="button"
                  className="flex flex-col items-center justify-center gap-3 p-6 rounded-2xl border-2 border-gray-200 dark:border-slate-700 hover:border-indigo-500 dark:border-indigo-500 hover:bg-indigo-50/50 dark:bg-indigo-900/10 transition-all text-center group"
                  onClick={() => {
                    setMode('calc')
                    setStep(1)
                  }}
                >
                  <div className="p-4 bg-indigo-50 dark:bg-indigo-900/20 text-indigo-600 dark:text-indigo-400 rounded-full group-hover:scale-110 transition-transform">
                     <Calculator size={32} />
                  </div>
                  <div>
                     <div className="font-bold text-gray-900 dark:text-white">احسب السعر</div>
                     <div className="text-xs text-gray-500 dark:text-gray-400 mt-1 leading-relaxed">استخدم الحاسبة لحساب سعر الشحن عبر DHL تلقائياً واستيراد المدخلات للعميل</div>
                  </div>
                </button>
                <button
                  type="button"
                  className="flex flex-col items-center justify-center gap-3 p-6 rounded-2xl border-2 border-gray-200 dark:border-slate-700 hover:border-gold hover:bg-gold/5 transition-all text-center group"
                  onClick={() => {
                    setMode('direct')
                    // an existing invoice's notes stay exactly as they are (even empty)
                    setDraft((prev) => ({ ...prev, details: initialDraft ? prev.details : prev.details || DEFAULT_INVOICE_NOTES }))
                    setStep(2)
                  }}
                >
                  <div className="p-4 bg-yellow-50 dark:bg-yellow-900/20 text-yellow-600 dark:text-yellow-500 rounded-full group-hover:scale-110 transition-transform">
                     <Edit3 size={32} />
                  </div>
                  <div>
                     <div className="font-bold text-gray-900 dark:text-white">إدخال يدوي</div>
                     <div className="text-xs text-gray-500 dark:text-gray-400 mt-1 leading-relaxed">تخطي الحاسبة. استخدم هذه الطريقة إذا كان السعر معلوماً وتريد حفظ الفاتورة مباشرة</div>
                  </div>
                </button>
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="flex flex-col gap-5 animate-in slide-in-from-right-2">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { k: 'economy', icon: Zap, label: 'Economy', color: 'text-amber-500', bg: 'bg-amber-500/10', border: 'border-amber-500' },
                  { k: 'local', icon: Home, label: 'محلي', color: 'text-blue-500', bg: 'bg-blue-500/10', border: 'border-blue-500' },
                  { k: 'import', icon: DownloadCloud, label: 'استيراد', color: 'text-purple-500', bg: 'bg-purple-500/10', border: 'border-purple-500' },
                  { k: 'export', icon: UploadCloud, label: 'تصدير', color: 'text-green-600 dark:text-green-400', bg: 'bg-green-50 dark:bg-green-900/20', border: 'border-green' },
                ].map(({ k, icon: Icon, label, color, border, bg }) => {
                  const isActive = calcKind === k;
                  return (
                    <button
                      key={k}
                      type="button"
                      className={`flex flex-col items-center justify-center gap-2 p-3 rounded-xl border-2 transition-all ${isActive ? `${bg} ${border} shadow-sm` : 'bg-gray-50 dark:bg-slate-900 border-gray-200 dark:border-slate-700 hover:border-muted'}`}
                      onClick={() => setCalcKind(k as CalcKind)}
                    >
                      <Icon size={24} className={isActive ? color : 'text-gray-500 dark:text-gray-400'} />
                      <span className={`text-xs font-bold ${isActive ? color : 'text-gray-900 dark:text-white'}`}>{label}</span>
                    </button>
                  )
                })}
              </div>

              <div className="bg-white dark:bg-slate-800 p-4 rounded-xl border border-gray-200 dark:border-slate-700 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5 sm:col-span-2">
                  <label className="text-xs font-bold text-gray-500 dark:text-gray-400 flex items-center gap-1.5"><Box size={14}/> الوزن الفعلي (كجم)</label>
                  <input
                    className="w-full bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-gray-900 dark:text-white focus:ring-2 focus:ring-indigo-500/50 outline-none"
                    value={calcWeight}
                    onChange={(e) => setCalcWeight(e.target.value)}
                    inputMode="decimal"
                    placeholder="0.0"
                  />
                </div>

                <div className="flex flex-col gap-1.5 sm:col-span-2">
                  <label className="text-xs font-bold text-gray-500 dark:text-gray-400 flex items-center gap-1.5"><Box size={14}/> الأبعاد (سم) — طول × عرض × ارتفاع</label>
                  <div className="grid grid-cols-3 gap-2">
                    <input className="bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-gray-900 dark:text-white focus:ring-2 focus:ring-indigo-500/50 text-center" value={calcLength} onChange={(e) => setCalcLength(e.target.value)} inputMode="decimal" placeholder="ط" />
                    <input className="bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-gray-900 dark:text-white focus:ring-2 focus:ring-indigo-500/50 text-center" value={calcWidth} onChange={(e) => setCalcWidth(e.target.value)} inputMode="decimal" placeholder="ع" />
                    <input className="bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-gray-900 dark:text-white focus:ring-2 focus:ring-indigo-500/50 text-center" value={calcHeight} onChange={(e) => setCalcHeight(e.target.value)} inputMode="decimal" placeholder="ر" />
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-bold text-gray-500 dark:text-gray-400 flex items-center gap-1.5"><Box size={14}/> الكمية (طرود)</label>
                  <input className="w-full bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-gray-900 dark:text-white focus:ring-2 focus:ring-indigo-500/50" value={calcQty} onChange={(e) => setCalcQty(e.target.value)} inputMode="numeric" placeholder="1" />
                </div>
                
                <div className="flex flex-col gap-1.5">
                   <label className="text-xs font-bold text-gray-500 dark:text-gray-400 flex gap-1.5 items-center"><MapPin size={14}/> الزون التلقائي</label>
                   {zoneInfo ? (
                      <div className="bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-800/30 px-3 py-2 rounded-lg text-xs font-bold font-mono h-[38px] flex items-center justify-center">
                         Zone {zoneInfo.label} — {zoneInfo.name}
                      </div>
                   ) : (
                      <div className="bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-700 px-3 py-2 rounded-lg text-xs font-bold text-gray-500 dark:text-gray-400 h-[38px] flex items-center justify-center">Zone —</div>
                   )}
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-bold text-gray-500 dark:text-gray-400">المسار — من</label>
                  <select
                    className="w-full bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-gray-900 dark:text-white focus:ring-2 focus:ring-indigo-500/50"
                    value={routeFromValue} onChange={(e) => setRouteFromUser(e.target.value)}
                  >
                    {countryOptions.map((c) => (<option key={c.value} value={c.value}>{c.label}</option>))}
                  </select>
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-bold text-gray-500 dark:text-gray-400">المسار — إلى</label>
                  <select
                    className="w-full bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-gray-900 dark:text-white focus:ring-2 focus:ring-indigo-500/50"
                    value={routeToValue} onChange={(e) => setRouteToUser(e.target.value)}
                  >
                    {countryOptions.map((c) => (<option key={c.value} value={c.value}>{c.label}</option>))}
                  </select>
                </div>

                <div className="flex flex-col gap-1.5 sm:col-span-2 mt-2">
                   <div className="flex justify-between text-xs font-bold text-gray-500 dark:text-gray-400"><span>تسعيرة الوقود</span> <span>{calcFuelPct}%</span></div>
                   <input type="range" className="w-full accent-accent" min={0} max={60} value={calcFuelPct} onChange={(e) => setCalcFuelPct(Number(e.target.value))} />
                </div>

                <div className="flex flex-col gap-1.5 sm:col-span-2">
                   <div className="flex justify-between text-xs font-bold text-gray-500 dark:text-gray-400"><span>نسبة الربح على التكلفة (Markup)</span> <span>{calcMarginPct}%</span></div>
                   <input type="range" className="w-full accent-gold" min={0} max={100} value={calcMarginPct} onChange={(e) => setCalcMarginPct(Number(e.target.value))} />
                </div>
              </div>

              {calcError && <div className="text-red-600 dark:text-red-400 text-xs font-bold bg-red-50 dark:bg-red-900/20 flex items-center gap-2 p-3 rounded-xl border border-red-200 dark:border-red-800/30"><AlertCircle size={16}/> {calcError}</div>}

              <button
                type="button"
                className="w-full flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white text-white py-3 rounded-xl font-bold shadow-lg shadow-indigo-500/20 hover:bg-indigo-600 hover:bg-indigo-700 text-white/90 transition-all text-sm"
                onClick={() => {
                  setCalcError(null)
                  const actualW = Number(calcWeight) || 0
                  if (!actualW) { setCalcError('أدخل الوزن'); return }

                  const l = Number(calcLength) || 0; const w = Number(calcWidth) || 0; const h = Number(calcHeight) || 0
                  const qty = Math.max(1, Math.floor(Number(calcQty) || 1))
                  const hasDims = l > 0 && w > 0 && h > 0
                  const volumetric = hasDims ? computeVolumetricWeight(l, w, h) : 0
                  const chargeW = (hasDims ? Math.max(actualW, volumetric) : actualW) * qty

                  const r = computeLegacyPrice({ service: legacyService, from: routeFromValue, to: routeToValue, chargeW, fuelPct: calcFuelPct, profitPct: calcMarginPct })

                  if ('kind' in r) {
                    if (r.kind === 'missing_route') setCalcError('اختر المسار أولاً')
                    else if (r.kind === 'missing_weight') setCalcError('أدخل الوزن')
                    else if (r.kind === 'missing_zone') setCalcError('لم يتم العثور على الزون لهذا المسار')
                    else setCalcError('لا يوجد سعر لهذه الوجهة (زون 8)')
                    return
                  }

                  const res: CalcResult = {
                    baseRate: r.baseRate, fuelAmt: r.fuelAmt, goGreen: r.goGreen, markup: r.markup, total: r.total, chargeableWeight: round2(chargeW), zoneLabel: r.zoneInfo.label, zoneName: r.zoneInfo.name, fuelPct: calcFuelPct, profitPct: calcMarginPct,
                  }
                  setCalcResult(res)

                  const fromLabel = getCountryLabel(routeFromValue); const toLabel = getCountryLabel(routeToValue)
                  const wt = `${round2(chargeW).toFixed(2)} كجم`
                  const zoneLine = `Zone ${r.zoneInfo.label} — ${r.zoneInfo.name}`
                  const detailsLines = [
                    `من: ${fromLabel}`, `إلى: ${toLabel}`, zoneLine, `وزن المحاسبة: ${wt}`, `عدد الطرود: ${qty}`
                  ]
                  if (hasDims) detailsLines.push(`الأبعاد: ${l} × ${w} × ${h} سم`)
                  
                  const adminNotes = `أساسي: ${r.baseRate.toFixed(2)} ر.س  وقود: +${r.fuelAmt.toFixed(2)} ر.س  GoGreen: +${r.goGreen.toFixed(2)} ر.س`

                  setDraft((p) => ({
                    ...p,
                    price: r.total.toFixed(2),
                    dhlCost: r.baseRate.toFixed(2),
                    weight: round2(chargeW).toFixed(2),
                    final_weight: Number(calcWeight).toFixed(2),
                    details: detailsLines.join('\n'),
                    // cost breakdown in notes (visible to every reader of the invoice) only for finance users
                    ...(showCosts ? { notes: adminNotes } : {}),
                    itemType: 'شحن دولي',
                    carrier: 'DHL Express'
                  }))
                  setMode('calc')
                  setStep(2)
                }}
              >
                <Calculator size={18} /> احسب وانتقل لبيانات العميل
              </button>

              {calcResult && (
                <div className="bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl p-4 shadow-sm animate-in fade-in">
                  <div className="grid grid-cols-[1fr_auto] gap-y-3 gap-x-4 text-xs">
                    <div className="text-gray-500 dark:text-gray-400 font-bold">الزون الجغرافي</div>
                    <div className="font-mono font-bold text-gray-900 dark:text-white">Zone {calcResult.zoneLabel}</div>
                    {showCosts && <>
                    <div className="text-gray-500 dark:text-gray-400 font-bold">تكلفة DHL الاستخراجية</div>
                    <div className="font-mono font-bold text-gray-900 dark:text-white">{calcResult.baseRate.toFixed(2)} ر.س</div>
                    <div className="text-gray-500 dark:text-gray-400 font-bold">رسوم وأعباء الوقود</div>
                    <div className="font-mono font-bold text-red-600 dark:text-red-400">+{calcResult.fuelAmt.toFixed(2)} ر.س</div>
                    <div className="text-gray-500 dark:text-gray-400 font-bold">رسوم GoGreen المناخية</div>
                    <div className="font-mono font-bold text-green-600 dark:text-green-400">+{calcResult.goGreen.toFixed(2)} ر.س</div>
                    <div className="text-gray-500 dark:text-gray-400 font-bold">صافي الربح المُقدر التشغيلي</div>
                    <div className="font-mono font-bold text-indigo-600 dark:text-indigo-400">+{calcResult.markup.toFixed(2)} ر.س</div>
                    </>}
                    <div className="border-t border-gray-200 dark:border-slate-700 col-span-2 mt-1 pt-2 grid grid-cols-[1fr_auto] gap-4">
                       <div className="text-gray-900 dark:text-white font-bold">السعر النهائي المقدم للعميل</div>
                       <div className="font-mono font-black text-yellow-600 dark:text-yellow-500 text-lg">{calcResult.total.toFixed(2)} ر.س</div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {step === 2 && (
            <div className="flex flex-col gap-4 animate-in slide-in-from-right-2">
              <div className="bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800/20 rounded-xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-sm">
                <div className="text-xs font-bold text-yellow-600 dark:text-yellow-500 flex items-center gap-1.5"><Save size={16}/> إجمالي التسعيرة للفاتورة</div>
                <div className="flex items-center gap-3">
                   {draft.weight && <div className="text-xs font-bold text-gray-500 dark:text-gray-400 bg-white dark:bg-slate-800 px-2 py-1 rounded-md">{draft.weight} كجم</div>}
                   <div className="font-mono text-2xl font-black text-yellow-600 dark:text-yellow-500">
                     {draft.price ? `${draft.price} ر.س` : '—'}
                   </div>
                </div>
              </div>

              <div className="bg-white dark:bg-slate-800 p-4 rounded-xl border border-gray-200 dark:border-slate-700 grid grid-cols-1 sm:grid-cols-2 gap-4">
                 <div className="sm:col-span-2">
                   <SearchableClientInput
                     nameValue={draft.client}
                     phoneValue={draft.phone}
                     onNameChange={(val) => setDraft((p) => ({ ...p, client: val }))}
                     onPhoneChange={(val) => setDraft((p) => ({ ...p, phone: val }))}
                     onSelect={(name, phone, email) => setDraft((p) => ({ ...p, client: name, phone: phone, clientEmail: email || '' }))}
                   />
                 </div>

                 <div className="sm:col-span-2 flex flex-col gap-1.5">
                   <label className="text-xs font-bold text-gray-500 dark:text-gray-400">البريد الإلكتروني للعميل {draft.payment === 'سداد إلكتروني' ? '*' : '(اختياري)'}</label>
                   <input
                     className="w-full bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-lg px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-indigo-500/50"
                     value={draft.clientEmail}
                     onChange={(e) => setDraft((p) => ({ ...p, clientEmail: e.target.value }))}
                     placeholder="customer@example.com"
                     type="email"
                     dir="ltr"
                   />
                 </div>
                 
                 <div className="flex flex-col gap-1.5">
                   <label className="text-xs font-bold text-gray-500 dark:text-gray-400">تصنيف بند الفاتورة *</label>
                   <select className="w-full bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-lg px-3 py-2.5 text-sm font-bold text-gray-900 dark:text-white focus:ring-2 focus:ring-indigo-500/50" value={draft.itemType} onChange={(e) => setDraft((p) => ({ ...p, itemType: e.target.value }))}>
                     <option value="شحن دولي">شحن دولي (استيراد/تصدير)</option><option value="شحن داخلي">شحن داخلي وحلي</option><option value="تغيير عنوان">رسوم تغيير عنوان</option><option value="فرق وزن">رسوم ومطالبات فرق وزن</option><option value="توصيل">خدمات توصيل</option><option value="أخرى">أخرى</option>
                   </select>
                 </div>
                 <div className="flex flex-col gap-1.5">
                   <label className="text-xs font-bold text-gray-500 dark:text-gray-400">الناقل اللوجستي *</label>
                   <select className="w-full bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-lg px-3 py-2.5 text-sm font-bold text-gray-900 dark:text-white focus:ring-2 focus:ring-indigo-500/50" value={draft.carrier} onChange={(e) => setDraft((p) => ({ ...p, carrier: e.target.value }))}>
                     <option value="">بدون ناقل / غير محدد</option><option value="DHL Express">DHL Express قطاع الأعمال</option><option value="Aramex">Aramex</option><option value="FedEx">FedEx</option><option value="SMSA">SMSA</option><option value="Naqel">Naqel</option><option value="J&T Express">J&T Express</option><option value="أخرى">أخرى</option>
                   </select>
                 </div>

                 <div className="flex flex-col gap-1.5">
                   <label className="text-xs font-bold text-gray-500 dark:text-gray-400">رقم التتبع البوليصة AWB</label>
                   <input className="w-full bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-lg px-3 py-2.5 text-sm font-mono text-gray-900 dark:text-white focus:ring-2 focus:ring-indigo-500/50 text-left outline-none" value={draft.awb} onChange={(e) => setDraft((p) => ({ ...p, awb: e.target.value }))} placeholder="XXXXXXXXXX" dir="ltr" />
                 </div>
                 <div className="flex flex-col gap-1.5">
                   <label className="text-xs font-bold text-gray-500 dark:text-gray-400 text-yellow-600 dark:text-yellow-500">القيمة النهائية المقدرة (ر.س)</label>
                   <input ref={priceRef} className="w-full bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-lg px-3 py-2.5 text-sm font-mono text-yellow-600 dark:text-yellow-500 font-bold focus:ring-2 focus:ring-gold/50 text-left outline-none" value={draft.price} onChange={(e) => setDraft((p) => ({ ...p, price: e.target.value }))} placeholder="0.00" dir="ltr" />
                 </div>

                 {showCosts && <div className="flex flex-col gap-1.5">
                   <label className="text-xs font-bold text-gray-500 dark:text-gray-400">تكلفة الناقل الاصلية (محاسبة)</label>
                   <input className="w-full bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-lg px-3 py-2.5 text-sm font-mono text-gray-500 dark:text-gray-400 focus:ring-2 focus:ring-indigo-500/50 text-left outline-none" value={draft.dhlCost} onChange={(e) => setDraft((p) => ({ ...p, dhlCost: e.target.value }))} placeholder="0.00" dir="ltr" />
                 </div>}
                 <div className="flex flex-col gap-1.5">
                   <label className="text-xs font-bold text-gray-500 dark:text-gray-400">وزن المحاسبة النهائي (كجم)</label>
                   <input className="w-full bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-lg px-3 py-2.5 text-sm font-mono text-gray-500 dark:text-gray-400 focus:ring-2 focus:ring-indigo-500/50 text-left outline-none" value={draft.weight} onChange={(e) => setDraft((p) => ({ ...p, weight: e.target.value }))} placeholder="0.0" dir="ltr" />
                 </div>

                 <div className="flex flex-col gap-1.5">
                   <label className="text-xs font-bold text-gray-500 dark:text-gray-400">الأبعاد (سم)</label>
                   <input className="w-full bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-lg px-3 py-2.5 text-sm font-mono text-gray-500 dark:text-gray-400 focus:ring-2 focus:ring-indigo-500/50 text-left outline-none" value={draft.dimensions} onChange={(e) => setDraft((p) => ({ ...p, dimensions: e.target.value }))} placeholder="طول × عرض × ارتفاع" dir="ltr" />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-bold text-gray-500 dark:text-gray-400">الوزن الفعلي (كجم)</label>
                    <input className="w-full bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-lg px-3 py-2.5 text-sm font-mono text-gray-500 dark:text-gray-400 focus:ring-2 focus:ring-indigo-500/50 text-left outline-none" value={draft.final_weight} onChange={(e) => setDraft((p) => ({ ...p, final_weight: e.target.value }))} placeholder="0.0" dir="ltr" />
                 </div>

                 <div className="flex flex-col gap-1.5">
                   <label htmlFor="daily-report-value" className="text-xs font-bold text-gray-500 dark:text-gray-400">القيمة بالتقرير اليومي (ر.س)</label>
                   <input id="daily-report-value" inputMode="decimal" aria-invalid={Boolean(dailyValueError)} aria-describedby={dailyValueError ? 'daily-report-value-error' : undefined}
                     className={`w-full bg-gray-50 dark:bg-slate-900 border rounded-lg px-3 py-2.5 text-sm font-mono text-gray-900 dark:text-white focus:ring-2 focus:ring-indigo-500/50 text-left outline-none ${dailyValueError ? 'border-red-400 dark:border-red-500' : 'border-gray-200 dark:border-slate-700'}`}
                     value={draft.dailyReportValue ?? ''} onChange={(e) => setDraft((p) => ({ ...p, dailyReportValue: e.target.value }))} placeholder="0.00" dir="ltr" />
                   {dailyValueError && <p id="daily-report-value-error" role="alert" className="text-[11px] font-bold text-red-600 dark:text-red-400">{dailyValueError}</p>}
                 </div>
                 <div className="flex flex-col gap-1.5">
                   <label htmlFor="daily-report-weight" className="text-xs font-bold text-gray-500 dark:text-gray-400">الوزن بالتقرير اليومي (كجم)</label>
                   <input id="daily-report-weight" inputMode="decimal" aria-invalid={Boolean(dailyWeightError)} aria-describedby={dailyWeightError ? 'daily-report-weight-error' : undefined}
                     className={`w-full bg-gray-50 dark:bg-slate-900 border rounded-lg px-3 py-2.5 text-sm font-mono text-gray-900 dark:text-white focus:ring-2 focus:ring-indigo-500/50 text-left outline-none ${dailyWeightError ? 'border-red-400 dark:border-red-500' : 'border-gray-200 dark:border-slate-700'}`}
                     value={draft.dailyReportWeight ?? ''} onChange={(e) => setDraft((p) => ({ ...p, dailyReportWeight: e.target.value }))} placeholder="0.00" dir="ltr" />
                   {dailyWeightError && <p id="daily-report-weight-error" role="alert" className="text-[11px] font-bold text-red-600 dark:text-red-400">{dailyWeightError}</p>}
                 </div>

                 <div className="flex flex-col gap-1.5">
                   <label className="text-xs font-bold text-gray-500 dark:text-gray-400">تاريخ إنشاء الفاتورة</label>
                   <input type="date" className="w-full bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-lg px-3 py-2.5 text-sm font-mono text-gray-900 dark:text-white focus:ring-2 focus:ring-indigo-500/50 text-left outline-none" value={draft.date} onChange={(e) => setDraft((p) => ({ ...p, date: e.target.value }))} dir="ltr" />
                 </div>
                 <div className="flex flex-col gap-1.5">
                   <label className="text-xs font-bold text-gray-500 dark:text-gray-400">حالة السداد الأولية</label>
                   <select
                     aria-label="حالة السداد"
                     className="w-full bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-lg px-3 py-2.5 text-sm font-bold text-gray-900 dark:text-white focus:ring-2 focus:ring-indigo-500/50"
                     value={draft.status}
                     onChange={(e) => {
                       const nextStatus = e.target.value as InvoiceStatus
                       setDraft((p) => ({
                         ...p,
                         status: nextStatus,
                         partialPaid:
                           nextStatus === 'unpaid' || nextStatus === 'returned'
                             ? '0'
                             : nextStatus === 'paid'
                               ? (p.price || p.partialPaid)
                               : p.partialPaid,
                       }))
                     }}
                   >
                     <option value="unpaid">لم يتم الدفع بعد 🔴</option><option value="partial">دفعة مقدمة / عربون 🟡</option><option value="paid">مسددة بالكامل خالص ✅</option><option value="returned">مرتجعة 🟣</option>
                   </select>
                 </div>

                 {isPaymentReversal && (
                   <div className={`sm:col-span-2 rounded-xl border p-3.5 space-y-2 ${
                     canReversePayment
                       ? 'bg-amber-50 dark:bg-amber-900/20 border-amber-200 dark:border-amber-800/40 text-amber-800 dark:text-amber-300'
                       : 'bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800/40 text-red-700 dark:text-red-300'
                   }`} data-testid="payment-reversal-notice">
                     <div className="flex items-center gap-2 text-xs font-bold">
                       <ShieldAlert size={16} className="shrink-0" />
                       {canReversePayment ? (
                         <span>تنبيه محاسبي: سيتم عكس السداد وإعادة حساب الأرصدة · Payment Reversal Notice</span>
                       ) : (
                         <span>غير مصرح بعكس السداد (يتطلب صلاحية مدير أو محاسب) · Unauthorized: Admin or Accountant role required</span>
                       )}
                     </div>
                     {canReversePayment && (
                       <>
                         <ul className="text-[11px] leading-relaxed list-disc pr-4 space-y-0.5">
                           <li>سيصبح المبلغ المدفوع 0.00 ر.س وسيعود المتبقي لكامل قيمة الفاتورة ({Number(draft.price || 0).toFixed(2)} ر.س) · Paid → 0.00, Remaining → full total.</li>
                           <li>سيتم عكس حركات الدفع المسجلة مع حفظ السجل التدقيقي، ورفض الإيصالات النشطة ({activeReceiptsCount}) · Posted payments reversed &amp; active receipts marked rejected.</li>
                         </ul>
                         <div className="flex flex-col gap-1 pt-1">
                           <label htmlFor="wizard-reversal-reason" className="text-[11px] font-bold">سبب عكس السداد / Reversal reason</label>
                           <input
                             id="wizard-reversal-reason"
                             type="text"
                             value={reversalReason}
                             onChange={(e) => setReversalReason(e.target.value)}
                             placeholder="مثال: إيصال تحويل بنكي غير صحيح / Incorrect payment receipt"
                             className="w-full bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 rounded-lg px-3 py-2 text-xs text-gray-900 dark:text-white outline-none focus:ring-2 focus:ring-amber-500/40"
                           />
                         </div>
                       </>
                     )}
                   </div>
                 )}

                 <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-bold text-gray-500 dark:text-gray-400">مسار إتمام الدفع</label>
                     <select className="w-full bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-lg px-3 py-2.5 text-sm font-bold text-gray-900 dark:text-white focus:ring-2 focus:ring-indigo-500/50" value={draft.payment} onChange={(e) => setDraft((p) => ({ ...p, payment: e.target.value }))}>
                       <option value="">بدون مسار / قيد الانتظار</option>
                       <option value="تحويل بنكي">تحويل مباشر للحساب البنكي</option>
                       <option value="سداد إلكتروني">عبر روابط الدفع (Paymob)</option>
                     </select>
                  </div>

                  {/* Detailed Items List */}
                  <div className="sm:col-span-2 bg-gray-100/50 dark:bg-slate-800/50 p-4 rounded-xl border border-gray-200 dark:border-slate-700 mt-2">
                    <div className="flex items-center justify-between border-b border-gray-200 dark:border-slate-700 pb-2 mb-3">
                      <span className="text-xs font-bold text-gray-900 dark:text-white flex items-center gap-1.5">
                        <Box size={14} className="text-indigo-500" />
                        بنود الفاتورة التفصيلية
                      </span>
                      <button
                        type="button"
                        className="text-xs bg-indigo-600 hover:bg-indigo-700 text-white font-bold px-3 py-1.5 rounded-lg flex items-center gap-1 transition-all"
                        onClick={() => {
                          const newItems = [...(draft.items || [])]
                          newItems.push({
                            type: 'بند جديد',
                            details: '',
                            price: 0
                          })
                          setDraft(p => {
                            const updatedPrice = newItems.reduce((sum, item) => sum + (Number(item.price) || 0), 0)
                            return { ...p, items: newItems, price: String(updatedPrice) }
                          })
                        }}
                      >
                        + إضافة بند جديد
                      </button>
                    </div>

                    <div className="flex flex-col gap-3">
                      {(draft.items || []).map((item, idx) => (
                        <div key={idx} className="flex flex-col sm:flex-row items-center gap-3 p-3 bg-white dark:bg-slate-900 rounded-lg border border-gray-200 dark:border-slate-700 shadow-sm relative group animate-in fade-in">
                          <div className="w-full sm:flex-1 flex flex-col gap-1">
                            <label className="text-[10px] font-bold text-gray-400">اسم/تصنيف البند</label>
                            <input
                              type="text"
                              className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-md px-2 py-1.5 text-xs text-gray-900 dark:text-white focus:ring-1 focus:ring-indigo-500 outline-none"
                              value={item.type}
                              onChange={(e) => {
                                const newItems = [...(draft.items || [])]
                                newItems[idx] = { ...newItems[idx], type: e.target.value }
                                setDraft(p => ({ ...p, items: newItems }))
                              }}
                              placeholder="شحن دولي، رسوم تغيير عنوان..."
                            />
                          </div>

                          <div className="w-full sm:flex-1 flex flex-col gap-1">
                            <label className="text-[10px] font-bold text-gray-400">التفاصيل</label>
                            <input
                              type="text"
                              className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-md px-2 py-1.5 text-xs text-gray-900 dark:text-white focus:ring-1 focus:ring-indigo-500 outline-none"
                              value={item.details || ''}
                              onChange={(e) => {
                                const newItems = [...(draft.items || [])]
                                newItems[idx] = { ...newItems[idx], details: e.target.value }
                                setDraft(p => ({ ...p, items: newItems }))
                              }}
                              placeholder="توضيح البند..."
                            />
                          </div>

                          <div className="w-full sm:w-[100px] flex flex-col gap-1">
                            <label className="text-[10px] font-bold text-gray-400">السعر (ر.س)</label>
                            <input
                              type="number"
                              className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-md px-2 py-1.5 text-xs font-mono font-bold text-yellow-600 dark:text-yellow-500 focus:ring-1 focus:ring-indigo-500 outline-none"
                              value={item.price === 0 ? '' : item.price}
                              onChange={(e) => {
                                const newPrice = Number(e.target.value) || 0
                                const newItems = [...(draft.items || [])]
                                newItems[idx] = { ...newItems[idx], price: newPrice }
                                setDraft(p => {
                                  const updatedPrice = newItems.reduce((sum, it) => sum + (Number(it.price) || 0), 0)
                                  return { ...p, items: newItems, price: String(updatedPrice) }
                                })
                              }}
                              placeholder="0.00"
                            />
                          </div>

                          {(draft.items || []).length > 1 && (
                            <button
                              type="button"
                              className="sm:self-end p-2 bg-red-500 text-white rounded-md hover:bg-red-600 transition-colors shadow-sm"
                              onClick={() => {
                                const newItems = (draft.items || []).filter((_, i) => i !== idx)
                                setDraft(p => {
                                  const updatedPrice = newItems.reduce((sum, it) => sum + (Number(it.price) || 0), 0)
                                  return { ...p, items: newItems, price: String(updatedPrice) }
                                })
                              }}
                              aria-label="حذف البند"
                            >
                              <Trash2 size={12} />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                 {draft.status === 'partial' && (
                    <div className="flex flex-col gap-1.5">
                      <label className="text-xs font-bold text-yellow-600 dark:text-yellow-500">المبلغ المدفوع جزئياً والمستلم (ر.س)</label>
                      <input className="w-full bg-gray-50 dark:bg-slate-900 border border-yellow-200 dark:border-yellow-800/30 rounded-lg px-3 py-2.5 text-sm font-mono font-bold text-yellow-600 dark:text-yellow-500 focus:ring-2 focus:ring-gold/50 text-left outline-none" value={draft.partialPaid} onChange={(e) => setDraft((p) => ({ ...p, partialPaid: e.target.value }))} placeholder="0.00" dir="ltr" />
                    </div>
                 )}

                      

                 {(draft.payment === 'تحويل بنكي' || (Boolean(editingInvoiceId) && existingReceipts.length > 0)) && (
                   <ReceiptAttachmentsField
                     invoiceId={editingInvoiceId}
                     existing={existingReceipts}
                     onExistingChange={setExistingReceipts}
                     pendingFiles={pendingReceiptFiles}
                     onPendingFilesChange={setPendingReceiptFiles}
                     disabled={Boolean(saving)}
                     canReject={canReversePayment}
                   />
                 )}

                 <div className="flex flex-col gap-1.5 sm:col-span-2 mt-2">
                   <label className="text-xs font-bold text-gray-500 dark:text-gray-400">نصوص ووصف الفاتورة للعميل</label>
                   <textarea rows={4} className="w-full bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-lg px-3 py-3 text-sm text-gray-900 dark:text-white focus:ring-2 focus:ring-indigo-500/50 outline-none leading-relaxed" value={draft.details} onChange={(e) => setDraft((p) => ({ ...p, details: e.target.value }))} placeholder="اكتب الملاحظات والتفاصيل هنا..." />
                 </div>
              </div>

              <div className="bg-white dark:bg-slate-800 p-4 rounded-xl border border-gray-200 dark:border-slate-700 flex flex-col gap-4">
                 <div className="flex items-center justify-between border-b border-gray-200 dark:border-slate-700 pb-3">
                    <h3 className="text-sm font-bold text-gray-900 dark:text-white flex items-center gap-2"><Truck size={16} className="text-gray-500 dark:text-gray-400"/> معلومات التوجيه اللوجستية (Shipper & Receiver)</h3>
                    <label className="flex items-center gap-2 text-xs font-bold text-indigo-600 dark:text-indigo-400 cursor-pointer bg-indigo-50 dark:bg-indigo-900/20 px-3 py-1.5 rounded-lg border border-indigo-100 dark:border-indigo-800/20">
                      <input type="checkbox" className="accent-accent w-4 h-4 cursor-pointer" checked={draft.shipperSameAsClient} onChange={(e) => setDraft((p) => ({ ...p, shipperSameAsClient: e.target.checked }))} />
                      نفس بيانات العميل للإرسال
                    </label>
                 </div>

                 {!draft.shipperSameAsClient && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pb-4 border-b border-gray-200 dark:border-slate-700">
                       <h4 className="sm:col-span-2 text-xs font-bold text-gray-500 dark:text-gray-400">بيانات المُرسـل (Shipper)</h4>
                       <input className="bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-gray-900 dark:text-white focus:ring-2 focus:ring-indigo-500/50 outline-none" value={draft.shipperName} onChange={(e) => setDraft((p) => ({ ...p, shipperName: e.target.value }))} placeholder="الاسم" />
                       <input className="bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-gray-900 dark:text-white font-mono text-left focus:ring-2 focus:ring-indigo-500/50 outline-none" value={draft.shipperPhone} onChange={(e) => setDraft((p) => ({ ...p, shipperPhone: e.target.value }))} placeholder="الجوال" dir="ltr" />
                       <input className="sm:col-span-2 bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-gray-900 dark:text-white focus:ring-2 focus:ring-indigo-500/50 outline-none" value={draft.shipperAddress} onChange={(e) => setDraft((p) => ({ ...p, shipperAddress: e.target.value }))} placeholder="العنوان كاملاً للارساليات" />
                    </div>
                 )}

                 <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <h4 className="sm:col-span-2 text-xs font-bold text-gray-500 dark:text-gray-400">بيانات المُستلم (Receiver)</h4>
                    <input className="bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-gray-900 dark:text-white focus:ring-2 focus:ring-indigo-500/50 outline-none" value={draft.receiverName} onChange={(e) => setDraft((p) => ({ ...p, receiverName: e.target.value }))} placeholder="الاسم الكامل" />
                    <input className="bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-gray-900 dark:text-white font-mono text-left focus:ring-2 focus:ring-indigo-500/50 outline-none" value={draft.receiverPhone} onChange={(e) => setDraft((p) => ({ ...p, receiverPhone: e.target.value }))} placeholder="رقم الجوال لتواصل الكورير" dir="ltr" />
                    <select className="bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm font-bold text-gray-900 dark:text-white focus:ring-2 focus:ring-indigo-500/50 outline-none" value={draft.receiverCountry} onChange={(e) => setDraft((p) => ({ ...p, receiverCountry: e.target.value }))}>
                       {addressCountryOptions.map((c) => (<option key={c.value} value={c.value}>{c.label}</option>))}
                    </select>
                    <input className="sm:col-span-2 bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-gray-900 dark:text-white focus:ring-2 focus:ring-indigo-500/50 outline-none" value={draft.receiverAddress} onChange={(e) => setDraft((p) => ({ ...p, receiverAddress: e.target.value }))} placeholder="المدن، الشوارع، الاحياء للوجهة" />
                 </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 flex items-center justify-end gap-3 flex-wrap">
          {step !== 0 && (
             <button type="button" className="px-4 py-2 bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-700 text-gray-900 dark:text-white text-sm font-bold rounded-xl hover:bg-border transition-colors disabled:opacity-50" onClick={() => setStep(backStep)} disabled={Boolean(saving)}>
               تغيير الطريقة
             </button>
          )}
          <button type="button" className="px-5 py-2 text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:text-white text-sm font-bold rounded-xl hover:bg-gray-50 dark:bg-slate-900 transition-colors disabled:opacity-50" onClick={onClose} disabled={Boolean(saving)}>
            إلغاء وإغلاق
          </button>
          {step === 2 && (
            <>
              <button
                type="button"
                className="px-6 py-2 bg-amber-500/10 border border-amber-500/20 text-amber-500 hover:bg-amber-500/20 text-sm font-bold rounded-xl transition-colors disabled:opacity-50"
                onClick={() => handleAttemptSave(true)}
                disabled={Boolean(saving) || !canSubmit}
              >
                حفظ بمسودة (قيد الإعداد)
              </button>
              <button
                type="button"
                data-testid="invoice-wizard-submit"
                className="px-6 py-2 bg-indigo-600 hover:bg-indigo-700 text-white hover:bg-indigo-600 hover:bg-indigo-700 text-white/90 shadow-lg shadow-indigo-500/20 text-white text-sm font-bold rounded-xl flex items-center gap-2 transition-transform active:scale-95 disabled:opacity-50"
                onClick={() => handleAttemptSave(false)}
                disabled={Boolean(saving) || !canSubmit}
              >
                {saving ? <div className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin"></div> : <Save size={16} />}
                {saving ? 'جاري الحفظ...' : editingInvoiceId ? 'حفظ التعديلات' : 'إصدار الفاتورة النهائية'}
              </button>
            </>
          )}
        </div>
      </div>

      {reversalConfirmOpen && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" role="alertdialog" aria-modal="true" data-testid="payment-reversal-confirm-dialog">
          <div className="bg-white dark:bg-slate-800 w-full max-w-md rounded-2xl shadow-2xl border border-amber-200 dark:border-amber-800/40 p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 shrink-0">
                <RotateCcw size={20} />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-black text-gray-900 dark:text-white">
                  تأكيد عكس السداد · Confirm Payment Reversal
                </h3>
                <p className="text-xs text-gray-600 dark:text-gray-300 leading-relaxed">
                  سيتم تنفيذ عكس مالي ذري لهذه الفاتورة وتحديث رصيد العميل والتقارير ولوحة التحكم فورًا:
                </p>
              </div>
            </div>

            <div className="bg-gray-50 dark:bg-slate-900 rounded-xl border border-gray-200 dark:border-slate-700 p-3 text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-gray-500">إجمالي الفاتورة · Invoice Total</span>
                <span className="font-mono font-bold text-gray-900 dark:text-white">{Number(draft.price || 0).toFixed(2)} SAR</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">المدفوع · Paid Amount</span>
                <span className="font-mono font-bold text-red-600 dark:text-red-400">
                  {initialPaid.toFixed(2)} → {draft.status === 'unpaid' ? '0.00' : Number(draft.partialPaid || 0).toFixed(2)} SAR
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">المتبقي الجديد · New Remaining</span>
                <span className="font-mono font-bold text-amber-600 dark:text-amber-400">
                  {Math.max(0, Number(draft.price || 0) - (draft.status === 'unpaid' ? 0 : Number(draft.partialPaid || 0))).toFixed(2)} SAR
                </span>
              </div>
              {activeReceiptsCount > 0 && (
                <div className="flex justify-between pt-1 border-t border-gray-200 dark:border-slate-700">
                  <span className="text-gray-500">إيصالات سيتم رفضها · Receipts Rejected</span>
                  <span className="font-mono font-bold text-red-600 dark:text-red-400">{activeReceiptsCount}</span>
                </div>
              )}
            </div>

            <div className="flex flex-col gap-1">
              <label htmlFor="confirm-reversal-reason" className="text-xs font-bold text-gray-600 dark:text-gray-300">
                السبب (يُسجل في سجل التدقيق) · Reason (recorded in audit log)
              </label>
              <input
                id="confirm-reversal-reason"
                type="text"
                value={reversalReason}
                onChange={(e) => setReversalReason(e.target.value)}
                placeholder="إيصال سداد غير صحيح / Incorrect payment receipt"
                className="w-full bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-gray-900 dark:text-white outline-none focus:ring-2 focus:ring-amber-500/40"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={Boolean(saving)}
                onClick={() => setReversalConfirmOpen(false)}
                className="px-4 py-2 text-xs font-bold rounded-xl border border-gray-200 dark:border-slate-700 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-slate-700 disabled:opacity-50"
              >
                إلغاء · Cancel
              </button>
              <button
                type="button"
                disabled={Boolean(saving)}
                data-testid="confirm-payment-reversal-btn"
                onClick={handleConfirmReversalSave}
                className="px-4 py-2 text-xs font-bold rounded-xl bg-amber-600 hover:bg-amber-700 text-white flex items-center gap-1.5 shadow-md disabled:opacity-50"
              >
                {saving && <div className="w-3.5 h-3.5 rounded-full border-2 border-white/30 border-t-white animate-spin" />}
                تأكيد عكس السداد · Confirm Reversal
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
