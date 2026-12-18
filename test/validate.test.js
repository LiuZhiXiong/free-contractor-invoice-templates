import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { validateInvoice } from '../src/validate.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SAMPLE_JSON_PATH = path.resolve(__dirname, '../examples/sample-invoice.json');

describe('validateInvoice schema and cent-level reconciliation', () => {
  it('validates examples/sample-invoice.json with exact pre-computed totals', () => {
    const sample = JSON.parse(fs.readFileSync(SAMPLE_JSON_PATH, 'utf8'));
    const res = validateInvoice(sample);
    expect(res.valid).toBe(true);
    expect(res.errors).toEqual([]);
    expect(res.computed?.subtotalCents).toBe(32497);
    expect(res.computed?.taxCents).toBe(1980);
    expect(res.computed?.totalCents).toBe(34477);
    expect(res.computed?.depositCents).toBe(17239);
    expect(res.computed?.balanceDueCents).toBe(17238);
  });

  it('catches required schema fields and invalid enums/ranges', () => {
    const res = validateInvoice({
      type: 'receipt',
      pageSize: 'legal',
      stamp: 'draft',
      taxRate: 120,
      depositPercent: -5,
      business: { name: '' },
      client: {},
      items: [],
    });
    expect(res.valid).toBe(false);
    const codes = res.errors.map((e) => e.code);
    expect(codes).toContain('MISSING_BUSINESS_NAME');
    expect(codes).toContain('MISSING_CLIENT_NAME');
    expect(codes).toContain('MISSING_ITEMS');
    expect(codes).toContain('INVALID_TYPE');
    expect(codes).toContain('INVALID_PAGE_SIZE');
    expect(codes).toContain('INVALID_STAMP');
    expect(codes).toContain('OUT_OF_RANGE');
  });

  it('catches classic 0.1 + 0.2 floating-point drift in pre-computed totals', () => {
    const res = validateInvoice({
      business: { name: 'Float Check LLC' },
      client: { name: 'Alice' },
      items: [
        { description: 'Washer', quantity: 1, unitPrice: '0.10' },
        { description: 'Gasket', quantity: 1, unitPrice: '0.20' },
      ],
      subtotal: 0.1 + 0.2, // 0.30000000000000004
      total: '0.30',
    });
    expect(res.valid).toBe(false);
    expect(res.errors.some((e) => e.code === 'FLOAT_PRECISION_DRIFT' && e.path === 'subtotal')).toBe(
      true
    );
  });

  it('catches cent-level rounding drift on $19.99 * 3, tax, deposit, and balanceDue', () => {
    const res = validateInvoice({
      business: { name: 'Precision Trades' },
      client: { name: 'Bob' },
      items: [
        {
          description: 'Copper Elbow',
          quantity: 3,
          unitPrice: '19.99',
          lineTotal: '59.96', // 1 cent short (expected 59.97)
        },
      ],
      taxRate: 8.25,
      depositPercent: 50,
      subtotal: '59.96',
      tax: '4.94', // expected 4.95 (5997 * 825 / 10000 = 494.7525 -> 495)
      total: '64.90', // expected 64.92
      deposit: '32.45', // expected 32.46
      balanceDue: '32.45', // expected 32.46
    });
    expect(res.valid).toBe(false);
    const byPath = Object.fromEntries(res.errors.map((e) => [e.path, e]));
    expect(byPath['items[0].lineTotal'].code).toBe('LINE_TOTAL_MISMATCH');
    expect(byPath['items[0].lineTotal'].expectedCents).toBe(5997);
    expect(byPath['items[0].lineTotal'].actualCents).toBe(5996);
    expect(byPath.subtotal.code).toBe('SUBTOTAL_MISMATCH');
    expect(byPath.tax.code).toBe('TAX_MISMATCH');
    expect(byPath.tax.expectedCents).toBe(495);
    expect(byPath.total.code).toBe('TOTAL_MISMATCH');
    expect(byPath.deposit.code).toBe('DEPOSIT_MISMATCH');
    expect(byPath.balanceDue.code).toBe('BALANCE_DUE_MISMATCH');
  });

  it('rejects >2 decimal unit prices and conflicting discount fields', () => {
    const res = validateInvoice({
      business: { name: 'A' },
      client: { name: 'B' },
      items: [{ description: 'Valve', quantity: 1, unitPrice: '12.345' }],
      discountAmount: '5.00',
      discountPercent: 10,
    });
    expect(res.valid).toBe(false);
    const codes = res.errors.map((e) => e.code);
    expect(codes).toContain('PRECISION_EXCEEDED');
    expect(codes).toContain('CONFLICTING_DISCOUNT');
  });
});
