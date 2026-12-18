import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { PRESET_NAMES, getPreset } from '../src/presets.js';
import { escapeHtml, renderInvoiceHtml } from '../src/render.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const EXAMPLES_DIR = path.resolve(__dirname, '../examples');

describe('HTML renderer, print CSS, presets, and XSS escaping', () => {
  it('renders all 5 presets with print-grade CSS, Venmo/Zelle notes, deposits, and zero external URLs', () => {
    expect(PRESET_NAMES).toEqual([
      'plumbing',
      'handyman',
      'electrical',
      'cleaning',
      'freelance',
    ]);

    for (const name of PRESET_NAMES) {
      const preset = getPreset(name);
      const html = renderInvoiceHtml(preset);

      // Zero external URLs, CDNs, or external stylesheets/scripts.
      expect(html).not.toMatch(/https?:\/\//i);
      expect(html).not.toMatch(/<link\b/i);
      expect(html).not.toMatch(/<script\s+src=/i);
      expect(html).not.toMatch(/@import/i);

      // Required print CSS rules.
      expect(html).toContain('@media print');
      expect(html).toContain('size: 8.5in 11in;');
      expect(html).toContain('display: table-header-group;');
      expect(html).toContain('break-inside: avoid;');
      expect(html).toContain('print-color-adjust: exact;');
      expect(html).toContain('window.print()');

      // Required sections: deposit, balance due, Venmo, Zelle, check.
      expect(html).toContain('50% Deposit');
      expect(html).toContain('Balance Due');
      expect(html).toContain('Venmo');
      expect(html).toContain('Zelle');
      expect(html).toContain('Check Payable To');
      expect(html).toContain('tabular-nums');
    }

    // Specific preset showcases: PAID stamp, ESTIMATE stamp, Discount line.
    expect(renderInvoiceHtml(getPreset('plumbing'))).toContain('stamp-paid');
    expect(renderInvoiceHtml(getPreset('handyman'))).toContain('stamp-estimate');
    expect(renderInvoiceHtml(getPreset('cleaning'))).toContain('totals-discount');
  });

  it('supports A4 page size and all stamp variants', () => {
    const preset = getPreset('electrical');
    const a4Overdue = renderInvoiceHtml(preset, {
      pageSize: 'a4',
      stamp: 'overdue',
    });
    expect(a4Overdue).toContain('size: 210mm 297mm;');
    expect(a4Overdue).toContain('A4 (210 × 297 mm)');
    expect(a4Overdue).toContain('stamp-overdue');
    expect(a4Overdue).toContain('>OVERDUE<');

    const voidDoc = renderInvoiceHtml(preset, { stamp: 'void' });
    expect(voidDoc).toContain('stamp-void');
    expect(voidDoc).toContain('>VOID<');
  });

  it('strictly escapes XSS payloads and blocks </style> breakout across all fields', () => {
    const xss = `<script>alert('xss')</script><img src=x onerror="alert(1)">`;
    const styleBreakout = `</style><script>alert('style')</script>`;

    expect(escapeHtml(`& < > " '`)).toBe('&amp; &lt; &gt; &quot; &#39;');

    const html = renderInvoiceHtml({
      invoiceNumber: `INV-${xss}`,
      projectTitle: `Scope ${xss}`,
      theme: {
        primary: styleBreakout,
        accent: `red; } ${styleBreakout}`,
      },
      business: {
        name: `Acme ${xss}`,
        trade: `Trade ${xss}`,
        license: `Lic ${xss}`,
        address: `123 Main ${xss}`,
        phone: `555 ${xss}`,
        email: `a@b.example ${xss}`,
      },
      client: {
        name: `Client ${xss}`,
        company: `Corp ${xss}`,
        address: `456 Oak ${xss}`,
      },
      items: [
        {
          description: `Item ${xss} ${styleBreakout}`,
          quantity: 1,
          unit: `ea ${xss}`,
          unitPrice: '100.00',
        },
      ],
      payment: {
        venmo: `@pay${xss}`,
        zelle: `z${xss}`,
        checkPayableTo: `Check ${xss}`,
        instructions: `Memo ${xss}`,
      },
      notes: `Notes ${xss}`,
      terms: `Terms ${xss}`,
    });

    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<img src=x');
    expect(html).not.toContain(`</style><script>`);
    expect(html).toContain('&lt;script&gt;alert(&#39;xss&#39;)&lt;/script&gt;');
    // Fallback safe hex palette applied instead of malicious style input.
    expect(html).toContain('--brand-primary: #1B365D;');
  });

  it('verifies all 5 generated examples/*.html files are self-contained with zero external URLs', () => {
    const exampleFiles = [
      'plumbing-invoice.html',
      'handyman-estimate.html',
      'electrical-invoice.html',
      'cleaning-invoice.html',
      'freelance-invoice.html',
    ];

    for (const file of exampleFiles) {
      const fullPath = path.join(EXAMPLES_DIR, file);
      expect(fs.existsSync(fullPath)).toBe(true);
      const html = fs.readFileSync(fullPath, 'utf8');
      expect(html.length).toBeGreaterThan(2000);
      expect(html).not.toMatch(/https?:\/\//i);
      expect(html).toContain('@media print');
      expect(html).toContain('Venmo');
      expect(html).toContain('Zelle');
      expect(html).toContain('50% Deposit');
      expect(html).toContain('Balance Due');
    }
  });
});
