/**
 * «تحديث كل البوليصات من DHL / Update All Shipments from DHL» (admin / manager).
 *
 *   button    → a confirmation with what the Backend will check (undelivered
 *               shipments) and skip (delivered — final, never asked again);
 *   progress  → processed / total, updated, unchanged, delivered skipped,
 *               failed, remaining, percent — read from the Backend while the
 *               run is open (the Backend's worker asks DHL, never the browser);
 *   summary   → total checked, updated, unchanged, delivered skipped, failed,
 *               duration, last sync — a run with failures is never shown as a
 *               plain success; the failed AWBs can be opened one by one.
 *
 * The automatic 15-minute sweep (Backend scheduler) does not need this page.
 */
import React, { useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, ChevronDown, Clock, Loader2, RefreshCw, X } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { Dialog } from '../shared/Dialog';
import type { StartUpdateAllResult, SyncBlockedReason, UpdateAllRun, UpdateAllStatus } from '../../services/shipmentTracking.service';
import { describeApiError } from '../../utils/apiErrors';
import { formatAwb, formatRiyadh } from './trackingUtils';

export type UpdateAllLang = 'ar' | 'en';
type T = (ar: string, en: string) => string;
const tr = (lang: UpdateAllLang): T => (ar, en) => (lang === 'en' ? en : ar);
const num = (v: number) => new Intl.NumberFormat('en-US').format(v);
const pct = (v: number) => `${new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 }).format(v)}%`;

function duration(sec: number, t: T): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  if (!m) return t(`${s} ثانية`, `${s}s`);
  return t(`${m} دقيقة ${s ? `و${s} ثانية` : ''}`.trim(), `${m}m ${s}s`);
}

const BLOCKED: Partial<Record<SyncBlockedReason, [string, string]>> = {
  not_configured: ['ربط DHL غير مهيأ على الخادم — لا يمكن بدء التحديث الآن.', 'DHL is not configured on the server — the update cannot start now.'],
  tracking_disabled: ['التتبع من DHL غير مفعّل على الخادم — لا يمكن بدء التحديث الآن.', 'DHL tracking is not enabled on the server — the update cannot start now.'],
  sync_disabled: ['المزامنة مع DHL متوقفة على الخادم — لا يمكن بدء التحديث الآن.', 'DHL synchronization is switched off on the server — the update cannot start now.'],
  auth_stopped: ['رفضت DHL بيانات الربط — التحديث متوقف حتى تُصحَّح إعدادات MyDHL على الخادم.', 'DHL refused the credentials — updates are stopped until the MyDHL settings are fixed on the server.'],
};
const waitingDhl = (b: SyncBlockedReason | null | undefined) => b === 'rate_limited' || b === 'circuit_open' || b === 'paused';
const REASON: Record<UpdateAllRun['failures'][number]['reason'], [string, string]> = {
  dhl_no_data: ['لا تتوفر بيانات من DHL', 'No data from DHL'],
  rejected: ['رفضت DHL رقم البوليصة', 'DHL refused the AWB'],
  temporary: ['تعذر مؤقتًا — يعيد التحديث التلقائي المحاولة', 'Temporary — the automatic sync retries it'],
};

const BTN = 'inline-flex items-center justify-center gap-2 min-w-0 px-4 sm:px-5 min-h-[48px] rounded-2xl text-[13px] sm:text-sm font-extrabold whitespace-nowrap transition '
  + 'disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900';
const BTN_PRIMARY = 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm shadow-indigo-600/20';
const BTN_SECONDARY = 'border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/60';

