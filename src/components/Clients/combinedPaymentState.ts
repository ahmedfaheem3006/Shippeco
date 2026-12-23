import { describeReviewReason } from '../../utils/paymobReview'
import type { GroupStatus } from '../../services/paymentGroupService'

/** Formatting + status wording for the combined payment dialog (kept apart so the dialog file only exports components). */
export const sar = (v: number | string | null | undefined) =>
  `${Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ر.س`
export const when = (d: string | null | undefined) => {
  if (!d) return '—'
  try {
    return new Date(d).toLocaleString('ar-SA', { timeZone: 'Asia/Riyadh', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
  } catch {
    return d
  }
}

export type View = { tone: 'wait' | 'busy' | 'ok' | 'warn' | 'bad'; title: string; hint?: string }

export function describeGroupState(s: GroupStatus | null): View {
  if (!s) return { tone: 'wait', title: 'بانتظار الدفع', hint: 'أرسل الرابط للعميل — ستتحدّث الحالة تلقائياً عند الدفع.' }
  switch (s.state) {
    case 'processing':
      return { tone: 'busy', title: 'جاري معالجة الدفع', hint: 'بدأ العميل الدفع وننتظر تأكيد Paymob.' }
    case 'paid':
      return { tone: 'ok', title: 'تم تأكيد الدفع', hint: `تم تحصيل ${sar(s.paid_amount)} بتأكيد Paymob الموقّع.` }
    case 'partially_paid':
      return { tone: 'warn', title: 'تم تحصيل جزء من المبلغ', hint: `المحصّل ${sar(s.paid_amount)} من ${sar(s.amount)}.` }
    case 'review':
      return {
        tone: 'warn',
        title: 'الدفع يحتاج تسوية',
        hint: describeReviewReason(s.review_reason) || 'تم استلام المبلغ لكنه يحتاج مراجعة من المحاسب قبل توزيعه.',
      }
    case 'expired':
      return { tone: 'bad', title: 'انتهت صلاحية الرابط', hint: 'لا يمكن الدفع به — أنشئ رابطاً جديداً بالأرصدة الحالية.' }
    case 'cancelled':
      return { tone: 'bad', title: 'تم إلغاء الرابط', hint: 'استُبدل برابط أحدث أو أُلغي يدوياً.' }
    default:
      return s.last_failed_at
        ? { tone: 'bad', title: 'فشلت آخر محاولة دفع', hint: `رُفضت العملية (${when(s.last_failed_at)}). الرابط ما زال صالحاً ويمكن للعميل المحاولة مرة أخرى.` }
        : { tone: 'wait', title: 'بانتظار الدفع', hint: 'أرسل الرابط للعميل — ستتحدّث الحالة تلقائياً عند الدفع.' }
  }
}
