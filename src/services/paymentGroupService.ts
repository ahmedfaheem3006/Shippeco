import { api, ApiError } from '../utils/apiClient';

/**
 * Combined (multi-invoice) Paymob payment links.
 *
 * The server is the only authority for what a link covers and how much it
 * asks for: the browser sends invoice ids, the server prices them from the
 * database (remaining balances), and `expected_total` is only echoed back so
 * the server can refuse with STALE_TOTAL when balances changed in between.
 */

export interface GroupInvoiceLine {
  invoice_id: number;
  invoice_number: string | null;
  total: string;
  paid_amount: string;
  remaining: string;
  remaining_cents: number;
  payment_status: number;
}

export interface OverlappingLink {
  link_id: number;
  reference: string | null;
  amount: string;
  created_at: string;
  invoice_ids: number[];
  paid_amount: string;
}

export interface GroupPreview {
  client_id: number;
  client_name: string;
  currency: string;
  invoices: GroupInvoiceLine[];
  count: number;
  total_cents: number;
  total: string;
  overlapping_links: OverlappingLink[];
}

export interface CreatedGroup extends GroupPreview {
  link_id: number;
  reference: string;
  status: 'pending';
  payment_url: string;
  expires_at: string;
  superseded_link_ids: number[];
}

export type GroupState = 'pending' | 'processing' | 'paid' | 'partially_paid' | 'review' | 'expired' | 'cancelled';

export interface GroupStatus {
  link_id: number;
  reference: string | null;
  kind: string | null;
  state: GroupState;
  status: string;
  amount: string;
  paid_amount: string;
  currency: string;
  client_id: number | null;
  client_name: string | null;
  payment_url: string | null;
  review_reason: string | null;
  created_at: string;
  paid_at: string | null;
  expires_at: string | null;
  last_failed_at: string | null;
  invoices: Array<{
    invoice_id: number;
    invoice_number: string | null;
    allocated: string;
    collected: string;
    remaining: string;
    payment_status: number;
    status: string | null;
  }>;
}

/** States after which the link can no longer change by itself. */
export const TERMINAL_GROUP_STATES: readonly GroupState[] = ['paid', 'review', 'expired', 'cancelled'];

/** Arabic text for the server's refusal codes (the server message is the fallback). */
const GROUP_ERROR_TEXT: Record<string, string> = {
  INVALID_INVOICE_IDS: 'اختيار الفواتير غير صالح.',
  DUPLICATE_INVOICE_IDS: 'تم اختيار نفس الفاتورة أكثر من مرة.',
  TOO_FEW_INVOICES: 'اختر فاتورتين على الأقل لإنشاء رابط مجمّع.',
  TOO_MANY_INVOICES: 'لا يمكن جمع أكثر من 50 فاتورة في رابط واحد.',
  CLIENT_NOT_FOUND: 'العميل غير موجود.',
  INVOICE_NOT_FOUND: 'إحدى الفواتير المختارة غير موجودة.',
  INVOICE_OTHER_CLIENT: 'إحدى الفواتير المختارة تخص عميلاً آخر.',
  INVOICE_NOT_PAYABLE: 'لا يمكن إضافة فواتير مدفوعة بالكامل أو مرتجعة إلى رابط الدفع.',
  CURRENCY_MISMATCH: 'لا يمكن جمع فواتير بعملات مختلفة في رابط واحد.',
  OVERLAPPING_LINKS: 'بعض الفواتير لديها روابط دفع سارية بالفعل.',
  STALE_TOTAL: 'تغيّرت أرصدة الفواتير منذ المعاينة — راجع المبلغ الجديد ثم أعد المحاولة.',
  FORBIDDEN: 'ليست لديك صلاحية إنشاء روابط الدفع.',
};

export function paymentGroupErrorText(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.code && GROUP_ERROR_TEXT[err.code]) return GROUP_ERROR_TEXT[err.code];
    if (err.status === 403) return GROUP_ERROR_TEXT.FORBIDDEN;
    return err.message || 'تعذّر تنفيذ العملية.';
  }
  return err instanceof Error && err.message ? err.message : 'تعذّر تنفيذ العملية.';
}

export function previewPaymentGroup(clientId: number, invoiceIds: number[]): Promise<GroupPreview> {
  return api.post<GroupPreview>('/paymob/payment-groups/preview', { client_id: clientId, invoice_ids: invoiceIds });
}

export function createPaymentGroup(input: {
  clientId: number;
  invoiceIds: number[];
  expectedTotal: string;
  supersede?: boolean;
}): Promise<CreatedGroup> {
  return api.post<CreatedGroup>('/paymob/payment-groups', {
    client_id: input.clientId,
    invoice_ids: input.invoiceIds,
    expected_total: input.expectedTotal,
    supersede: input.supersede === true,
  });
}

export function getPaymentGroupStatus(linkId: number): Promise<GroupStatus> {
  return api.get<GroupStatus>(`/paymob/payment-groups/${linkId}`);
}
