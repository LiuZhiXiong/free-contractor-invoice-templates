/**
 * Clean-room offline HTML/CSS contractor invoice & estimate renderer.
 *
 * Produces self-contained, print-grade single-file HTML documents with:
 * - Zero external dependencies, zero CDNs, zero http:// or https:// URLs
 * - Strict HTML escaping against XSS and CSS/style breakout
 * - Exact US Letter (8.5in 11in) and A4 (210mm 297mm) @page print rules
 * - Trade-specific print-safe palettes and PAID/ESTIMATE/OVERDUE/VOID stamps
 */

import { calculateInvoiceTotals, formatCents } from './money.js';
import { PRESET_THEMES } from './presets.js';
import { VALID_PAGE_SIZES, VALID_STAMPS, VALID_TYPES } from './validate.js';

const HEX_COLOR_RE = /^#[0-9a-fA-F]{3,8}$/;

/**
 * Escape HTML special characters to prevent XSS and markup injection.
 * @param {unknown} value
 * @returns {string}
 */
export function escapeHtml(value) {
  if (value === null || value === undefined) {
    return '';
  }
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Escape HTML and convert newlines into <br> elements.
 * @param {unknown} value
 * @returns {string}
 */
function formatMultiline(value) {
  return escapeHtml(value).replace(/\r\n|\r|\n/g, '<br>');
}

/**
 * Sanitize a CSS hex color so arbitrary strings can never break out of <style>.
 * @param {unknown} color
 * @param {string} fallback
 * @returns {string}
 */
function sanitizeHexColor(color, fallback) {
  if (typeof color === 'string' && HEX_COLOR_RE.test(color.trim())) {
    return color.trim();
  }
  return fallback;
}

/**
 * Resolve theme palette for the invoice.
 * @param {object} invoice
 * @returns {{ primary: string, accent: string, tint: string, border: string, muted: string }}
 */
function resolveTheme(invoice) {
  const presetKey =
    typeof invoice.preset === 'string' && PRESET_THEMES[invoice.preset]
      ? invoice.preset
      : 'plumbing';
  const base = PRESET_THEMES[presetKey];
  const custom = invoice.theme && typeof invoice.theme === 'object' ? invoice.theme : {};
  return {
    primary: sanitizeHexColor(custom.primary, base.primary),
    accent: sanitizeHexColor(custom.accent, base.accent),
    tint: sanitizeHexColor(custom.tint, base.tint),
    border: sanitizeHexColor(custom.border, base.border),
    muted: sanitizeHexColor(custom.muted, base.muted),
  };
}

/**
 * Render an invoice or estimate object into a standalone offline HTML document.
 *
 * @param {object} invoice
 * @param {object} [options]
 * @param {'letter'|'a4'} [options.pageSize]
 * @param {'invoice'|'estimate'} [options.type]
 * @param {'none'|'paid'|'estimate'|'overdue'|'void'} [options.stamp]
 * @returns {string}
 */
export function renderInvoiceHtml(invoice, options = {}) {
  const docType = options.type ?? invoice.type ?? 'invoice';
  if (!VALID_TYPES.includes(docType)) {
    throw new Error(`Invalid document type "${docType}". Expected one of: ${VALID_TYPES.join(', ')}.`);
  }

  const pageSize = options.pageSize ?? invoice.pageSize ?? 'letter';
  if (!VALID_PAGE_SIZES.includes(pageSize)) {
    throw new Error(`Invalid pageSize "${pageSize}". Expected one of: ${VALID_PAGE_SIZES.join(', ')}.`);
  }

  const stamp = options.stamp ?? invoice.stamp ?? 'none';
  if (!VALID_STAMPS.includes(stamp)) {
    throw new Error(`Invalid stamp "${stamp}". Expected one of: ${VALID_STAMPS.join(', ')}.`);
  }

  const totals = calculateInvoiceTotals(invoice);
  const theme = resolveTheme(invoice);
  const sym = totals.currencySymbol;
  const fmt = (cents) => formatCents(cents, { currencySymbol: sym });

  const isEstimate = docType === 'estimate';
  const docLabel = isEstimate ? 'ESTIMATE' : 'INVOICE';
  const docNumberLabel = isEstimate ? 'Estimate #' : 'Invoice #';
  const dueDateLabel = isEstimate ? 'Valid Until' : 'Due Date';
  const clientHeading = isEstimate ? 'Prepared For' : 'Bill To';
  const invoiceNumber =
    typeof invoice.invoiceNumber === 'string' && invoice.invoiceNumber.trim()
      ? invoice.invoiceNumber.trim()
      : isEstimate
        ? 'EST-1001'
        : 'INV-1001';

  const business = invoice.business && typeof invoice.business === 'object' ? invoice.business : {};
  const client = invoice.client && typeof invoice.client === 'object' ? invoice.client : {};
  const payment = invoice.payment && typeof invoice.payment === 'object' ? invoice.payment : {};

  const hasMixedTax =
    totals.taxableSubtotalCents > 0 && totals.nonTaxableSubtotalCents > 0;
  const hasUnits = totals.items.some((item) => item.unit.trim().length > 0);
  const hasDeposit = Number(totals.depositPercent) > 0 || totals.depositCents > 0;

  const pageDimensionsCss =
    pageSize === 'a4'
      ? 'size: 210mm 297mm;\n    margin: 12mm;'
      : 'size: 8.5in 11in;\n    margin: 0.5in;';
  const sheetWidthCss = pageSize === 'a4' ? '210mm' : '8.5in';
  const sheetMinHeightCss = pageSize === 'a4' ? '297mm' : '11in';
  const pageSizeLabel = pageSize === 'a4' ? 'A4 (210 × 297 mm)' : 'US Letter (8.5 × 11 in)';

  const stampTextMap = {
    paid: 'PAID',
    estimate: 'ESTIMATE',
    overdue: 'OVERDUE',
    void: 'VOID',
  };
  const stampHtml =
    stamp !== 'none'
      ? `<div class="doc-stamp stamp-${escapeHtml(stamp)}" aria-label="Document status: ${escapeHtml(stampTextMap[stamp])}">${escapeHtml(stampTextMap[stamp])}</div>`
      : '';

  const pageTitle = `${docLabel} ${invoiceNumber} — ${business.name || 'Contractor'}`;

  const itemRowsHtml = totals.items
    .map((item, idx) => {
      const taxBadge = hasMixedTax
        ? item.taxable
          ? '<span class="tax-pill tax-yes">Tax</span>'
          : '<span class="tax-pill tax-no">Non-Tax</span>'
        : '';
      return `          <tr>
            <td class="col-num">${idx + 1}</td>
            <td class="col-desc">
              <div class="item-desc">${escapeHtml(item.description)}</div>${taxBadge ? `\n              <div class="item-meta">${taxBadge}</div>` : ''}
            </td>
            <td class="col-qty num">${escapeHtml(item.quantity)}</td>${hasUnits ? `\n            <td class="col-unit">${escapeHtml(item.unit || '—')}</td>` : ''}
            <td class="col-rate num">${escapeHtml(fmt(item.unitPriceCents))}</td>
            <td class="col-total num">${escapeHtml(fmt(item.lineTotalCents))}</td>
          </tr>`;
    })
    .join('\n');

  const paymentItems = [];
  if (payment.venmo) {
    paymentItems.push(
      `<li><span class="pay-label">Venmo</span><span class="pay-value mono">${escapeHtml(payment.venmo)}</span></li>`
    );
  }
  if (payment.zelle) {
    paymentItems.push(
      `<li><span class="pay-label">Zelle</span><span class="pay-value mono">${escapeHtml(payment.zelle)}</span></li>`
    );
  }
  if (payment.checkPayableTo) {
    paymentItems.push(
      `<li><span class="pay-label">Check Payable To</span><span class="pay-value">${escapeHtml(payment.checkPayableTo)}</span></li>`
    );
  }
  if (paymentItems.length === 0) {
    paymentItems.push(
      `<li><span class="pay-label">Check / Electronic</span><span class="pay-value">${escapeHtml(business.name || 'Contractor')}</span></li>`
    );
  }

  const discountRowHtml =
    totals.discountCents > 0
      ? `          <tr class="totals-row totals-discount">
            <th>${escapeHtml(totals.discountLabel)}</th>
            <td class="num">-${escapeHtml(fmt(totals.discountCents))}</td>
          </tr>`
      : '';

  const taxCaption = hasMixedTax
    ? `Tax (${escapeHtml(totals.taxRate)}% on ${escapeHtml(fmt(totals.taxableBaseCents))})`
    : `Tax (${escapeHtml(totals.taxRate)}%)`;

  const depositRowsHtml = hasDeposit
    ? `          <tr class="totals-row totals-deposit">
            <th>${escapeHtml(totals.depositPercent)}% Deposit</th>
            <td class="num">${escapeHtml(fmt(totals.depositCents))}</td>
          </tr>`
    : '';

  const balanceRowLabel = hasDeposit ? 'Balance Due' : isEstimate ? 'Estimated Balance' : 'Balance Due';

  const projectBannerHtml = invoice.projectTitle
    ? `    <section class="scope-banner">
      <div class="section-eyebrow">Project / Scope</div>
      <div class="scope-title">${escapeHtml(invoice.projectTitle)}</div>
    </section>\n`
    : '';

  const notesHtml = invoice.notes
    ? `        <div class="notes-block">
          <div class="section-eyebrow">Job Notes</div>
          <p>${formatMultiline(invoice.notes)}</p>
        </div>`
    : '';

  const termsHtml = invoice.terms
    ? `        <div class="terms-block">
          <div class="section-eyebrow">Warranty &amp; Terms</div>
          <p>${formatMultiline(invoice.terms)}</p>
        </div>`
    : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(pageTitle)}</title>
  <style>
    :root {
      --brand-primary: ${theme.primary};
      --brand-accent: ${theme.accent};
      --brand-tint: ${theme.tint};
      --brand-border: ${theme.border};
      --brand-muted: ${theme.muted};
      --ink-strong: #0F172A;
      --ink-body: #1E293B;
      --paper: #FFFFFF;
      --canvas: #ECEFF3;
    }

    @page {
      ${pageDimensionsCss}
    }

    * {
      box-sizing: border-box;
    }

    html, body {
      margin: 0;
      padding: 0;
      background: var(--canvas);
      color: var(--ink-body);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      font-size: 13.5px;
      line-height: 1.48;
      -webkit-font-smoothing: antialiased;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }

    .no-print {
      max-width: ${sheetWidthCss};
      margin: 20px auto 12px;
      padding: 10px 16px;
      background: #1E293B;
      color: #F8FAFC;
      border-radius: 8px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      box-shadow: 0 2px 10px rgba(15, 23, 42, 0.14);
    }

    .toolbar-meta {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px;
      font-size: 12.5px;
    }

    .toolbar-pill {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.14);
      color: #F8FAFC;
      font-weight: 600;
      letter-spacing: 0.02em;
    }

    .print-btn {
      appearance: none;
      border: 0;
      border-radius: 6px;
      background: #FFFFFF;
      color: #0F172A;
      font-weight: 600;
      font-size: 13px;
      padding: 8px 14px;
      cursor: pointer;
    }

    .print-btn:hover {
      background: #E2E8F0;
    }

    .sheet {
      position: relative;
      width: ${sheetWidthCss};
      min-height: ${sheetMinHeightCss};
      margin: 0 auto 32px;
      padding: 40px 44px 36px;
      background: var(--paper);
      border: 1px solid #D5DCE4;
      box-shadow: 0 10px 30px rgba(15, 23, 42, 0.10);
      border-top: 6px solid var(--brand-primary);
    }

    .num, .mono {
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace;
      font-variant-numeric: tabular-nums;
    }

    .section-eyebrow {
      font-size: 10px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.10em;
      color: var(--brand-muted);
      margin-bottom: 5px;
    }

    .doc-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 24px;
      padding-bottom: 20px;
      border-bottom: 1.5px solid var(--brand-border);
    }

    .business-block {
      flex: 1 1 60%;
    }

    .business-name {
      margin: 0 0 3px;
      font-size: 22px;
      line-height: 1.18;
      font-weight: 800;
      color: var(--brand-primary);
      letter-spacing: -0.015em;
    }

    .business-trade {
      font-size: 12.5px;
      font-weight: 600;
      color: var(--brand-accent);
      margin-bottom: 6px;
    }

    .business-license {
      display: inline-block;
      font-size: 11px;
      font-weight: 600;
      color: var(--brand-primary);
      background: var(--brand-tint);
      border: 1px solid var(--brand-border);
      border-radius: 4px;
      padding: 2px 7px;
      margin-bottom: 8px;
    }

    .business-contact {
      font-size: 12px;
      color: var(--brand-muted);
      line-height: 1.45;
    }

    .doc-title-col {
      flex: 0 0 auto;
      text-align: right;
      position: relative;
      min-width: 190px;
    }

    .doc-type-badge {
      font-size: 28px;
      font-weight: 900;
      letter-spacing: 0.08em;
      color: var(--brand-primary);
      line-height: 1;
      margin-bottom: 6px;
    }

    .doc-ref {
      font-size: 13px;
      font-weight: 700;
      color: var(--ink-strong);
    }

    /* Crisp rubber-stamp status badges */
    .doc-stamp {
      display: inline-block;
      margin-top: 12px;
      padding: 4px 14px;
      font-size: 15px;
      font-weight: 900;
      letter-spacing: 0.16em;
      text-transform: uppercase;
      border-width: 2.5px;
      border-style: double;
      border-radius: 4px;
      transform: rotate(-7deg);
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }

    .stamp-paid {
      color: #166534;
      border-color: #166534;
      background: #F0FDF4;
    }

    .stamp-estimate {
      color: #9A3412;
      border-color: #9A3412;
      background: #FFF7ED;
    }

    .stamp-overdue {
      color: #991B1B;
      border-color: #991B1B;
      background: #FEF2F2;
    }

    .stamp-void {
      color: #334155;
      border-color: #334155;
      background: #F1F5F9;
    }

    .parties-meta-grid {
      display: grid;
      grid-template-columns: 1.25fr 1fr;
      gap: 24px;
      margin-top: 20px;
      margin-bottom: 18px;
    }

    .client-box {
      padding: 12px 14px;
      background: var(--brand-tint);
      border: 1px solid var(--brand-border);
      border-left: 3px solid var(--brand-accent);
      border-radius: 4px;
    }

    .client-name {
      font-size: 15px;
      font-weight: 700;
      color: var(--ink-strong);
      margin-bottom: 2px;
    }

    .client-company {
      font-size: 12.5px;
      font-weight: 600;
      color: var(--brand-primary);
      margin-bottom: 4px;
    }

    .client-details {
      font-size: 12px;
      color: var(--brand-muted);
      line-height: 1.45;
    }

    .meta-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 12.5px;
    }

    .meta-table th {
      text-align: left;
      font-weight: 600;
      color: var(--brand-muted);
      padding: 5px 8px 5px 0;
      border-bottom: 1px solid #E2E8F0;
      width: 44%;
    }

    .meta-table td {
      text-align: right;
      font-weight: 600;
      color: var(--ink-strong);
      padding: 5px 0;
      border-bottom: 1px solid #E2E8F0;
    }

    .scope-banner {
      margin-bottom: 16px;
      padding: 10px 14px;
      border: 1px solid var(--brand-border);
      border-radius: 4px;
      background: #FFFFFF;
    }

    .scope-title {
      font-size: 13.5px;
      font-weight: 700;
      color: var(--ink-strong);
    }

    .items-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 20px;
    }

    .items-table thead {
      display: table-header-group;
    }

    .items-table thead th {
      background: var(--brand-primary);
      color: #FFFFFF;
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      padding: 9px 10px;
      text-align: left;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }

    .items-table thead th.col-num { width: 34px; text-align: center; }
    .items-table thead th.col-qty { width: 64px; text-align: right; }
    .items-table thead th.col-unit { width: 68px; text-align: center; }
    .items-table thead th.col-rate { width: 104px; text-align: right; }
    .items-table thead th.col-total { width: 112px; text-align: right; }

    .items-table tbody tr {
      border-bottom: 1px solid #E2E8F0;
      break-inside: avoid;
      page-break-inside: avoid;
    }

    .items-table tbody tr:nth-child(even) {
      background: var(--brand-tint);
    }

    .items-table tbody td {
      padding: 9px 10px;
      vertical-align: top;
    }

    .items-table tbody td.col-num {
      text-align: center;
      color: var(--brand-muted);
      font-size: 12px;
    }

    .items-table tbody td.col-qty,
    .items-table tbody td.col-rate,
    .items-table tbody td.col-total {
      text-align: right;
      white-space: nowrap;
    }

    .items-table tbody td.col-unit {
      text-align: center;
      color: var(--brand-muted);
      font-size: 12px;
    }

    .items-table tbody td.col-total {
      font-weight: 700;
      color: var(--ink-strong);
    }

    .item-desc {
      font-weight: 500;
      color: var(--ink-strong);
    }

    .item-meta {
      margin-top: 3px;
    }

    .tax-pill {
      display: inline-block;
      font-size: 10px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      padding: 1px 5px;
      border-radius: 3px;
    }

    .tax-yes {
      background: #E2E8F0;
      color: #334155;
    }

    .tax-no {
      background: #FFFFFF;
      color: var(--brand-muted);
      border: 1px solid var(--brand-border);
    }

    .summary-grid {
      display: grid;
      grid-template-columns: 1.15fr 1fr;
      gap: 22px;
      align-items: start;
      margin-bottom: 18px;
    }

    .payment-box {
      padding: 14px 16px;
      background: var(--brand-tint);
      border: 1px solid var(--brand-border);
      border-radius: 4px;
      break-inside: avoid;
      page-break-inside: avoid;
    }

    .payment-list {
      list-style: none;
      margin: 6px 0 0;
      padding: 0;
    }

    .payment-list li {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: 10px;
      padding: 5px 0;
      border-bottom: 1px dashed var(--brand-border);
      font-size: 12.5px;
    }

    .payment-list li:last-child {
      border-bottom: 0;
    }

    .pay-label {
      font-weight: 700;
      color: var(--brand-primary);
      white-space: nowrap;
    }

    .pay-value {
      color: var(--ink-strong);
      text-align: right;
      word-break: break-word;
    }

    .pay-instructions {
      margin: 8px 0 0;
      font-size: 11.5px;
      color: var(--brand-muted);
    }

    .totals-section {
      border: 1px solid var(--brand-border);
      border-radius: 4px;
      overflow: hidden;
      break-inside: avoid;
      page-break-inside: avoid;
    }

    .totals-table {
      width: 100%;
      border-collapse: collapse;
    }

    .totals-table th,
    .totals-table td {
      padding: 8px 12px;
      border-bottom: 1px solid #E2E8F0;
      font-size: 13px;
    }

    .totals-table th {
      text-align: left;
      font-weight: 600;
      color: var(--brand-muted);
    }

    .totals-table td {
      text-align: right;
      font-weight: 600;
      color: var(--ink-strong);
      white-space: nowrap;
    }

    .totals-discount td {
      color: #166534;
    }

    .totals-grand th,
    .totals-grand td {
      background: var(--brand-tint);
      color: var(--ink-strong);
      font-weight: 800;
      font-size: 14px;
      border-top: 1.5px solid var(--brand-border);
    }

    .totals-deposit th,
    .totals-deposit td {
      color: var(--brand-accent);
      font-weight: 700;
    }

    .totals-balance th,
    .totals-balance td {
      background: var(--brand-primary);
      color: #FFFFFF;
      font-size: 14.5px;
      font-weight: 800;
      border-bottom: 0;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }

    .terms-box {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
      gap: 16px;
      padding: 12px 14px;
      border: 1px solid var(--brand-border);
      border-radius: 4px;
      margin-bottom: 18px;
      break-inside: avoid;
      page-break-inside: avoid;
    }

    .terms-box p {
      margin: 0;
      font-size: 12px;
      color: var(--ink-body);
      line-height: 1.5;
    }

    .signature-row {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 32px;
      margin-top: 22px;
      padding-top: 6px;
      break-inside: avoid;
      page-break-inside: avoid;
    }

    .sig-col {
      padding-top: 26px;
      border-bottom: 1px solid var(--brand-muted);
      position: relative;
    }

    .sig-label {
      display: flex;
      justify-content: space-between;
      font-size: 11px;
      color: var(--brand-muted);
      margin-top: 5px;
    }

    .doc-footer {
      margin-top: 18px;
      padding-top: 10px;
      border-top: 1px solid #E2E8F0;
      display: flex;
      justify-content: space-between;
      font-size: 11px;
      color: var(--brand-muted);
    }

    @media print {
      html, body {
        background: #FFFFFF;
      }

      .no-print {
        display: none !important;
      }

      .sheet {
        width: auto;
        min-height: auto;
        margin: 0;
        padding: 0;
        border: 0;
        border-top: 4px solid var(--brand-primary);
        padding-top: 14px;
        box-shadow: none;
      }

      tr, .totals-section, .payment-box, .terms-box, .signature-row {
        break-inside: avoid;
        page-break-inside: avoid;
      }
    }
  </style>
