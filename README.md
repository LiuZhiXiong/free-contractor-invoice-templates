# free-contractor-invoice-templates

**Zero-dependency offline HTML/CSS contractor invoice & estimate templates + Node.js CLI with strict integer-cent math.**

`Zero Runtime Dependencies` · `Node 18+ Pure ESM` · `TypeScript Declarations` · `Print-Grade US Letter & A4 CSS` · `Integer-Cent BigInt Math` · `MIT License`

Generate crisp, single-file, offline-ready invoices and estimates for US trades (Plumbing, Handyman, Electrical, Cleaning, Freelance) from built-in presets, JSON, or RFC-4180 CSV — with zero CDNs, zero Google Fonts, zero external URLs, and exact integer-cent arithmetic that eliminates IEEE-754 floating-point drift.

---

## Rendered Invoice Layout Preview

```text
+==============================================================================+
| COPPERLINE PLUMBING & MECHANICAL LLC                          INVOICE        |
| Licensed Residential & Commercial Plumbing               INV-PLB-2026-1042   |
| [CA-C36 License #948210 · Bonded & Insured ($2M GL)]          [  PAID  ]     |
| 1420 Harbor Industrial Way, Suite B, Sacramento, CA 95814                    |
+------------------------------------------------------------------------------+
| BILL TO                              | Invoice #:     INV-PLB-2026-1042      |
| Elena Martinez                       | Issue Date:    2026-04-12             |
| Martinez Residence                   | Due Date:      2026-04-26             |
| 742 Cedar Glen Court, Sacramento, CA | Job / PO #:    WO-8841                |
+------------------------------------------------------------------------------+
| # | Description                          |  Qty | Unit | Unit Price |  Total |
+---+--------------------------------------+------+------+------------+--------+
| 1 | 50-Gal Gas Water Heater [Tax]        |    1 |  ea  |    $945.00 | $945.00|
| 2 | 3/4" Type-L Copper Supply Line [Tax] |   14 |  ft  |     $18.50 | $259.00|
| 3 | Expansion Tank & Strapping Kit [Tax] |    1 | lot  |    $165.00 | $165.00|
| 4 | Master Plumber Labor [Non-Tax]       |  3.5 |  hr  |    $135.00 | $472.50|
+------------------------------------------------------------------------------+
| PAYMENT INSTRUCTIONS                 | Subtotal                    $1,841.50 |
| Venmo:  @CopperlinePlumbing          | Tax (8.25% on $1,369.00)      $112.94 |
| Zelle:  billing@copperline...example | Grand Total                 $1,954.44 |
| Check:  Copperline Plumbing LLC      | 50% Deposit                   $977.22 |
|                                      | BALANCE DUE                   $977.22 |
+==============================================================================+
```

---

## Quick Start

```bash
# 1. List the 5 built-in trade presets
npx contractor-invoice --list-presets

# 2. Generate a ready-to-print HTML invoice from a preset
npx contractor-invoice --preset plumbing --output invoice.html

# 3. Generate an A4 PDF-ready estimate with custom stamp
npx contractor-invoice --preset handyman --page-size a4 --type estimate --stamp estimate --output estimate-a4.html

# 4. Generate from JSON input
npx contractor-invoice --input examples/sample-invoice.json --output sample.html

# 5. Generate from RFC-4180 CSV line items with metadata overrides
npx contractor-invoice \
  --input examples/sample-items.csv \
  --company "Summit Fence Builders" \
  --client "Taylor Morgan" \
  --invoice-number "INV-2026-301" \
  --tax-rate 8.25 \
  --deposit-rate 50 \
  --venmo "@SummitFence" \
  --zelle "pay@summitfence.example" \
  --output fence-invoice.html

# 6. Validate schema & audit pre-computed totals in strict integer cents
npx contractor-invoice --input examples/sample-invoice.json --validate
npx contractor-invoice --input examples/sample-invoice.json --validate --json
```

Open any generated `.html` file in a browser offline and click **Print / Save as PDF** (`Ctrl/Cmd + P`). Every template includes exact `@page` dimensions (`8.5in 11in` for US Letter, `210mm 297mm` for A4), repeating `<thead>` headers, `break-inside: avoid` protection on rows/totals/payment boxes, and `print-color-adjust: exact`.

---

## 5 Ready-to-Print Trade Templates

