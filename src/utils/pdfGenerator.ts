// ═══════════════════════════════════════════════════════════
// src/utils/pdfGenerator.ts — Multi-theme + PDF WhatsApp share
// ═══════════════════════════════════════════════════════════
import type { Invoice, InvoiceTemplate } from './models'
import { env } from './env'
import {
  formatCurrency,
  toEnglishDigits,
  computeInvoiceTotal,
  getTemplateStyle,
  normalizeInvoiceTemplate,
} from './invoiceTemplate'
import { loadPdfExportLibs } from './loadPdfExportLibs'

function escapeHtml(str: string): string {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function safe(val: any): string {
  if (val === undefined || val === null) return ''
  return toEnglishDigits(val)
}

function formatDate(raw: string | undefined | null): string {
  if (!raw) return ''
  try {
    const d = new Date(raw)
    if (isNaN(d.getTime())) return safe(String(raw).slice(0, 10))
    return `${safe(String(d.getDate()).padStart(2, '0'))}/${safe(String(d.getMonth() + 1).padStart(2, '0'))}/${safe(String(d.getFullYear()))}`
  } catch {
    return safe(String(raw).slice(0, 10))
  }
}

function buildDesc(inv: Record<string, any>): string {
  const parts: string[] = []
  if (inv.awb) parts.push('رقم البوليصة: ' + safe(inv.awb))
  if (inv.invoice_number) parts.push('رقم الفاتورة: ' + safe(inv.invoice_number))
  if (inv.weight) parts.push('وزن المحاسبة: ' + safe(inv.weight) + ' كيلو')
  if (inv.dimensions) parts.push('أبعاد الشحنة: ' + safe(inv.dimensions))
  if (inv.final_weight) parts.push('الوزن الفعلي: ' + safe(inv.final_weight) + ' كيلو')
  if (inv.details) parts.push('\nتفاصيل إضافية:\n' + inv.details)
  else if (inv.notes) parts.push('\nملاحظات:\n' + inv.notes)
  return parts.join('\n')
}

// ═══════════════════════════════════════════════════════════
// THEME-BASED HTML GENERATION
// ═══════════════════════════════════════════════════════════

import { SHIPPEC_LOGO_BASE64 } from './shippecLogoBase64'

function generateShippecTheme(inv: Invoice, tmpl: InvoiceTemplate, items: any[], total: number, paid: number, remaining: number): string {
  const desc = buildDesc(inv)
  const logoSrc = tmpl.logoDataUrl || SHIPPEC_LOGO_BASE64

  return `
    <div class="top-bar" style="background:#2563eb;height:6px;width:100%"></div>
    <div style="display:flex;justify-content:space-between;align-items:flex-start;padding:24px 32px 18px;border-bottom:2px solid #e5e7eb">
      <div><div style="font-size:36px;font-weight:900;color:#111;line-height:1">فاتورة</div></div>
      <div style="text-align:left;display:flex;flex-direction:column;align-items:flex-end;gap:4px">
        <img src="${logoSrc}" style="height:95px;max-width:300px;width:auto;object-fit:contain;margin-bottom:6px;display:block" alt="شيب بيك" />
        <div style="font-size:11px;color:#333;text-align:right;line-height:1.5">
          <div style="font-weight:800;font-size:12px;color:#111">${escapeHtml(tmpl.companyAr || 'شيب بيك - مؤسسة نور. خ. م. آل دهنيم')}</div>
          ${tmpl.cr ? `<div>س.ج ${safe(tmpl.cr)}</div>` : ''}
          ${tmpl.address ? `<div>${escapeHtml(tmpl.address)}</div>` : ''}
          ${tmpl.phone ? `<div class="en">${safe(tmpl.phone)}</div>` : ''}
          ${tmpl.email ? `<div><a href="mailto:${tmpl.email}" style="color:#2563eb;text-decoration:none">${tmpl.email}</a></div>` : ''}
        </div>
      </div>
    </div>
    ${generateCommonBody(inv, tmpl, items, total, paid, remaining, desc, '#2563eb')}
    ${generateFooter(tmpl)}
    ${generateReceiptHtml(inv)}
  `
}

function generateClassicTheme(inv: Invoice, tmpl: InvoiceTemplate, items: any[], total: number, paid: number, remaining: number): string {
  const desc = buildDesc(inv)
  const logoSrc = tmpl.logoDataUrl || SHIPPEC_LOGO_BASE64

  return `
    <div style="background:#1e293b;height:6px;width:100%"></div>
    <div style="display:flex;justify-content:space-between;align-items:flex-start;padding:24px 32px 18px;border-bottom:3px solid #1e293b">
      <div>
        <div style="font-size:32px;font-weight:900;color:#1e293b">فاتورة</div>
        <div class="en" style="font-size:12px;color:#64748b;font-weight:600">${escapeHtml(tmpl.companyEn || '')}</div>
      </div>
      <div style="text-align:left;display:flex;flex-direction:column;align-items:flex-end;gap:4px">
        <img src="${logoSrc}" style="height:90px;max-width:280px;width:auto;object-fit:contain;margin-bottom:4px;display:block" alt="شيب بيك" />
        <div style="font-size:11px;color:#444;text-align:right;line-height:1.5">
          <div style="font-weight:800;font-size:13px;color:#1e293b">${escapeHtml(tmpl.companyAr || '')}</div>
          ${tmpl.vat ? `<div class="en" style="font-size:11px"><span style="color:#94a3b8">VAT:</span> ${safe(tmpl.vat)}</div>` : ''}
          ${tmpl.cr ? `<div class="en" style="font-size:11px"><span style="color:#94a3b8">CR:</span> ${safe(tmpl.cr)}</div>` : ''}
          ${tmpl.phone ? `<div class="en">${safe(tmpl.phone)}</div>` : ''}
          ${tmpl.email ? `<div style="color:#1e293b">${tmpl.email}</div>` : ''}
        </div>
      </div>
    </div>
    ${generateCommonBody(inv, tmpl, items, total, paid, remaining, desc, '#1e293b')}
    ${generateFooter(tmpl)}
    ${generateReceiptHtml(inv)}
  `
}

function generateModernTheme(inv: Invoice, tmpl: InvoiceTemplate, items: any[], total: number, paid: number, remaining: number): string {
  const desc = buildDesc(inv)
  const logoSrc = tmpl.logoDataUrl || SHIPPEC_LOGO_BASE64

  return `
    <div style="background:linear-gradient(to right,#4f46e5,#7c3aed);height:8px;width:100%"></div>
    <div style="display:flex;justify-content:space-between;align-items:flex-start;padding:24px 32px 20px;border-bottom:2px solid #e0e7ff">
      <div>
        <div style="font-size:32px;font-weight:900;background:linear-gradient(to right,#4f46e5,#7c3aed);-webkit-background-clip:text;-webkit-text-fill-color:transparent">فاتورة</div>
        <div class="en" style="font-size:11px;color:#6366f1;font-weight:700;letter-spacing:2px;text-transform:uppercase">INVOICE</div>
      </div>
      <div style="text-align:left;display:flex;flex-direction:column;align-items:flex-end;gap:6px">
        <img src="${logoSrc}" style="height:90px;max-width:280px;width:auto;object-fit:contain;margin-bottom:4px;display:block" alt="شيب بيك" />
        <div style="font-size:11px;color:#444;text-align:right;line-height:1.6">
          <div style="font-weight:800;font-size:13px;color:#4f46e5">${escapeHtml(tmpl.companyAr || '')}</div>
          ${tmpl.phone ? `<div class="en">${safe(tmpl.phone)}</div>` : ''}
          ${tmpl.email ? `<div style="color:#6366f1">${tmpl.email}</div>` : ''}
        </div>
      </div>
    </div>
    ${generateCommonBody(inv, tmpl, items, total, paid, remaining, desc, '#4f46e5')}
    ${generateFooter(tmpl)}
    ${generateReceiptHtml(inv)}
  `
}

function generateMinimalTheme(inv: Invoice, tmpl: InvoiceTemplate, items: any[], total: number, paid: number, remaining: number): string {
  const desc = buildDesc(inv)
  const logoSrc = tmpl.logoDataUrl || SHIPPEC_LOGO_BASE64

  return `
    <div style="background:#111827;height:3px;width:100%"></div>
    <div style="display:flex;justify-content:space-between;align-items:center;padding:28px 32px;border-bottom:1px solid #e5e7eb">
      <div style="font-size:28px;font-weight:900;color:#111827;letter-spacing:-0.5px">فاتورة</div>
      <div style="text-align:left;display:flex;flex-direction:column;align-items:flex-end;gap:4px">
        <img src="${logoSrc}" style="height:85px;max-width:260px;width:auto;object-fit:contain;margin-bottom:4px;display:block" alt="شيب بيك" />
        <div style="font-size:11px;color:#6b7280;line-height:1.6;text-align:right">
          <div style="font-weight:800;color:#111827">${escapeHtml(tmpl.companyAr || '')}</div>
          ${tmpl.phone ? `<div class="en">${safe(tmpl.phone)}</div>` : ''}
          ${tmpl.email ? `<div>${tmpl.email}</div>` : ''}
        </div>
      </div>
    </div>
    ${generateCommonBody(inv, tmpl, items, total, paid, remaining, desc, '#111827')}
    ${generateFooter(tmpl)}
    ${generateReceiptHtml(inv)}
  `
}

// ═══ Shared body section (used by all themes) ═══
function generateCommonBody(inv: Invoice, _tmpl: InvoiceTemplate, items: any[], total: number, paid: number, remaining: number, desc: string, _accentColor: string): string {
  const receiverName = inv.receiver || inv.client || ''
  const receiverPhone = safe(inv.receiver_phone || inv.phone || '')
  const receiverAddress = inv.receiver_address || ''
  const receiverCountry = inv.receiver_country || ''

  const itemsRows = items.map((it: any, idx: number) => {
    const itemDesc = idx === 0
      ? [it.details, desc].filter(Boolean).join('\n\n')
      : it.details || ''
    return `
    <tr style="border-bottom:1px solid #d1d5db">
      <td style="border:1px solid #d1d5db;padding:10px 8px;text-align:right;font-weight:700;color:#1e293b;font-size:12px;vertical-align:top;width:18%">${escapeHtml(it.type)}</td>
      <td style="border:1px solid #d1d5db;padding:10px 8px;text-align:right;font-size:12px;color:#555;vertical-align:top;width:40%;white-space:pre-line;line-height:1.7">${escapeHtml(itemDesc)}</td>
      <td style="border:1px solid #d1d5db;padding:10px 8px;text-align:center;font-size:12px;width:10%">1</td>
      <td style="border:1px solid #d1d5db;padding:10px 8px;text-align:center;font-size:12px;font-family:'Segoe UI',sans-serif;direction:ltr;width:16%">${formatCurrency(it.price)}</td>
      <td style="border:1px solid #d1d5db;padding:10px 8px;text-align:center;font-size:12px;font-weight:700;font-family:'Segoe UI',sans-serif;direction:ltr;width:16%">${formatCurrency(it.price)}</td>
    </tr>
  `}).join('')

  return `
    <div style="display:flex;justify-content:space-between;padding:16px 28px;gap:20px">
      <div style="flex:1">
        <div style="font-weight:800;font-size:14px;color:#111;margin-bottom:6px">فاتورة إلى:</div>
        <div style="font-weight:700;font-size:14px;color:#333">${escapeHtml(receiverName)}</div>
        ${receiverPhone ? `<div class="en" style="font-size:12px;color:#555">${receiverPhone}</div>` : ''}
        ${receiverAddress ? `<div style="font-size:12px;color:#555">${escapeHtml(receiverAddress)}</div>` : ''}
        ${receiverCountry ? `<div style="font-size:12px;color:#555">${escapeHtml(receiverCountry)}</div>` : ''}
      </div>
      <div style="text-align:left;font-size:12px;min-width:240px">
        <table style="border-collapse:collapse;width:100%">
          <tr><td style="padding:3px 8px;font-weight:700;color:#555;text-align:right;white-space:nowrap">رقم الفاتورة</td><td class="en" style="padding:3px 8px;font-weight:800;color:#111;text-align:left;direction:ltr">${safe(inv.invoice_number || inv.id)}</td></tr>
          <tr><td style="padding:3px 8px;font-weight:700;color:#555;text-align:right;white-space:nowrap">تاريخ الفاتورة</td><td class="en" style="padding:3px 8px;font-weight:800;color:#111;text-align:left;direction:ltr">${formatDate(inv.date)}</td></tr>
          ${inv.awb ? `<tr><td style="padding:3px 8px;font-weight:700;color:#555;text-align:right;white-space:nowrap">رقم بوليصة الشحن</td><td class="en" style="padding:3px 8px;font-weight:800;color:#111;text-align:left;direction:ltr">${safe(inv.awb)}</td></tr>` : ''}
        </table>
      </div>
    </div>

    <table style="width:calc(100% - 56px);margin:0 28px;border-collapse:collapse;border:1px solid #d1d5db">
      <thead>
        <tr style="background:#f3f4f6">
          <th style="border:1px solid #d1d5db;padding:8px 10px;font-weight:800;font-size:12px;color:#333;text-align:center">البند</th>
          <th style="border:1px solid #d1d5db;padding:8px 10px;font-weight:800;font-size:12px;color:#333;text-align:center">الوصف</th>
          <th style="border:1px solid #d1d5db;padding:8px 10px;font-weight:800;font-size:12px;color:#333;text-align:center">الكمية</th>
          <th style="border:1px solid #d1d5db;padding:8px 10px;font-weight:800;font-size:12px;color:#333;text-align:center">سعر الوحدة</th>
          <th style="border:1px solid #d1d5db;padding:8px 10px;font-weight:800;font-size:12px;color:#333;text-align:center">الإجمالي</th>
        </tr>
      </thead>
      <tbody>${itemsRows}</tbody>
      <tfoot>
        <tr style="background:#f9fafb">
          <td colspan="4" style="border:1px solid #d1d5db;padding:8px 10px;text-align:left;font-weight:800;font-size:13px">الإجمالي</td>
          <td style="border:1px solid #d1d5db;padding:8px 10px;text-align:center;font-weight:900;font-family:'Segoe UI',sans-serif;direction:ltr;font-size:13px">${formatCurrency(total)}</td>
        </tr>
      </tfoot>
    </table>

    <div style="padding:16px 28px">
      <table style="border-collapse:collapse;min-width:280px">
        <tr>
          <td style="padding:6px 12px;font-weight:800;color:#333;font-size:13px;background:#fef3c7;border-bottom:1px solid #e5e7eb">الإجمالي</td>
          <td class="en" style="padding:6px 12px;font-weight:900;color:#111;font-size:13px;text-align:left;direction:ltr;background:#fef3c7;border-bottom:1px solid #e5e7eb;min-width:100px">${formatCurrency(total)} ﷼</td>
        </tr>
        <tr>
          <td style="padding:6px 12px;font-weight:800;color:#555;font-size:13px;border-bottom:1px solid #e5e7eb">مدفوع</td>
          <td class="en" style="padding:6px 12px;font-weight:700;color:#555;font-size:13px;text-align:left;direction:ltr;border-bottom:1px solid #e5e7eb">${formatCurrency(paid)} ﷼</td>
        </tr>
        <tr>
          <td style="padding:6px 12px;font-weight:800;color:#555;font-size:13px;border-bottom:1px solid #e5e7eb">مسار الدفع</td>
          <td style="padding:6px 12px;font-weight:700;color:#111;font-size:13px;text-align:left;border-bottom:1px solid #e5e7eb">${escapeHtml((inv as any).payment_method || inv.payment || '—')}</td>
        </tr>
        <tr>
          <td style="padding:6px 12px;font-weight:900;color:#dc2626;font-size:13px;background:#fee2e2;border-bottom:2px solid #ef4444">الرصيد المستحق</td>
          <td class="en" style="padding:6px 12px;font-weight:900;color:#dc2626;font-size:13px;text-align:left;direction:ltr;background:#fee2e2;border-bottom:2px solid #ef4444">${formatCurrency(remaining > 0 ? remaining : 0)} ﷼</td>
        </tr>
      </table>
    </div>
  `
}

function generateReceiptHtml(inv: Invoice): string {
  // Prefer the new multi-receipt array; fall back to the old single-field
  // shape so any invoice object that still only carries a legacy field
  // (e.g. cached client-side data from before this change) keeps working.
  const receipts = (inv as any).transferReceipts as { data_url: string; status?: string }[] | undefined
  let images: string[] = []
  if (Array.isArray(receipts) && receipts.length > 0) {
    images = receipts.filter((r) => r.status !== 'rejected').map((r) => r.data_url).filter(Boolean)
  } else {
    const b64 = (inv as any).transferReceiptBase64;
    const receiptUrl = (inv as any).transfer_receipt_url || (inv as any).transferReceiptUrl;
    const legacyImg = b64 || (receiptUrl
      ? (receiptUrl.startsWith('http') || receiptUrl.startsWith('data:') ? receiptUrl : `${env.apiUrl}${receiptUrl}`)
      : '');
    if (legacyImg) images = [legacyImg]
  }

  if (images.length === 0) return ''

  const heading = images.length > 1
    ? `سند التحويل البنكي المرفق (${images.length} صور)`
    : 'سند التحويل البنكي المرفق'

  return `
    <div style="page-break-before: always; padding: 40px 28px; margin-top: 20px;">
      <div style="border-bottom: 2px solid #e5e7eb; padding-bottom: 16px; margin-bottom: 24px; text-align: center;">
        <span style="font-weight: 900; font-size: 20px; color: #1e293b;">${heading}</span>
      </div>
      ${images.map((src, i) => `
        <div style="text-align: center; ${i > 0 ? 'margin-top: 24px; page-break-before: always; padding-top: 40px;' : ''}">
          <img src="${src}" style="max-width: 100%; max-height: 800px; object-fit: contain; border-radius: 12px; border: 2px solid #e2e8f0; padding: 4px; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05);" alt="سند التحويل" />
        </div>
      `).join('')}
    </div>
  `
}

function generateFooter(_tmpl: InvoiceTemplate): string {
  return `
    <!-- Page 1 Footer: Yellow Important Notice & Thanks text -->
    <div style="margin:16px 28px 12px;background:#fffbeb;border:1px solid #fde68a;border-radius:8px;padding:12px 16px;text-align:center">
      <div style="font-weight:800;color:#d97706;font-size:12px;margin-bottom:6px">⚠️ تنبيه هام وتعليمات الخدمة / Important Notice</div>
      <div style="font-weight:700;color:#9a3412;font-size:11px;line-height:1.6">(يجب عليك قراءة هذه الشروط بعناية قبل الموافقة على الالتزام بها ويجب عليك تحديد ما إذا كانت خدمات شيب بيك متوافقة مع ظروفك)</div>
    </div>

    <div style="margin:0 28px 16px;font-size:11px;color:#4b5563;line-height:1.6;text-align:right">
      <div style="margin-bottom:4px">شكراً لثقتكم ونتمنى لكم يوما سعيدا</div>
      <div style="margin-bottom:6px">شيب بيك تقدم الخدمات اللوجستية ومختصة بالشحن الجوي لجميع دول العالم بجودة عالية وأسعار تنافسية أيضا مختصون بشحن المواد الخطرة والسائلة, ونقدم خدمات التوزيع للمتاجر, وخدمات التاجر الإلكتروني, لمزيد من المعلومات يرجى التواصل: <span class="en">+966537366522</span></div>
      <div style="font-weight:800;color:#111;margin-top:6px;margin-bottom:2px">الشروط والأحكام!</div>
      <div>طلبكم لخدمات "شيب بيك " توافق باعتبارك "الشاحن" , نيابة عن نفسك ونيابة عن مستلم الشحنة "المستلم" , وأي شخص آخر لديه مصلحة في الشحنة أن تطبق هذه</div>
    </div>

    <!-- Page 2: Terms & Conditions + Green Bank Details Card -->
    <div class="page-break" style="page-break-before: always; padding: 24px 28px 16px;">
      <div style="font-size:11px;color:#4b5563;line-height:1.7;text-align:right;margin-bottom:24px">
        <div style="font-weight:800;color:#111;font-size:12px;margin-bottom:8px">الشروط والأحكام:</div>
        <div style="margin-bottom:8px">1. أن تكون جميع المعلومات المقدمة من قبل الشاحن أو ممثليه تامة ودقيقة.</div>
        <div style="margin-bottom:8px">2. أن لا تكون الشحنة من الشحنات التي تحتوي على المواد الغير مقبولة مثل: سلع مقلدة وحيوانات وسبائك وعملات وأحجار كريمة وسبائك وسائلك وعملات وأحجار كريمة وأسلحة ومتفجرات وذخيرة، وأيضا مواد غير قانونية مثل العاج والمخدرات وغيرها من المواد المحظورة.</div>
        <div style="margin-bottom:8px">3. تحسب رسوم الشحن وفقا لأعلى وزن فعلي أو حجمي للقطعة الواحدة ويجوز إعادة وزن وأبعاد الشحنة وإعادة قياسها من قبل شيب بيك لتأكيد صحة الحساب، ويلزم على المستلم أو الشاحن بدفع إعادة النفقات أو الرسوم الإضافية في حال وجود فرق في الوزن أو الحجم التي تم تزويدنا به من قبل الشاحن أو المستلم حتى بعد استلام العملاء لشحنته.</div>
      </div>

      <div style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:8px;padding:16px 20px">
        <div style="font-weight:800;color:#16a34a;font-size:13px;margin-bottom:10px;text-align:right">
          🏦 تفاصيل الحساب البنكي للسداد / Bank Details
        </div>
        <div style="font-weight:700;color:#111827;font-size:11px;line-height:1.6;margin-bottom:12px;text-align:right">
          هام: حال تعذر تحصيل المبالغ منك من خلال الدفع الإلكتروني أو الدفع نقداً فإنك تمنح بموجبه الإذن لمؤسسة نور خالد آل دهنيم للخدمات اللوجستية بالترافع قضائياً للجهات المعنية
        </div>
        <table style="width:100%;font-size:11px;border-collapse:collapse" dir="rtl">
          <tbody>
            <tr style="border-bottom:1px dashed #cbd5e1">
              <td style="padding:8px 0;font-weight:800;color:#475569;text-align:right;width:120px">رقم الآيبان:</td>
              <td class="en" style="padding:8px 0;font-family:'Courier New',monospace;font-weight:800;color:#1e3a8a;font-size:13px;letter-spacing:0.5px;text-align:left;direction:ltr">SA4705000068204783026000</td>
            </tr>
            <tr style="border-bottom:1px dashed #cbd5e1">
              <td style="padding:8px 0;font-weight:800;color:#475569;text-align:right">البنك:</td>
              <td style="padding:8px 0;font-weight:700;color:#111827;text-align:left">مصرف الإنماء</td>
            </tr>
            <tr>
              <td style="padding:8px 0;font-weight:800;color:#475569;text-align:right">الاسم التجاري:</td>
              <td style="padding:8px 0;font-weight:700;color:#111827;text-align:left">مؤسسة نور خالد مكي آل دهنيم للخدمات اللوجستية</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  `
}

// ═══ Main HTML generator ═══
export function generateInvoiceHTML(inv: Invoice, tmpl: InvoiceTemplate): string {
  const normTmpl = normalizeInvoiceTemplate(tmpl)
  const { items, total } = computeInvoiceTotal(inv)
  
  let paid = parseFloat(String(inv.paid_amount || inv.partialPaid || 0)) || 0
  let remaining = total - paid

  if (inv.status === 'paid') {
    paid = total
    remaining = 0
  } else if (inv.status === 'unpaid') {
    paid = 0
    remaining = total
  } else if (inv.status === 'returned') {
    paid = 0
    remaining = 0
  } else if (inv.status === 'partial') {
    if (paid <= 0) {
      paid = 0
      remaining = total
    } else if (paid >= total) {
      paid = total
      remaining = 0
    } else {
      remaining = total - paid
    }
  }

  const style = getTemplateStyle(normTmpl.templateStyle)

  let themeContent = ''
  switch (style.key) {
    case 'modern':
      themeContent = generateModernTheme(inv, normTmpl, items, total, paid, remaining)
      break
    case 'minimal':
      themeContent = generateMinimalTheme(inv, normTmpl, items, total, paid, remaining)
      break
    case 'classic':
      themeContent = generateClassicTheme(inv, normTmpl, items, total, paid, remaining)
      break
    case 'shippec':
    default:
      themeContent = generateShippecTheme(inv, normTmpl, items, total, paid, remaining)
      break
  }

  return `<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
<meta charset="UTF-8">
<title>فاتورة #${safe(inv.invoice_number || inv.id)}</title>
<style>
  @import url('https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800;900&display=swap');
  * { margin:0;padding:0;box-sizing:border-box }
  body { font-family:'Cairo','Segoe UI',sans-serif;background:#fff;color:#222;direction:rtl;font-size:13px;line-height:1.6 }
  .page { width:210mm;min-height:297mm;margin:0 auto;background:#fff }
  .en { font-family:'Segoe UI','Helvetica Neue',sans-serif;direction:ltr;unicode-bidi:embed }
  @media print {
    body { -webkit-print-color-adjust:exact;print-color-adjust:exact }
    .page { padding:0;width:100% }
  }
</style>
</head>
<body>
<div class="page">
${themeContent}
</div>
</body>
</html>`
}

// ═══ Download PDF ═══
//
// Why this is fast now (measured, see the report): html2canvas copies the
// WHOLE document it renders from before drawing. The invoice used to be drawn
// from inside the app page (the invoices table = ~7,000 DOM nodes), so every
// click re-copied the entire app — 16 s on a fast PC, over a minute on a
// typical laptop/phone. The invoice is now drawn inside its own small iframe
// (same HTML, same stylesheets), at 2× instead of 3× (≈200 dpi on A4), and a
// finished PDF is remembered by the exact content it was made from, so an
// unchanged invoice downloads instantly the next time and a changed one is
// always re-rendered (never a stale PDF).

const PDF_RENDER_SCALE = 2
const PDF_JPEG_QUALITY = 0.92
const PDF_CACHE_MAX = 12
const PAGE_WIDTH_PX = 794 // 210 mm

export type RenderedInvoicePdf = {
  blob: Blob
  fileName: string
  /** true = the same invoice content was already rendered in this tab. */
  fromCache: boolean
  timings: Record<string, number>
}

/** content fingerprint → finished PDF (most recent last). */
const pdfCache = new Map<string, Blob>()
const pdfInflight = new Map<string, Promise<RenderedInvoicePdf>>()

/** For tests. */
export function clearInvoicePdfCache() {
  pdfCache.clear()
  pdfInflight.clear()
}

type CanvasRenderer = (html: string, scale: number) => Promise<HTMLCanvasElement | null>
let canvasRenderer: CanvasRenderer = (html, scale) => renderHtmlToCanvas(html, scale)
/** For tests (jsdom cannot draw): replaces the HTML → canvas step; null restores it. */
export function setInvoicePdfRendererForTests(fn: CanvasRenderer | null) {
  canvasRenderer = fn ?? ((html, scale) => renderHtmlToCanvas(html, scale))
}

/** 53-bit string hash (cyrb53) — keyed together with the id and length. */
function contentHash(str: string): string {
  let h1 = 0xdeadbeef
  let h2 = 0x41c6ce57
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i)
    h1 = Math.imul(h1 ^ ch, 2654435761)
    h2 = Math.imul(h2 ^ ch, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36)
}

