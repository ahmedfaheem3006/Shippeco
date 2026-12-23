export type UserRole = 'admin' | 'manager' | 'accountant' | 'employee' | 'viewer'

export type SessionUser = {
  id: number
  username: string
  name?: string
  role: UserRole
  status?: 'pending' | 'approved' | 'rejected'
  /** Effective permissions from the server (login / GET /auth/me). UI hints only. */
  permissions?: string[]
}

export type UserRecord = {
  id?: number
  username: string
  name: string
  password?: string
  role: UserRole
  status?: 'pending' | 'approved' | 'rejected'
}

export type InvoiceStatus = 'paid' | 'unpaid' | 'partial' | 'returned'

export type InvoiceItem = {
  type: string
  details?: string
  price: number
}

export type InvoiceReceiptStatus = 'pending' | 'approved' | 'rejected'

/** One bank-transfer-receipt image attached to an invoice — see
 *  Backend `invoice_transfer_receipts` table / GET|POST|DELETE
 *  /invoices/:id/transfer-receipts. */
export type InvoiceReceipt = {
  id: number
  invoice_id: number
  data_url: string
  mime_type?: string | null
  size_bytes?: number | null
  uploaded_by?: number | null
  uploaded_by_name?: string | null
  status?: InvoiceReceiptStatus
  reviewed_by?: number | null
  reviewed_by_name?: string | null
  reviewed_at?: string | null
  rejection_reason?: string | null
  created_at: string
}

export type InvoicePaymentRecord = {
  id: number
  invoice_id?: number
  amount: number | string
  payment_method?: string | null
  payment_date?: string | null
  reference?: string | null
  notes?: string | null
  status?: 'posted' | 'reversed' | 'reversal'
  reversal_of_payment_id?: number | null
  reversed_at?: string | null
  reversal_reason?: string | null
  created_at?: string
}

export type Invoice = {
  id: string
  client: string
  invoice_number?: string
  phone?: string
  client_email?: string
  awb?: string
  carrier?: string
  weight?: string | number
  date: string
  status: InvoiceStatus
  payment?: string
  payment_method?: string
  shipping_type?: string
  /** @deprecated single-receipt fields kept only so old cached/legacy data
   *  never breaks a defensive read — new code should use transferReceipts. */
  transferReceiptBase64?: string
  transfer_receipt_url?: string
  transferReceiptUrl?: string
  /** All bank-transfer receipt images for this invoice (fetched on demand
   *  via invoiceService.getTransferReceipts — not included in list/summary
   *  responses to avoid inlining many base64 images into list payloads). */
  transferReceipts?: InvoiceReceipt[]
  price: number
  total?: number
  paid_amount?: number
  remaining?: number
  partialPaid?: number
  partial_paid?: number
  dhlCost?: number
  dhl_cost?: number
  /** "القيمة بالتقرير اليومي" (ر.س) — null when not entered. Not used for profit. */
  daily_report_value?: number | null
  /** "الوزن بالتقرير اليومي" (كجم) — null when not entered. */
  daily_report_weight?: number | null
  items?: InvoiceItem[] | string
  itemType?: string
  details?: string
  notes?: string
  collection_category?: string

  // ═══ بيانات المرسل (Shipper) ═══
  shipperName?: string
  shipperPhone?: string
  shipperAddress?: string
  sender?: string
  sender_phone?: string
  sender_address?: string

  // ═══ بيانات المستلم (Receiver) ═══
  receiverName?: string
  receiverPhone?: string
  receiverAddress?: string
  receiverCountry?: string
  receiver?: string
  receiver_phone?: string
  receiver_address?: string
  receiver_country?: string

  // ═══ بيانات الشحنة المستخرجة من دفترة ═══
  dimensions?: string
  final_weight?: string
  shipperSameAsClient?: boolean

  // ═══ ربط دفترة ═══
  daftra_id?: string
  daftra_client_id?: string
  /** SHIPPEC customer (clients.id) — sent when the customer was picked by id (quick add). */
  client_id?: number

  // ═══ بيانات الإنشاء ═══
  created_by?: string
  created_at?: string

  // ═══ الباركود ═══
  codeType?: 'barcode' | 'qrcode'
  code_type?: 'barcode' | 'qrcode'

  // ═══ Paymob ═══
  paymentUrl?: string | null
  paymentRef?: string | null
  paymobOrderId?: string | number | null

  // ═══ WhatsApp Log ═══
  waLog?: Array<{ type: string; at: string; preview?: string }>

  // ═══ Timeline ═══
  timeline?: Array<{ type: string; at: string; meta?: Record<string, unknown> }>

  // ═══ حالة المسودة ═══
  isDraft?: boolean

  // ═══ تعيين الموظف ═══
  assigned_to?: number
  assigned_employee_name?: string

  // ═══ الربحية — على مستوى الشحنة (AWB) من الخادم ═══
  // profit_status / net_profit / margin_pct / markup_pct = نتيجة الشحنة كاملة
  // (كل فواتير نفس رقم الشحنة معًا)، ونفسها على كل فاتورة من فواتيرها.
  profit_status?: 'profit' | 'loss' | 'break_even' | 'no_cost' | 'returned'
  net_profit?: number | null
  margin_pct?: number | null
  markup_pct?: number | null
  /** الفاتورة منفردة (للمراجعة فقط — ليست نتيجة الربح/الخسارة) */
  invoice_profit_status?: 'profit' | 'loss' | 'break_even' | 'no_cost' | 'returned'
  invoice_net_profit?: number | null
  /** false = ظهرت لأنها من نفس شحنة فاتورة طابقت الفلتر */
  in_filter?: boolean
  shipment?: ShipmentProfit | null

  // ═══ سجل المدفوعات وعكس السداد ═══
  payments?: InvoicePaymentRecord[]
  confirm_reversal?: boolean
  reversal_reason?: string
  reject_receipts?: boolean
}