/** The button (top of the page, next to the other tracking actions). */
export function UpdateAllButton({ status, running, onOpen, lang = 'ar' }: { status: UpdateAllStatus | null; running: boolean; onOpen: () => void; lang?: UpdateAllLang }) {
  const t = tr(lang);
  const busyElsewhere = !running && !!status?.other_running;
  return (
    <button type="button" onClick={onOpen} disabled={running || busyElsewhere} aria-busy={running || undefined} data-testid="update-all-button"
      title={busyElsewhere ? t('تعمل مزامنة أخرى الآن — انتظر انتهاءها', 'Another synchronization is running — wait for it to finish') : undefined}
      className={`${BTN} ${BTN_PRIMARY}`}>
      {running
        ? <><Loader2 size={18} className="animate-spin shrink-0" /> {t('جاري تحديث البوليصات من DHL...', 'Updating shipments from DHL...')}</>
        : <><RefreshCw size={18} className="shrink-0" /> {t('تحديث كل البوليصات من DHL', 'Update All Shipments from DHL')}</>}
    </button>
  );
}

/** Confirmation: what will be checked, what is skipped, why it may not start. */
export function UpdateAllDialog({ open, status, onClose, onStart, lang = 'ar' }: {
  open: boolean; status: UpdateAllStatus | null; onClose: () => void; onStart: () => Promise<StartUpdateAllResult | null>; lang?: UpdateAllLang;
}) {
  const t = tr(lang);
  const hid = useId();
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const startRef = useRef<HTMLButtonElement>(null);
  const close = () => { setError(null); onClose(); };
  const off = status?.blocked ? BLOCKED[status.blocked] : undefined;
  const nothing = !!status && status.eligible === 0;
  const canStart = !!status && !nothing && !off && !status.other_running;
  const start = async () => {
    if (starting || !canStart) return;
    setStarting(true);
    setError(null);
    try {
      const r = await onStart();
      if (!r) return;
      if (r.nothing_to_sync) { setError(t('لا توجد بوالص غير مسلّمة لتحديثها الآن.', 'There are no undelivered shipments to update right now.')); return; }
      if (r.already_running && r.other_kind) { setError(t('تعمل مزامنة أخرى الآن — انتظر انتهاءها ثم أعد المحاولة.', 'Another synchronization is running — try again when it finishes.')); return; }
      toast.success(r.already_running ? t('التحديث يعمل بالفعل', 'The update is already running') : t(`بدأ تحديث ${num(r.queued)} بوليصة من DHL في الخلفية`, `Started updating ${num(r.queued)} shipments from DHL`));
      close();
    } catch (err) {
      setError(describeApiError(err, t('تعذر بدء التحديث', 'The update could not be started')));
    } finally {
      setStarting(false);
    }
  };
  return (
    <Dialog open={open} onRequestClose={close} labelledBy={hid} panelClassName="sm:max-w-md" initialFocusRef={startRef as React.RefObject<HTMLElement>}>
      <div className="p-5 space-y-4" dir={lang === 'en' ? 'ltr' : 'rtl'} data-testid="update-all-dialog">
        <div className="flex items-start justify-between gap-3">
          <h2 id={hid} className="text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2"><RefreshCw size={18} className="text-indigo-600" /> {t('تحديث كل البوليصات من DHL', 'Update All Shipments from DHL')}</h2>
          <button type="button" onClick={close} aria-label={t('إغلاق', 'Close')} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700"><X size={18} /></button>
        </div>
        {!status && <p className="flex items-center gap-2 text-sm text-slate-500" role="status"><Loader2 size={16} className="animate-spin" /> {t('جاري حساب البوالص…', 'Counting shipments…')}</p>}
        {status && (
          <div className="space-y-3">
            <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">{t('سيطلب SHIPPEC من DHL آخر حالة لكل بوليصة لم تُسلَّم بعد، ويحفظ الأحداث الجديدة.', 'SHIPPEC will ask DHL for the latest status of every shipment not delivered yet and save the new events.')}</p>
            <dl className="grid grid-cols-2 gap-2 text-sm">
              <div className="rounded-2xl bg-indigo-50 dark:bg-indigo-900/20 px-3 py-2.5" data-testid="update-all-eligible">
                <dt className="text-[11px] font-bold text-indigo-700 dark:text-indigo-300">{t('بوالص سيتم تحديثها', 'Shipments to update')}</dt>
                <dd className="text-xl font-black tabular-nums text-indigo-900 dark:text-indigo-100">{num(status.eligible)}</dd>
              </div>
              <div className="rounded-2xl bg-slate-50 dark:bg-slate-900/40 px-3 py-2.5" data-testid="update-all-delivered">
                <dt className="text-[11px] font-bold text-slate-500">{t('مسلّمة — لن تُطلب مجددًا', 'Delivered — never asked again')}</dt>
                <dd className="text-xl font-black tabular-nums text-slate-700 dark:text-slate-200">{num(status.delivered)}</dd>
              </div>
            </dl>
            <p className="text-[11px] text-slate-500">{t('يعمل في الخلفية دون تعطيل الصفحة، وبدفعات تحترم حدود DHL. قراءة التتبع فقط — لا ينشئ شحنات ولا يحجز استلامًا.', 'Runs in the background in batches that respect DHL limits. Tracking reads only — no shipment is created, no pickup booked.')}</p>
          </div>
        )}
        {nothing && <p className="rounded-2xl bg-slate-50 dark:bg-slate-900/40 p-3 text-sm font-bold text-slate-700 dark:text-slate-200" role="status">{t('لا توجد بوالص غير مسلّمة لتحديثها الآن.', 'There are no undelivered shipments to update right now.')}</p>}
        {(off || status?.other_running) && (
          <p className="flex items-start gap-2 rounded-2xl bg-amber-50 dark:bg-amber-900/15 p-3 text-xs font-bold text-amber-800 dark:text-amber-300" role="alert">
            <AlertTriangle size={14} className="shrink-0 mt-0.5" />
            {off ? t(off[0], off[1]) : t('تعمل مزامنة أخرى الآن («مزامنة الفواتير») — انتظر انتهاءها.', 'Another synchronization is running — wait for it to finish.')}
          </p>
        )}
        {status && !off && waitingDhl(status.blocked) && <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">{t('DHL طلبت التمهّل حاليًا — يستمر التحديث تلقائيًا عندما تسمح DHL.', 'DHL asked to slow down — the update continues as soon as DHL allows.')}</p>}
        {error && <p className="rounded-2xl bg-red-50 dark:bg-red-900/15 p-3 text-xs font-bold text-red-700 dark:text-red-300" role="alert">{error}</p>}
        <div className="flex flex-col-reverse sm:flex-row gap-2 sm:justify-end">
          <button type="button" onClick={close} className={`${BTN} ${BTN_SECONDARY}`}>{t('إلغاء', 'Cancel')}</button>
          <button ref={startRef} type="button" onClick={() => void start()} disabled={!canStart || starting} className={`${BTN} ${BTN_PRIMARY}`} data-testid="update-all-start">
            {starting ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} />} {t('بدء التحديث', 'Start update')}
          </button>
        </div>
      </div>
    </Dialog>
  );
}