/** The cache key: the invoice id + a fingerprint of the exact HTML printed. */
export function invoicePdfCacheKey(invoiceId: unknown, html: string): string {
  return `${String(invoiceId ?? '')}:${html.length}:${contentHash(html)}`
}

export function invoicePdfFileName(inv: Pick<Invoice, 'invoice_number' | 'id'>): string {
  return `invoice-${inv.invoice_number || inv.id}.pdf`
}

/** The current invoice + its receipts, fetched together (not one after the other). */
async function loadInvoiceForPdf(inv: Invoice): Promise<Invoice> {
  if (!inv || !inv.id) return inv
  const { invoiceService } = await import('../services/invoiceService')
  const [full, receipts] = await Promise.all([
    invoiceService.getInvoice(String(inv.id), { fresh: true }).catch((e: unknown) => {
      console.warn('[pdfGenerator] Failed to fetch full invoice for PDF:', e)
      return inv
    }),
    invoiceService.getTransferReceipts(inv.id).catch((e: unknown) => {
      console.warn('[pdfGenerator] Failed to fetch transfer receipts:', e)
      return null
    }),
  ])
  const out = { ...full } as Invoice
  const activeReceipts = (receipts || []).filter((r) => r.status !== 'rejected')
  if (activeReceipts.length > 0) {
    ;(out as any).transferReceipts = activeReceipts
  } else {
    await attachLegacyReceipt(out)
  }
  return out
}

