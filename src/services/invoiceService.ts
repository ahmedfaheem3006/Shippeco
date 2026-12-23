import { unifiedService } from './unifiedService';
import { readDailyDecimal } from '../utils/dailyReport';
import type { InvoiceProfitSummary } from '../utils/invoiceProfit';
import type { Invoice, InvoiceReceipt } from '../utils/models';
import type { InvoiceCopyTemplate } from '../utils/invoiceWizard';

export const invoiceService = {

  async getInvoices(params: any = {}): Promise<Invoice[]> {
    const allInvoices: Invoice[] = [];
    let page = 1;
    const limit = 100;
    const MAX_PAGES = 200;

    while (page <= MAX_PAGES) {
      const qp = new URLSearchParams();
      qp.set('page', String(page));
      qp.set('limit', String(limit));
      if (params.status) qp.set('payment_status', params.status);
      if (params.search) qp.set('search', params.search);

      const { api } = await import('../utils/apiClient');

      let result: any;
      try {
        result = await api.get(`/invoices?${qp.toString()}`);
      } catch (err: any) {
        if (err.message?.includes('Too many') || err.message?.includes('429')) {
          console.warn(`[getInvoices] Rate limited at page ${page}, waiting 3s...`);
          await new Promise(r => setTimeout(r, 3000));
          try {
            result = await api.get(`/invoices?${qp.toString()}`);
          } catch {
            console.error(`[getInvoices] Retry failed at page ${page}, stopping.`);
            break;
          }
        } else {
          console.error(`[getInvoices] Error at page ${page}:`, err);
          break;
        }
      }

      let list: any[] = [];
      let totalPages = 1;

      if (result?.success && Array.isArray(result.data)) {
        list = result.data;
        const meta = result.pagination || result.meta;
        totalPages = meta?.totalPages || meta?.pages || 1;
      } else if (Array.isArray(result)) {
        list = result;
        totalPages = 1;
      } else if (result?.data && Array.isArray(result.data)) {
        list = result.data;
        const meta = result.pagination || result.meta;
        totalPages = meta?.totalPages || meta?.pages || 1;
      }

      if (list.length > 0) {
        allInvoices.push(...list.map((item: any) => mapRailwayToCloudflare(item)));
      }

      console.log(`[getInvoices] Page ${page}/${totalPages} — got ${list.length}, total: ${allInvoices.length}`);

      if (page >= totalPages || list.length === 0 || list.length < limit) {
        break;
      }

      await new Promise(r => setTimeout(r, 100));
      page++;
    }

    console.log(`[getInvoices] ✅ Done — Total: ${allInvoices.length} invoices`);
    return allInvoices;
  },

  /**
   * strict: match the primary key only (no invoice_number/daftra_id fallback)
   *         — used when opening an invoice by a stored id (notifications).
   * fresh:  bypass the 30s response cache (payment just recorded).
   */
  async getInvoice(id: string, opts: { strict?: boolean; fresh?: boolean } = {}): Promise<Invoice> {
    const endpoint = `/invoices/${encodeURIComponent(id)}${opts.strict ? '?strict=1' : ''}`;
    if (opts.fresh) unifiedService.invalidateCache(endpoint);
    const result = await unifiedService.get<any>(endpoint);
    const raw = result?.data !== undefined && result?.success ? result.data : result;
    return mapRailwayToCloudflare(raw);
  },

  async getInvoicesLight(params: any = {}): Promise<{
    invoices: Invoice[];
    /** total = invoices; pages are counted in shipments (shipments = distinct AWBs) */
    pagination: { page: number; limit: number; total: number; pages: number; shipments?: number };
    summary?: InvoiceProfitSummary;
  }> {
    const qp = new URLSearchParams();
    if (params.page) qp.set('page', String(params.page));
    if (params.limit) qp.set('limit', String(params.limit));
    else qp.set('limit', '50');
    if (params.status && params.status !== 'all')
      qp.set('status', params.status);
    if (params.search) qp.set('search', params.search);
    if (params.date_from) qp.set('date_from', params.date_from);
    if (params.date_to) qp.set('date_to', params.date_to);
    if (params.sort_by) qp.set('sort_by', params.sort_by);
    if (params.sort_dir) qp.set('sort_dir', params.sort_dir);
    if (params.carrier) qp.set('carrier', params.carrier);
    if (params.payment_method) qp.set('payment_method', params.payment_method);
    if (params.profit) qp.set('profit', params.profit);
    if (params.min_profit) qp.set('min_profit', String(params.min_profit));
    if (params.min_loss) qp.set('min_loss', String(params.min_loss));
    if (params.include_summary) qp.set('include_summary', '1');

    const result = await unifiedService.get<any>(
      `/invoices/light?${qp.toString()}`
    );

    const invoices = (result.invoices || result.data || []).map(
      (inv: any) => mapRailwayToCloudflare(inv)
    );

    return {
      invoices,
      pagination: result.pagination || { page: 1, limit: 50, total: 0, pages: 1 },
      summary: result.summary,
    };
  },

  async getMonthlySummary(month?: string): Promise<any> {
    const qp = month ? `?month=${encodeURIComponent(month)}` : '';
    const result: any = await unifiedService.get(`/invoices/summary${qp}`);
    return result;
  },

  async getAllTimeSummary(): Promise<any> {
    const result: any = await unifiedService.get('/invoices/summary/all');
    return result;
  },

  async getInvoiceByDaftraId(daftraId: string): Promise<Invoice> {
    const result = await unifiedService.get<any>(
      `/invoices/by-daftra/${daftraId}`
    );
    const raw = result?.data !== undefined && result?.success ? result.data : result;
    return mapRailwayToCloudflare(raw);
  },

  async createInvoice(invoice: Partial<Invoice>): Promise<Invoice> {
    const railwayPayload = mapToRailway(invoice);
    const result: any = await unifiedService.post<Invoice>(
      '/invoices',
      railwayPayload
    );
    return mapRailwayToCloudflare(result);
  },

  async updateInvoice(id: string, invoice: Partial<Invoice>): Promise<Invoice> {
    const railwayPayload = mapToRailway(invoice);
    const result: any = await unifiedService.put<Invoice>(
      `/invoices/${id}`,
      railwayPayload
    );
    const raw = result?.data !== undefined && result?.success ? result.data : result;
    return mapRailwayToCloudflare(raw);
  },

  async reversePayment(
    id: string | number,
    opts: { reason?: string; reject_receipts?: boolean; confirm_reversal?: boolean } = {}
  ): Promise<{
    invoice: Invoice;
    reversedPaymentsCount: number;
    rejectedReceiptsCount: number;
    alreadyUnpaid: boolean;
  }> {
    const result = await unifiedService.post<Record<string, unknown>>(`/invoices/${encodeURIComponent(String(id))}/reverse-payment`, {
      reason: opts.reason,
      reject_receipts: opts.reject_receipts ?? true,
      confirm_reversal: opts.confirm_reversal ?? true,
    });
    const errObj = result?.error as { message?: string } | undefined;
    if (errObj) {
      throw new Error(errObj.message || String(result?.message || '') || 'فشل عكس السداد');
    }
    const payload = (result?.data !== undefined && result?.success ? result.data : result) as Record<string, unknown>;
    return {
      invoice: mapRailwayToCloudflare(payload.invoice),
      reversedPaymentsCount: Number(payload.reversedPaymentsCount || 0),
      rejectedReceiptsCount: Number(payload.rejectedReceiptsCount || 0),
      alreadyUnpaid: Boolean(payload.alreadyUnpaid),
    };
  },

  async rejectTransferReceipt(
    invoiceId: string | number,
    receiptId: number,
    reason?: string
  ): Promise<InvoiceReceipt> {
    const result = await unifiedService.post<Record<string, unknown>>(
      `/invoices/${encodeURIComponent(String(invoiceId))}/transfer-receipts/${receiptId}/reject`,
      { reason }
    );
    const errObj = result?.error as { message?: string } | undefined;
    if (errObj) {
      throw new Error(errObj.message || String(result?.message || '') || 'فشل رفض الإيصال');
    }
    return (result?.success ? result.data : result) as InvoiceReceipt;
  },

  async deleteInvoice(id: string): Promise<any> {
    return unifiedService.delete<any>(`/invoices/${id}`);
  },

  async syncRecent(): Promise<any> {
    const result: any = await unifiedService.get('/sync/recent');
    return result;
  },

  async syncAll(pages?: number): Promise<any> {
    const result: any = await unifiedService.post('/sync/from-daftra', {
      pages,
      status: '',
    });
    return result;
  },

  async getSyncStatus(): Promise<any> {
    const result: any = await unifiedService.get('/sync/status');
    return result;
  },

  async enrichMissing(limit?: number): Promise<any> {
    const result: any = await unifiedService.post('/sync/enrich', { limit });
    return result;
  },

  async addItem(invoiceId: string, item: {
    description: string;
    quantity: number;
    unit_price: number;
    total: number;
  }): Promise<any> {
    const result = await unifiedService.post<any>(
      `/invoices/${invoiceId}/items`,
      item
    );
    return result;
  },

  async getDashboardData(period?: 'today' | 'week' | 'month' | 'year' | 'all'): Promise<any> {
    const qp = period && period !== 'all' ? `?period=${period}` : '';
    const result: any = await unifiedService.get(`/invoices/dashboard-data${qp}`);
    if (result?.success && result?.data) return result.data;
    if (result?.data) return result.data;
    return result;
  },
  
  async assignInvoice(id: string, employeeId: number | null): Promise<any> {
    const { api } = await import('../utils/apiClient');
    const result = await api.post(`/invoices/${id}/assign`, { employeeId });
    return result;
  },

  /** «نسخ الفاتورة»: the reusable data of an invoice for a NEW invoice (never cached). */
  async getDuplicateTemplate(invoiceId: string | number): Promise<InvoiceCopyTemplate> {
    const { api } = await import('../utils/apiClient');
    return api.get<InvoiceCopyTemplate>(`/invoices/${encodeURIComponent(String(invoiceId))}/duplicate-template`);
  },

  async getTransferReceipts(invoiceId: string | number): Promise<InvoiceReceipt[]> {
    const result = await unifiedService.get<any>(`/invoices/${invoiceId}/transfer-receipts`);
    const list = result?.success ? result.data : result;
    return Array.isArray(list) ? list : [];
  },

  /** Uploads one or more receipt files, ADDED to whatever's already saved
   *  for this invoice (never replaces the existing list). Throws on any
   *  failure — callers must not treat a thrown error as a partial success. */
  async uploadTransferReceipts(invoiceId: string | number, files: File[]): Promise<InvoiceReceipt[]> {
    const { api } = await import('../utils/apiClient');
    const formData = new FormData();
    files.forEach((file) => formData.append('files', file));
    const result = await api.postFormData<any>(`/invoices/${invoiceId}/transfer-receipts`, formData);
    if (result?.error) {
      throw new Error(result.error.message || result.message || 'فشل رفع المرفقات');
    }
    const list = result?.success ? result.data : result;
    return Array.isArray(list) ? list : [];
  },

  async deleteTransferReceipt(invoiceId: string | number, receiptId: number): Promise<void> {
    const result = await unifiedService.delete<any>(`/invoices/${invoiceId}/transfer-receipts/${receiptId}`);
    if (result?.error) {
      throw new Error(result.error.message || result.message || 'فشل حذف المرفق');
    }
  },
};