function Stat({ label, value, cls = 'text-slate-900 dark:text-white', testId }: { label: string; value: string; cls?: string; testId?: string }) {
  return (
    <div className="min-w-0" data-testid={testId}>
      <dt className="text-[11px] font-bold text-slate-500 dark:text-slate-400">{label}</dt>
      <dd className={`text-base font-black tabular-nums ${cls}`}>{value}</dd>
    </div>
  );
}

/** While the run is open: the numbers the Backend reports. */
export function UpdateAllProgress({ run, blocked, lang = 'ar' }: { run: UpdateAllRun; blocked: SyncBlockedReason | null; lang?: UpdateAllLang }) {
  const t = tr(lang);
  const w = Math.max(0, Math.min(100, run.percent));
  return (
    <div className="rounded-2xl border border-indigo-100 dark:border-indigo-900/40 bg-indigo-50/50 dark:bg-indigo-900/10 px-4 py-3 space-y-2.5" data-testid="update-all-progress" role="status" dir={lang === 'en' ? 'ltr' : 'rtl'}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-extrabold text-slate-800 dark:text-slate-100 flex items-center gap-2"><Loader2 size={16} className="animate-spin text-indigo-600" /> {t('جاري تحديث البوليصات من DHL...', 'Updating shipments from DHL...')}</p>
        <p className="text-sm font-black tabular-nums text-indigo-700 dark:text-indigo-300" data-testid="update-all-processed">
          {t(`تمت معالجة ${num(run.processed)} من ${num(run.total)}`, `Processed: ${num(run.processed)} / ${num(run.total)}`)} · {pct(run.percent)}
        </p>
      </div>
      <div className="h-2 rounded-full bg-indigo-100 dark:bg-slate-700 overflow-hidden" role="progressbar" aria-valuenow={Math.round(w)} aria-valuemin={0} aria-valuemax={100}
        aria-label={t('تقدم تحديث البوليصات', 'Update progress')}>
        <div className="h-full bg-indigo-500 transition-[width] duration-500" style={{ width: `${w}%` }} />
      </div>
      <dl className="grid grid-cols-2 min-[480px]:grid-cols-3 lg:grid-cols-5 gap-2">
        <Stat label={t('تم تحديثها', 'Updated')} value={num(run.updated)} cls="text-green-700 dark:text-green-400" testId="update-all-updated" />
        <Stat label={t('بدون تغيير', 'Unchanged')} value={num(run.unchanged)} testId="update-all-unchanged" />
        <Stat label={t('مسلّمة تم تخطيها', 'Delivered skipped')} value={num(run.delivered_skipped)} cls="text-slate-600 dark:text-slate-300" testId="update-all-skipped" />
        <Stat label={t('تعذر تحديثها', 'Failed')} value={num(run.failed)} cls={run.failed ? 'text-amber-700 dark:text-amber-300' : 'text-slate-900 dark:text-white'} testId="update-all-failed" />
        <Stat label={t('المتبقي', 'Remaining')} value={num(run.remaining)} testId="update-all-remaining" />
      </dl>
      {run.status === 'paused' && (
        <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
          {run.pause_reason === 'budget_exhausted'
            ? t('توقف مؤقتًا لبلوغ حد طلبات DHL اليومي — يُستأنف تلقائيًا في اليوم التالي.', 'Paused: the daily DHL request limit is reached — it resumes automatically the next day.')
            : t('متوقف مؤقتًا.', 'Paused.')}
        </p>
      )}
      {waitingDhl(blocked) && <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">{t('DHL طلبت التمهّل حاليًا — يستمر التحديث تلقائيًا عندما تسمح DHL.', 'DHL asked to slow down — the update continues as soon as DHL allows.')}</p>}
    </div>
  );
}

/** After the run: an honest summary (failures are never hidden behind a success message). */
export function UpdateAllSummary({ run, onDismiss, lang = 'ar' }: { run: UpdateAllRun; onDismiss: () => void; lang?: UpdateAllLang }) {
  const t = tr(lang);
  const ok = run.failed === 0;
  return (
    <div className={`rounded-2xl border px-4 py-3 space-y-2.5 ${ok ? 'border-green-100 dark:border-green-900/40 bg-green-50/60 dark:bg-green-900/10' : 'border-amber-200 dark:border-amber-900/40 bg-amber-50/60 dark:bg-amber-900/10'}`}
      data-testid="update-all-done" data-outcome={ok ? 'success' : 'with_failures'} role="status" dir={lang === 'en' ? 'ltr' : 'rtl'}>
      <div className="flex items-start justify-between gap-3">
        <p className={`text-sm font-extrabold flex items-center gap-2 ${ok ? 'text-green-800 dark:text-green-300' : 'text-amber-800 dark:text-amber-300'}`}>
          {ok ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
          {ok
            ? t('اكتمل تحديث البوليصات من DHL', 'DHL shipment synchronization completed')
            : t(`اكتمل تحديث البوليصات من DHL — تعذر تحديث ${num(run.failed)}`, `DHL shipment synchronization completed — ${num(run.failed)} could not be updated`)}
        </p>
        <button type="button" onClick={onDismiss} aria-label={t('إخفاء النتيجة', 'Hide the result')} className="p-1 rounded-lg text-slate-400 hover:bg-white/70 dark:hover:bg-slate-700"><X size={16} /></button>
      </div>
      <dl className="grid grid-cols-2 min-[480px]:grid-cols-3 lg:grid-cols-7 gap-2">
        <Stat label={t('إجمالي ما تم فحصه', 'Total checked')} value={num(run.processed)} testId="update-all-total" />
        <Stat label={t('تم تحديثها', 'Updated')} value={num(run.updated)} cls="text-green-700 dark:text-green-400" />
        <Stat label={t('بدون تغيير', 'Unchanged')} value={num(run.unchanged)} />
        <Stat label={t('مسلّمة تم تخطيها', 'Delivered skipped')} value={num(run.delivered_skipped)} cls="text-slate-600 dark:text-slate-300" />
        <Stat label={t('تعذر تحديثها', 'Failed')} value={num(run.failed)} cls={run.failed ? 'text-amber-700 dark:text-amber-300' : 'text-slate-900 dark:text-white'} />
        <Stat label={t('المدة', 'Duration')} value={duration(run.duration_seconds, t)} />
        <Stat label={t('آخر مزامنة', 'Last synchronization')} value={formatRiyadh(run.finished_at)} />
      </dl>
      {run.failures.length > 0 && (
        <details className="group rounded-xl bg-white/70 dark:bg-slate-800/60 border border-amber-100 dark:border-amber-900/30" data-testid="update-all-failures">
          <summary className="flex items-center gap-2 px-3 py-2 min-h-[44px] cursor-pointer list-none [&::-webkit-details-marker]:hidden text-xs font-bold text-amber-800 dark:text-amber-300">
            {t(`البوالص التي تعذر تحديثها (${num(run.failures.length)})`, `Shipments that could not be updated (${num(run.failures.length)})`)}
            <ChevronDown size={14} className="ms-auto transition-transform group-open:rotate-180" aria-hidden />
          </summary>
          <ul className="px-3 pb-3 space-y-1.5" aria-label={t('البوالص التي تعذر تحديثها', 'Shipments that could not be updated')}>
            {run.failures.map((f) => (
              <li key={f.awb} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs" data-failed-awb={f.awb}>
                <Link to={`/shipment-tracking/${f.awb}`} className="font-mono font-extrabold text-indigo-700 dark:text-indigo-300 hover:underline" dir="ltr">{formatAwb(f.awb)}</Link>
                <span className="text-slate-600 dark:text-slate-300">{t(REASON[f.reason][0], REASON[f.reason][1])}</span>
                {f.error_code && <span className="text-[10px] font-mono text-slate-400" dir="ltr">{f.error_code}</span>}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

/** The Backend's automatic schedule, so nobody believes the page must stay open. */
export function AutoSweepNote({ status, lang = 'ar' }: { status: UpdateAllStatus | null; lang?: UpdateAllLang }) {
  const t = tr(lang);
  const auto = status?.auto;
  if (!auto) return null;
  return (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400" data-testid="auto-sweep-note" dir={lang === 'en' ? 'ltr' : 'rtl'}>
      <span className="inline-flex items-center gap-1.5"><Clock size={13} className="text-indigo-500" />
        {auto.enabled
          ? t(`التحديث التلقائي من DHL كل ${auto.interval_minutes} دقيقة لكل البوالص غير المسلّمة — حتى دون فتح الموقع`, `Automatic DHL update every ${auto.interval_minutes} minutes for every undelivered shipment — even with SHIPPEC closed`)
          : t('التحديث التلقائي من DHL متوقف على الخادم', 'Automatic DHL updates are switched off on the server')}
      </span>
      {auto.enabled && auto.last_cycle_at && <span className="tabular-nums">{t('آخر دورة:', 'Last run:')} {formatRiyadh(auto.last_cycle_at)}</span>}
      {auto.enabled && <span className="tabular-nums">{t('الدورة التالية:', 'Next run:')} {formatRiyadh(auto.next_slot_at, false)}</span>}
    </p>
  );
}