function remember(key: string, blob: Blob) {
  pdfCache.delete(key)
  pdfCache.set(key, blob)
  while (pdfCache.size > PDF_CACHE_MAX) pdfCache.delete(pdfCache.keys().next().value as string)
}

function withTimeout<T>(p: Promise<T>, ms: number, fallback: T): Promise<T> {
  return Promise.race([p, new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms))])
}

const INVOICE_FONTS_URL = 'https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800;900&display=swap'
const INVOICE_FONT_WEIGHTS = [400, 600, 700, 800, 900]
let mainFontsPromise: Promise<unknown> | null = null

/**
 * html2canvas draws the text on a canvas of THIS (the app's) document, so the
 * invoice's Cairo weights must be loaded here too — the app itself loads no
 * 800, and a missing weight is drawn with the wrong width (broken word
 * spacing). Before, the invoice's own @import did this as a side effect.
 */
function ensureInvoiceFontsInPage(): Promise<unknown> {
  if (!mainFontsPromise) {
    if (!document.querySelector('link[data-invoice-pdf-fonts]')) {
      const link = document.createElement('link')
      link.rel = 'stylesheet'
      link.href = INVOICE_FONTS_URL
      link.setAttribute('data-invoice-pdf-fonts', '')
      document.head.appendChild(link)
    }
    const fonts = (document as any).fonts as FontFaceSet | undefined
    mainFontsPromise = withTimeout<unknown>(
      new Promise((resolve) => {
        const link = document.querySelector('link[data-invoice-pdf-fonts]') as HTMLLinkElement | null
        const go = () => resolve(Promise.all(INVOICE_FONT_WEIGHTS.map((w) => fonts?.load(`${w} 16px Cairo`, 'فاتورة Invoice').catch(() => undefined))))
        if (link?.sheet) go()
        else if (link) { link.addEventListener('load', go, { once: true }); link.addEventListener('error', () => resolve(null), { once: true }) }
        else go()
      }),
      8_000,
      null,
    )
  }
  return mainFontsPromise
}