// ══════════════════════════════════════════════
// MAPPERS
// ══════════════════════════════════════════════

function partyValue(v: unknown): string | undefined {
  const t = typeof v === 'string' ? v.trim() : ''
  return t || undefined
}

function mapToRailway(inv: Partial<Invoice>): any {
  const i = inv as any;
  return {
    client_name: i.client || i.client_name,
    client_id: i.daftra_client_id || i.client_id,
    phone: i.phone,
    awb: i.awb,
    carrier: i.carrier,
    total: i.price || i.total,
    dhl_cost: i.dhl_cost || i.dhlCost || 0,
    status: i.status,
    paid_amount: i.status === 'unpaid' || i.status === 'returned'
      ? 0
      : Number(i.partialPaid || i.partial_paid || i.paid_amount || 0),
    invoice_date: normalizeDate(i.date || i.invoice_date),
    items: Array.isArray(i.items)
      ? i.items.map((it: any) => ({
          description: it.details ? `${it.type} - ${it.details}` : it.type || it.description || 'بند',
          quantity: 1,
          unit_price: Number(it.price || it.total || it.unit_price || 0),
          total: Number(it.price || it.total || it.unit_price || 0),
        }))
      : undefined,
    notes: i.notes,
    details: i.details,
    // «بيانات المرسل (Shipper)» as structured fields (the customs declaration reads
    // them). Sent only when the form has a value: undefined = leave as saved.
    sender: partyValue(i.shipperName) ?? partyValue(i.sender),
    sender_phone: partyValue(i.shipperPhone) ?? partyValue(i.sender_phone),
    sender_address: partyValue(i.shipperAddress) ?? partyValue(i.sender_address),
    shipping_type: i.shippingType || i.shipping_type,
    dimensions: i.dimensions,
    weight: i.weight,
    final_weight: i.final_weight,
    code_type: i.codeType || i.code_type,
    payment_method: i.payment_method || i.payment || null,
    // Sent only when the form carries them (undefined = leave as is, null = clear).
    daily_report_value: i.daily_report_value,
    daily_report_weight: i.daily_report_weight,
    ...(i.confirm_reversal !== undefined ? { confirm_reversal: i.confirm_reversal } : {}),
    ...(i.reversal_reason !== undefined ? { reversal_reason: i.reversal_reason } : {}),
    ...(i.reject_receipts !== undefined ? { reject_receipts: i.reject_receipts } : {}),
  };
}