/** نتيجة شحنة (رقم شحنة + ناقل) — كل فواتيرها معًا. من الخادم فقط. */
export type ShipmentProfit = {
  unit_key: string
  key: string | null
  awb: string | null
  awb_state: 'ok' | 'missing' | 'malformed' | 'multiple'
  invoice_count: number
  active_invoice_count: number
  revenue: number
  cost: number
  cost_records: number
  repeated_cost: boolean
  net: number | null
  status: 'profit' | 'loss' | 'break_even' | 'no_cost' | 'returned'
  margin_pct: number | null
  markup_pct: number | null
  /** فقط في تفاصيل الفاتورة */
  invoices?: Array<{
    id: number
    invoice_number: string
    daftra_id: number | null
    invoice_date: string | null
    total: number
    dhl_cost: number
    payment_status: number
    invoice_net: number | null
  }>
}

export type PlatformSettings = {
  currency: 'PL' | 'APAY' | 'WEB' | 'APAY2' | string
  invoiceNote: string
  storeWA: string
}

export interface InvoiceTemplate {
  companyAr: string
  companyEn: string
  vat: string
  cr: string
  phone: string
  email: string
  address: string
  note: string
  logoDataUrl?: string
  templateStyle?: string
}

export type AuditEntryType =
  | 'login'
  | 'create'
  | 'update'
  | 'delete'
  | 'import'
  | 'export'
  | 'payment_link'
  | 'paid'
  | 'sync'

export type AuditEntry = {
  id: string
  type: AuditEntryType
  at: string
  user?: string
  note?: string
  meta?: Record<string, unknown>
}

export type PaymobLinkHistoryItem = {
  name: string
  phone: string
  amount: string
  description: string
  url: string
  order_id?: string | number
  date: string
}

// ═══ Sync Status Types ═══
export type SyncStatusResponse = {
  last_full_sync: string | null
  last_recent_sync: string | null
  last_cron_sync: { synced: number; details_fetched: number; at: string } | null
  total_invoices: number
  awb_stats: { with_awb: number; without_awb: number } | null
  by_status: Array<{ status: string; count: number; total: number; paid: number }>
}

// ═══ Daftra Extracted Data ═══
export type DaftraExtractedData = {
  daftra_id: string
  invoice_no: string
  client: string
  phone: string
  awb: string
  sender: string
  receiver: string
  weight: string
  final_weight: string
  dimensions: string
  carrier: string
  items: InvoiceItem[]
}

// ═══ Partial Client ═══
export type PartialClient = {
  client: string
  count: number
  total_amount: number
  paid_amount: number
  remaining_amount: number
}

// ═══ Paymob Link (from DB) ═══
export type PaymobLink = {
  id: number
  invoice_id?: number | null
  client_name: string
  client_phone: string
  amount: number | string
  description?: string
  payment_url: string
  payment_url_full?: string
  client_secret?: string
  paymob_order_id?: string
  integration_type?: string
  status: 'pending' | 'paid' | 'expired'
  paid_at?: string | null
  created_by?: number
  created_at: string
}

export type PaymobLinkDetails = PaymobLink & {
  paid_amount?: number | string
  currency?: string
  review_reason?: string | null
  invoice_ids?: number[] | string | null
  invoices: {
    id: number
    invoice_number: string | null
    client_name: string | null
    total: number | string
    paid_amount: number | string
    remaining: number | string
    payment_status: number
  }[]
  missing_invoice_ids: number[]
  attempts: {
    id: number; paymob_order_id: string; status: string; check_attempts: number; last_checked_at: string | null; created_at: string
    /** Receipt address the payer confirmed for this checkout (null for checkouts before that field). */
    payer_email?: string | null; payer_phone?: string | null; create_error?: string | null
  }[]
  transactions: {
    paymob_transaction_id: string
    paymob_order_id: string | null
    attempt_id?: number | null
    integration_id?: string | null
    status: string
    amount_cents: number | string | null
    currency: string | null
    applied: boolean
    applied_amount_cents: number | string
    unapplied_amount_cents: number | string
    needs_review: boolean
    review_reason: string | null
    source: string
    first_seen_at: string
  }[]
}

export type PaymobStats = {
  total: number
  paid_count: number
  pending_count: number
  paid_total: number | string
  pending_total: number | string
}