/** Draws the invoice HTML in its own iframe (only the invoice + the app's stylesheets). */
export async function renderHtmlToCanvas(html: string, scale: number): Promise<HTMLCanvasElement | null> {
  await Promise.all([loadPdfExportLibs(), ensureInvoiceFontsInPage()])
  const html2canvas = (window as any).html2canvas
  if (!html2canvas) return null

  const frame = document.createElement('iframe')
  frame.setAttribute('aria-hidden', 'true')
  frame.tabIndex = -1
  frame.style.cssText = `position:fixed;left:-10000px;top:0;width:${PAGE_WIDTH_PX}px;height:1123px;border:0;pointer-events:none`
  try {
    await withTimeout(new Promise<void>((resolve) => {
      frame.onload = () => resolve()
      frame.srcdoc = html
      document.body.appendChild(frame)
    }), 15_000, undefined)
    const doc = frame.contentDocument
    if (!doc?.body) return null
    // The same cascade the invoice had inside the app page: the app's
    // stylesheets first, the invoice's own <style> after them.
    const head = doc.head
    const first = head.firstChild
    document.querySelectorAll('link[rel="stylesheet"], style').forEach((node) => {
      head.insertBefore(doc.importNode(node, true), first)
    })
    const images = Array.from(doc.images)
    // Lay the page out first (so every weight it uses is requested), then load
    // each Cairo weight explicitly: text measured with one font and drawn with
    // another comes out with broken word spacing.
    void doc.body.offsetHeight
    const fonts = (doc as any).fonts as FontFaceSet | undefined
    await withTimeout<unknown>(Promise.all([
      ...(fonts ? [400, 600, 700, 800, 900].map((w) => fonts.load(`${w} 16px Cairo`, 'فاتورة Invoice').catch(() => undefined)) : []),
      ...images.map((img) => (img.complete ? Promise.resolve() : img.decode().catch(() => undefined))),
    ]), 8_000, null)
    await withTimeout<unknown>(fonts?.ready ?? Promise.resolve(), 4_000, null)
    void doc.body.offsetHeight
    const height = Math.max(doc.documentElement.scrollHeight, doc.body.scrollHeight)
    frame.style.height = `${height}px`
    return await html2canvas(doc.body, {
      scale,
      useCORS: true,
      logging: false,
      backgroundColor: '#ffffff',
      windowWidth: PAGE_WIDTH_PX,
      windowHeight: height,
    })
  } catch (err) {
    console.warn('[pdfGenerator] render failed:', err)
    return null
  } finally {
    frame.remove()
  }
}