/**
 * Normalize any date input to yyyy-mm-dd format.
 * Strips time and timezone to prevent day-shift issues.
 */
function normalizeDate(raw: any): string {
  if (!raw) return '';
  const s = String(raw).trim();
  if (!s) return '';

  // Already yyyy-mm-dd
  const dateOnly = s.match(/^(\d{4}-\d{2}-\d{2})/);
  if (dateOnly) return dateOnly[1];

  // Try parsing as Date
  const d = new Date(s);
  if (isNaN(d.getTime())) return s;

  // Extract date parts in LOCAL timezone (not UTC) to prevent day shift
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function mapRailwayToCloudflare(result: any): Invoice {
  if (!result) return {} as Invoice;

  const paymentStatus = result.payment_status !== undefined ? Number(result.payment_status) : undefined;
  const status = mapPaymentStatusToString(paymentStatus, result.status);

  const price = parseFloat(result.total || result.price || 0) || 0;
  const paidAmount = parseFloat(result.paid_amount || result.partial_paid || 0) || 0;
  const remaining = parseFloat(result.remaining || 0) || Math.max(0, price - paidAmount);

  // Normalize date — always store as yyyy-mm-dd to prevent timezone issues
  const rawDate = result.invoice_date || result.date || '';
  const normalizedDate = normalizeDate(rawDate);

  return {
    ...result,
    id: String(result.id),
    daftra_id: result.daftra_id ? String(result.daftra_id) : undefined,
    price,
    client: result.client_name || result.client || '',
    phone: result.phone || result.client_phone || '',
    date: normalizedDate,
    awb: result.awb || '',
    carrier: result.carrier || '',
    details: result.details || '',
    invoice_number: result.invoice_number || '',
    dhlCost: parseFloat(result.dhl_cost || result.dhlCost || 0) || 0,
    dhl_cost: parseFloat(result.dhl_cost || result.dhlCost || 0) || 0,
    partial_paid: paidAmount,
    partialPaid: paidAmount,
    remaining,
    sender: result.sender || '',
    receiver: result.receiver || '',
    sender_phone: result.sender_phone || '',
    receiver_phone: result.receiver_phone || '',
    sender_address: result.sender_address || '',
    receiver_address: result.receiver_address || '',
    receiver_country: result.receiver_country || '',
    weight: result.weight || '',
    final_weight: result.final_weight || '',
    dimensions: result.dimensions || '',
    status,
    isDraft: false,
    assigned_to: result.assigned_to,
    assigned_employee_name: result.assigned_employee_name,
    payment_method: result.payment_method || '',
    payment: result.payment_method || result.payment || '',
    daily_report_value: readDailyDecimal(result.daily_report_value),
    daily_report_weight: readDailyDecimal(result.daily_report_weight),
  } as Invoice;
}

function mapPaymentStatusToString(
  paymentStatus: number | undefined,
  fallbackStatus?: string
): string {
  if (paymentStatus !== undefined && paymentStatus !== null) {
    switch (paymentStatus) {
      case 0: return 'unpaid';
      case 1: return 'partial';
      case 2: return 'paid';
      case 3: return 'returned';
    }
  }
  if (
    fallbackStatus &&
    typeof fallbackStatus === 'string' &&
    ['paid', 'unpaid', 'partial', 'returned'].includes(fallbackStatus)
  ) {
    return fallbackStatus;
  }
  return 'unpaid';
}