All 5 example files in `examples/` are generated directly by the CLI and contain **zero external URLs, CDNs, or remote fonts**.

| Trade Preset | Default Type | Default Stamp | Example Totals | Offline HTML Example |
| :--- | :--- | :--- | :--- | :--- |
| `plumbing` | Invoice | `PAID` | Subtotal `$1,841.50` · Tax `$112.94` · Total `$1,954.44` · 50% Deposit `$977.22` | [examples/plumbing-invoice.html](examples/plumbing-invoice.html) |
| `handyman` | Estimate | `ESTIMATE` | Subtotal `$970.50` · Tax `$82.49` · Total `$1,052.99` · 50% Deposit `$526.50` / Bal `$526.49` | [examples/handyman-estimate.html](examples/handyman-estimate.html) |
| `electrical` | Invoice | `none` | Subtotal `$2,853.75` · Tax `$131.69` · Total `$2,985.44` · 50% Deposit `$1,492.72` | [examples/electrical-invoice.html](examples/electrical-invoice.html) |
| `cleaning` | Invoice | `PAID` | Subtotal `$634.00` · Discount `-$25.00` · Tax `$39.59` · Total `$648.59` | [examples/cleaning-invoice.html](examples/cleaning-invoice.html) |
| `freelance` | Invoice | `none` | Subtotal `$4,041.25` · Tax `$0.00` · Total `$4,041.25` · 50% Deposit `$2,020.63` / Bal `$2,020.62` | [examples/freelance-invoice.html](examples/freelance-invoice.html) |

Sample data inputs:
- JSON with pre-computed totals for `--validate`: [examples/sample-invoice.json](examples/sample-invoice.json)
- RFC-4180 CSV line items: [examples/sample-items.csv](examples/sample-items.csv)

---

## Why Integer-Cent Financial Math Matters

JavaScript floating-point math silently drifts on basic invoice math (`0.1 + 0.2 === 0.30000000000000004`, `19.99 * 100 === 1998.9999999999998`). This library:

- Parses currency strings and numbers via exact decimal string splitting into safe integer cents (`parseCents`) — never `parseFloat(x) * 100`.
- Multiplies fractional quantities (`1.5`, `2.25`, `"0.75"`) and fractional tax/deposit rates (`8.25%`, `7.875%`) using `BigInt` rational arithmetic with deterministic sign-preserving half-up rounding.
- Guarantees `depositCents + balanceDueCents === totalCents` even on odd-cent totals (e.g., `$100.01` at 50% splits cleanly into `$50.01` deposit + `$50.00` balance).
- Audits pre-computed totals via `--validate` / `validateInvoice()` and reports exact cent-level discrepancies.

---

## Programmatic API (ESM + TypeScript)

```ts
import {
  getPreset,
  calculateInvoiceTotals,
  validateInvoice,
  renderInvoiceHtml,
  parseInvoiceItemsCsv,
  formatCents,
} from 'free-contractor-invoice-templates';

const invoice = getPreset('plumbing');
invoice.invoiceNumber = 'INV-2026-9001';
invoice.stamp = 'paid';

const check = validateInvoice(invoice);
if (!check.valid) {
  throw new Error(check.errors.map((e) => e.message).join('\n'));
}

const totals = calculateInvoiceTotals(invoice);
console.log('Total:', formatCents(totals.totalCents));
console.log('50% Deposit:', formatCents(totals.depositCents));
console.log('Balance Due:', formatCents(totals.balanceDueCents));

const html = renderInvoiceHtml(invoice, { pageSize: 'letter', stamp: 'paid' });
```

### CLI Exit Codes

| Code | Meaning |
| :--- | :--- |
| `0` | Success (HTML generated or validation passed) |
| `1` | Validation failure, JSON/CSV parse error, or file I/O error |
| `2` | CLI argument or usage error |

---

## Development

```bash
npm install
npm test
npm run typecheck
npm run generate:examples
```

## License

MIT — see [LICENSE](LICENSE).

---

Need an offline mobile PWA with instant vector PDF export, client book & 1-tap Estimate -> Invoice? Try OnceBill (3 free PDF exports, $29 once, no subscription): https://oncebill.xiaomidi.fun/?utm_source=github&utm_medium=oss&utm_campaign=exp09&utm_content=contractor_invoice_templates