/** A4 portrait, 10 mm margins; a tall invoice continues on the next pages. */
function canvasToPdfBlob(canvas: HTMLCanvasElement, quality: number): Blob {
  const JsPDF = (window as any).jspdf?.jsPDF || (window as any).jsPDF
  const pdf = new JsPDF('p', 'mm', 'a4')
  const imgData = canvas.toDataURL('image/jpeg', quality)
  const pdfWidth = pdf.internal.pageSize.getWidth()
  const pdfHeight = pdf.internal.pageSize.getHeight()
  const margin = 10
  const printWidth = pdfWidth - margin * 2
  const printHeight = pdfHeight - margin * 2
  const imgWidth = printWidth
  const imgHeight = (canvas.height * imgWidth) / canvas.width
  let heightLeft = imgHeight
  let position = margin
  const maskMargins = () => {
    pdf.setFillColor(255, 255, 255)
    pdf.rect(0, 0, pdfWidth, margin, 'F')
    pdf.rect(0, pdfHeight - margin, pdfWidth, margin, 'F')
    pdf.rect(0, 0, margin, pdfHeight, 'F')
    pdf.rect(pdfWidth - margin, 0, margin, pdfHeight, 'F')
  }
  pdf.addImage(imgData, 'JPEG', margin, position, imgWidth, imgHeight, undefined, 'FAST')
  maskMargins()
  heightLeft -= printHeight
  while (heightLeft > 0) {
    position = margin - (imgHeight - heightLeft)
    pdf.addPage()
    pdf.addImage(imgData, 'JPEG', margin, position, imgWidth, imgHeight, undefined, 'FAST')
    maskMargins()
    heightLeft -= printHeight
  }
  return pdf.output('blob')
}