</head>
<body>
  <div class="no-print" role="toolbar" aria-label="Print controls">
    <div class="toolbar-meta">
      <span class="toolbar-pill">${escapeHtml(docLabel)}</span>
      <span class="toolbar-pill">${escapeHtml(pageSizeLabel)}</span>
      <span>${escapeHtml(invoiceNumber)} · Total ${escapeHtml(fmt(totals.totalCents))}</span>
    </div>
    <button type="button" class="print-btn" onclick="window.print()">Print / Save as PDF</button>
  </div>

  <main class="sheet">
    <header class="doc-header">
      <div class="business-block">
        <h1 class="business-name">${escapeHtml(business.name || 'Contractor Business')}</h1>${business.trade ? `\n        <div class="business-trade">${escapeHtml(business.trade)}</div>` : ''}${business.license ? `\n        <div class="business-license">${escapeHtml(business.license)}</div>` : ''}
        <div class="business-contact">${business.address ? `<div>${formatMultiline(business.address)}</div>` : ''}${business.phone || business.email ? `<div>${[business.phone, business.email].filter(Boolean).map(escapeHtml).join(' · ')}</div>` : ''}</div>
      </div>
      <div class="doc-title-col">
        <div class="doc-type-badge">${escapeHtml(docLabel)}</div>
        <div class="doc-ref mono">${escapeHtml(invoiceNumber)}</div>${stampHtml ? `\n        ${stampHtml}` : ''}
      </div>
    </header>

    <section class="parties-meta-grid">
      <div class="client-box">
        <div class="section-eyebrow">${escapeHtml(clientHeading)}</div>
        <div class="client-name">${escapeHtml(client.name || 'Client')}</div>${client.company ? `\n        <div class="client-company">${escapeHtml(client.company)}</div>` : ''}
        <div class="client-details">${client.address ? `<div>${formatMultiline(client.address)}</div>` : ''}${client.phone || client.email ? `<div>${[client.phone, client.email].filter(Boolean).map(escapeHtml).join(' · ')}</div>` : ''}</div>
      </div>
      <div>
        <table class="meta-table" aria-label="Document metadata">
          <tbody>
            <tr>
              <th>${escapeHtml(docNumberLabel)}</th>
              <td class="mono">${escapeHtml(invoiceNumber)}</td>
            </tr>${invoice.issueDate ? `\n            <tr>\n              <th>Issue Date</th>\n              <td class="mono">${escapeHtml(invoice.issueDate)}</td>\n            </tr>` : ''}${invoice.dueDate ? `\n            <tr>\n              <th>${escapeHtml(dueDateLabel)}</th>\n              <td class="mono">${escapeHtml(invoice.dueDate)}</td>\n            </tr>` : ''}${invoice.jobNumber ? `\n            <tr>\n              <th>Job / PO #</th>\n              <td class="mono">${escapeHtml(invoice.jobNumber)}</td>\n            </tr>` : ''}
          </tbody>
        </table>
      </div>
    </section>