async function renderLoadedInvoicePdf(fullInv: Invoice, tmpl: InvoiceTemplate, timings: Record<string, number>): Promise<RenderedInvoicePdf> {
  const fileName = invoicePdfFileName(fullInv)
  const html = generateInvoiceHTML(fullInv, tmpl)
  const key = invoicePdfCacheKey(fullInv.id, html)
  const hit = pdfCache.get(key)
  if (hit) {
    remember(key, hit)
    return { blob: hit, fileName, fromCache: true, timings }
  }
  let t = performance.now()
  const canvas = await canvasRenderer(html, PDF_RENDER_SCALE)
  timings.render = Math.round(performance.now() - t)
  if (!canvas) throw new Error('PDF render failed')
  t = performance.now()
  const blob = canvasToPdfBlob(canvas, PDF_JPEG_QUALITY)
  timings.encode = Math.round(performance.now() - t)
  remember(key, blob)
  return { blob, fileName, fromCache: false, timings }
}

/**
 * The invoice as a PDF Blob, from the CURRENT invoice data. Two clicks on the
 * same invoice while it renders share one render.
 */
export function renderInvoicePdf(inv: Invoice, tmpl: InvoiceTemplate): Promise<RenderedInvoicePdf> {
  const flightKey = String(inv?.id ?? '')
  const running = flightKey ? pdfInflight.get(flightKey) : undefined
  if (running) return running
  const job = (async () => {
    const timings: Record<string, number> = {}
    const t0 = performance.now()
    loadPdfExportLibs().catch(() => undefined) // in parallel with the data
    let t = performance.now()
    const fullInv = await loadInvoiceForPdf(inv)
    timings.data = Math.round(performance.now() - t)
    const out = await renderLoadedInvoicePdf(fullInv, tmpl, timings)
    timings.total = Math.round(performance.now() - t0)
    if (import.meta.env.DEV) console.debug('[pdf] timings (ms)', { invoice: fullInv.invoice_number || fullInv.id, cache: out.fromCache, ...timings })
    return out
  })()
  if (flightKey) {
    pdfInflight.set(flightKey, job)
    job.finally(() => pdfInflight.delete(flightKey)).catch(() => undefined)
  }
  return job
}

function saveBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  a.rel = 'noopener'
  a.style.display = 'none'
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

/** Loads the PDF libraries ahead of the first click (idle time). */
export function prefetchInvoicePdfLibs() {
  if (typeof window === 'undefined') return
  const run = () => { loadPdfExportLibs().catch(() => undefined) }
  const idle = (window as any).requestIdleCallback as ((cb: () => void, o?: { timeout: number }) => void) | undefined
  if (idle) idle(run, { timeout: 4000 })
  else setTimeout(run, 1500)
}

export async function downloadInvoicePDF(inv: Invoice, tmpl: InvoiceTemplate): Promise<RenderedInvoicePdf | null> {
  try {
    const out = await renderInvoicePdf(inv, tmpl)
    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !(window as any).MSStream
    if (isIOS) {
      try {
        const file = new File([out.blob], out.fileName, { type: 'application/pdf' })
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], title: out.fileName })
          return out
        }
      } catch (e) {
        console.warn('[iOS Share] Native share failed, using download fallback:', e)
      }
    }
    saveBlob(out.blob, out.fileName)
    return out
  } catch (err) {
    console.warn('[PDF Download] Direct download failed, falling back to print window:', err)
  }

  // Fallback: the print window (reliable everywhere)
  const fullInv = await loadInvoiceForPdf(inv)
  const html = generateInvoiceHTML(fullInv, tmpl)
  const printWindow = window.open('', '_blank', 'width=800,height=1100')
  if (!printWindow) {
    alert('يرجى السماح بالنوافذ المنبثقة لتحميل الـ PDF')
    return null
  }
  printWindow.document.write(html)
  printWindow.document.close()
  printWindow.onload = () => {
    setTimeout(() => printWindow.print(), 600)
  }
  return null
}