${projectBannerHtml}    <section aria-label="Line items">
      <table class="items-table">
        <thead>
          <tr>
            <th class="col-num">#</th>
            <th class="col-desc">Description</th>
            <th class="col-qty">Qty</th>${hasUnits ? '\n            <th class="col-unit">Unit</th>' : ''}
            <th class="col-rate">Unit Price</th>
            <th class="col-total">Line Total</th>
          </tr>
        </thead>
        <tbody>
${itemRowsHtml}
        </tbody>
      </table>
    </section>

    <section class="summary-grid">
      <div class="payment-box">
        <div class="section-eyebrow">Payment Instructions</div>
        <ul class="payment-list">
          ${paymentItems.join('\n          ')}
        </ul>${payment.instructions ? `\n        <p class="pay-instructions">${formatMultiline(payment.instructions)}</p>` : ''}
      </div>

      <div class="totals-section">
        <table class="totals-table" aria-label="Invoice totals">
          <tbody>
            <tr class="totals-row">
              <th>Subtotal</th>
              <td class="num">${escapeHtml(fmt(totals.subtotalCents))}</td>
            </tr>${discountRowHtml ? `\n${discountRowHtml}` : ''}
            <tr class="totals-row">
              <th>${taxCaption}</th>
              <td class="num">${escapeHtml(fmt(totals.taxCents))}</td>
            </tr>
            <tr class="totals-row totals-grand">
              <th>Grand Total</th>
              <td class="num">${escapeHtml(fmt(totals.totalCents))}</td>
            </tr>${depositRowsHtml ? `\n${depositRowsHtml}` : ''}
            <tr class="totals-row totals-balance">
              <th>${escapeHtml(balanceRowLabel)}</th>
              <td class="num">${escapeHtml(fmt(totals.balanceDueCents))}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

${notesHtml || termsHtml ? `    <section class="terms-box">\n${notesHtml}${notesHtml && termsHtml ? '\n' : ''}${termsHtml}\n    </section>\n` : ''}    <section class="signature-row" aria-label="Signatures">
      <div>
        <div class="sig-col"></div>
        <div class="sig-label">
          <span>${isEstimate ? 'Client Approval Signature' : 'Client Acceptance Signature'}</span>
          <span>Date</span>
        </div>
      </div>
      <div>
        <div class="sig-col"></div>
        <div class="sig-label">
          <span>${escapeHtml(business.name || 'Contractor')} Representative</span>
          <span>Date</span>
        </div>
      </div>
    </section>

    <footer class="doc-footer">
      <span>Thank you for your business — ${escapeHtml(business.name || 'Contractor')}</span>
      <span class="mono">${escapeHtml(invoiceNumber)} · ${escapeHtml(pageSizeLabel)}</span>
    </footer>
  </main>
</body>
</html>
`;
}