// ═══ Share PDF via WhatsApp ═══
export async function shareInvoiceWhatsApp(inv: Invoice, tmpl: InvoiceTemplate) {
  const fullInv = await loadInvoiceForPdf(inv)
  const { total } = computeInvoiceTotal(fullInv)
  
  let paid = parseFloat(String(fullInv.paid_amount || fullInv.partialPaid || 0)) || 0
  let remaining = total - paid

  if (fullInv.status === 'paid') {
    paid = total
    remaining = 0
  } else if (fullInv.status === 'unpaid') {
    paid = 0
    remaining = total
  } else if (fullInv.status === 'returned') {
    paid = 0
    remaining = 0
  } else if (fullInv.status === 'partial') {
    if (paid <= 0) {
      paid = 0
      remaining = total
    } else if (paid >= total) {
      paid = total
      remaining = 0
    } else {
      remaining = total - paid
    }
  }

  const phone = String(fullInv.phone || fullInv.receiver_phone || '').replace(/[^0-9+]/g, '')
  const cleanPhone = phone.startsWith('+')
    ? phone.slice(1)
    : phone.startsWith('0')
      ? '966' + phone.slice(1)
      : phone

  const fileName = `invoice-${safe(fullInv.invoice_number || fullInv.id)}.pdf`

  // ═══ Try Web Share API with file (works on mobile + WhatsApp) ═══
  if (navigator.share && navigator.canShare) {
    try {
      // Same isolated, cached render as «تحميل PDF».
      const rendered = await renderLoadedInvoicePdf(fullInv, tmpl, {}).catch(() => null)
      if (rendered) {
        const file = new File([rendered.blob], fileName, { type: 'application/pdf' })

        if (navigator.canShare({ files: [file] })) {
          await navigator.share({
            title: `فاتورة #${safe(fullInv.invoice_number || fullInv.id)}`,
            text: `فاتورة #${safe(fullInv.invoice_number || fullInv.id)} — ${fullInv.client || ''} — ${formatCurrency(total)} ﷼`,
            files: [file],
          })
          return
        }
      }
    } catch (err) {
      console.warn('[WhatsApp Share] Web Share API failed:', err)
    }
  }

  // ═══ Fallback: Download PDF first, then open WhatsApp ═══
  // Step 1: Generate and auto-download the PDF
  const html = generateInvoiceHTML(fullInv, tmpl)
  const blob = new Blob([html], { type: 'text/html' })
  const htmlUrl = URL.createObjectURL(blob)

  // Open print dialog for PDF save
  const printWin = window.open('', '_blank', 'width=800,height=1100')
  if (printWin) {
    printWin.document.write(generateInvoiceHTML(fullInv, tmpl))
    printWin.document.close()

    printWin.onload = () => {
      setTimeout(() => {
        printWin.print()

        // After print dialog, open WhatsApp
        setTimeout(() => {
          const msg = [
            `\u{1F4C4} *فاتورة #${safe(fullInv.invoice_number || fullInv.id)}*`,
            `\u{1F464} ${fullInv.receiver || fullInv.client || '—'}`,
            `\u{1F4B0} الإجمالي: ${formatCurrency(total)} \u{FDFC}`,
            remaining > 0 ? `\u{1F534} المستحق: ${formatCurrency(remaining)} \u{FDFC}` : '\u{2705} مدفوعة بالكامل',
            '',
            '\u{1F4CE} الفاتورة PDF تم تحميلها — يرجى إرفاقها',
          ].join('\n')

          const cleanMsg = msg.replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim()
          const encoded = encodeURIComponent(cleanMsg)
          const waUrl = cleanPhone
            ? `https://api.whatsapp.com/send/?phone=${cleanPhone}&text=${encoded}`
            : `https://api.whatsapp.com/send/?text=${encoded}`
          window.open(waUrl, '_blank')
        }, 1000)
      }, 600)
    }
  }

  URL.revokeObjectURL(htmlUrl)
}

// ═══ Helper: Preload Receipt Image as Base64 ═══
async function fetchImageAsBase64(url: string): Promise<string> {
  try {
    // uploaded receipts are private (Backend /uploads needs an approved user): the token goes
    // to OUR API only — never to another host
    const ours = url.startsWith(env.apiUrl) || url.startsWith(env.apiUrl.replace(/\/api\/?$/, ''))
    const { useAuthStore } = await import('../hooks/useAuthStore')
    const token = ours ? useAuthStore.getState().token : null
    const res = await fetch(url, token ? { headers: { Authorization: `Bearer ${token}` } } : undefined)
    if (!res.ok) return ''
    const blob = await res.blob()
    return new Promise((resolve) => {
      const reader = new FileReader()
      reader.onloadend = () => resolve(reader.result as string)
      reader.onerror = () => resolve('')
      reader.readAsDataURL(blob)
    })
  } catch {
    return ''
  }
}

export async function preloadInvoiceReceipt(inv: Invoice) {
  // New multi-receipt path — data_url from the API is already a full
  // base64 data: URL, no further fetching/conversion needed.
  if (inv.id) {
    try {
      const { invoiceService } = await import('../services/invoiceService')
      const receipts = (await invoiceService.getTransferReceipts(inv.id)).filter((r) => r.status !== 'rejected')
      if (receipts.length > 0) {
        ;(inv as any).transferReceipts = receipts
        return
      }
    } catch (e) {
      console.warn('[pdfGenerator] Failed to fetch transfer receipts:', e)
    }
  }
  await attachLegacyReceipt(inv)
}

// Legacy fallback — only reached for an invoice with no rows in the new
// table (e.g. one that predates migration 018 and wasn't backfilled for
// some reason), so a receipt from before this change still exports.
async function attachLegacyReceipt(inv: Invoice) {
  const receiptUrl = (inv as any).transfer_receipt_url || (inv as any).transferReceiptUrl
  if (receiptUrl && !receiptUrl.startsWith('data:')) {
    const fullUrl = receiptUrl.startsWith('http') ? receiptUrl : `${env.apiUrl}${receiptUrl}`
    const b64 = await fetchImageAsBase64(fullUrl)
    if (b64) (inv as any).transferReceiptBase64 = b64
  }
}
