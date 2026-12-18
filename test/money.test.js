import { describe, expect, it } from 'vitest';
import {
  MoneyError,
  calculateInvoiceTotals,
  calculatePercentageCents,
  divRoundHalfUp,
  formatCents,
  multiplyCentsByDecimal,
  parseCents,
} from '../src/money.js';

describe('strict integer-cent money engine', () => {
  it('avoids classic IEEE-754 floating-point drift (0.1 + 0.2 and $19.99 * 3)', () => {
    expect(parseCents('0.1') + parseCents('0.2')).toBe(30);
    expect(formatCents(parseCents(0.1) + parseCents(0.2))).toBe('$0.30');

    const unit = parseCents('19.99');
    expect(unit).toBe(1999);
    const total = multiplyCentsByDecimal(unit, 3);
    expect(total).toBe(5997);
    expect(formatCents(total)).toBe('$59.97');
  });

  it('parses formatted strings, currency symbols, negatives, and scientific notation', () => {
    expect(parseCents('129.99')).toBe(12999);
    expect(parseCents('$1,250.50')).toBe(125050);
    expect(parseCents('-10.00')).toBe(-1000);
    expect(parseCents('-$10.00')).toBe(-1000);
    expect(parseCents('$-10.00')).toBe(-1000);
    expect(parseCents('€2,400.5', { currencySymbol: '€' })).toBe(240050);
    expect(parseCents(1e-2)).toBe(1);
    expect(parseCents(0)).toBe(0);
    expect(parseCents(-0)).toBe(0);
  });

  it('rejects invalid monetary inputs and >2 decimal precision', () => {
    expect(() => parseCents('12.345')).toThrowError(MoneyError);
    expect(() => parseCents(0.1 + 0.2)).toThrowError(MoneyError);
    expect(() => parseCents('NaN')).toThrowError(MoneyError);
    expect(() => parseCents(Number.NaN)).toThrowError(MoneyError);
    expect(() => parseCents(Number.POSITIVE_INFINITY)).toThrowError(MoneyError);
    expect(() => parseCents('1,23.00')).toThrowError(MoneyError);
    expect(() => parseCents('-5.00', { allowNegative: false })).toThrowError(MoneyError);
  });

  it('applies sign-preserving half-up rounding in BigInt arithmetic', () => {
    expect(divRoundHalfUp(5n, 2n)).toBe(3);
    expect(divRoundHalfUp(-5n, 2n)).toBe(-3);
    expect(divRoundHalfUp(4n, 2n)).toBe(2);
    expect(divRoundHalfUp(10001n * 50n, 100n)).toBe(5001);
    expect(divRoundHalfUp(-10001n * 50n, 100n)).toBe(-5001);
  });

  it('handles fractional quantities and fractional tax rates exactly', () => {
    expect(multiplyCentsByDecimal(parseCents('125.00'), 1.5)).toBe(18750);
    expect(multiplyCentsByDecimal(parseCents('85.50'), 2.25)).toBe(19238);
    expect(multiplyCentsByDecimal(parseCents('100.00'), '0.75')).toBe(7500);

    expect(calculatePercentageCents(123456, 8.25)).toBe(10185);
    expect(calculatePercentageCents(100000, '7.875')).toBe(7875);
    expect(calculatePercentageCents(10001, 50)).toBe(5001);
  });

  it('preserves depositCents + balanceDueCents === totalCents on odd-cent totals', () => {
    const totals = calculateInvoiceTotals({
      business: { name: 'Test Co' },
      client: { name: 'Client Co' },
      items: [{ description: 'Odd-cent part', quantity: 1, unitPrice: '100.01' }],
      taxRate: 0,
      depositPercent: 50,
    });

    expect(totals.totalCents).toBe(10001);
    expect(totals.depositCents).toBe(5001);
    expect(totals.balanceDueCents).toBe(5000);
    expect(totals.depositCents + totals.balanceDueCents).toBe(totals.totalCents);

    // Exhaustive invariant sweep across odd & even cent totals and rates.
    for (const cents of [1, 3, 99, 101, 999, 10001, 123457]) {
      for (const pct of [0, 25, 33.33, 50, 66.67, 100]) {
        const res = calculateInvoiceTotals({
          business: { name: 'A' },
          client: { name: 'B' },
          items: [{ description: 'Item', quantity: 1, unitPriceCents: cents }],
          taxRate: 8.25,
          depositPercent: pct,
        });
        expect(res.depositCents + res.balanceDueCents).toBe(res.totalCents);
        expect(res.depositCents).toBeGreaterThanOrEqual(0);
        expect(res.balanceDueCents).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it('calculates flat and percentage discounts with mixed taxable items', () => {
    const flatDiscount = calculateInvoiceTotals({
      business: { name: 'A' },
      client: { name: 'B' },
      items: [
        { description: 'Materials', quantity: 1, unitPrice: '200.00', taxable: true },
        { description: 'Permit', quantity: 1, unitPrice: '100.00', taxable: false },
      ],
      discountAmount: '30.00',
      taxRate: 10,
      depositPercent: 50,
    });
    // Taxable share of $30 discount is 200/300 * 30 = $20 -> taxable base $180 -> 10% tax = $18.
    expect(flatDiscount.subtotalCents).toBe(30000);
    expect(flatDiscount.discountCents).toBe(3000);
    expect(flatDiscount.taxableBaseCents).toBe(18000);
    expect(flatDiscount.taxCents).toBe(1800);
    expect(flatDiscount.totalCents).toBe(28800);
    expect(flatDiscount.depositCents).toBe(14400);
    expect(flatDiscount.balanceDueCents).toBe(14400);

    const pctDiscount = calculateInvoiceTotals({
      business: { name: 'A' },
      client: { name: 'B' },
      items: [{ description: 'Work', quantity: 2, unitPrice: '125.00', taxable: true }],
      discount: { type: 'percent', value: 10, label: 'Veteran Discount (10%)' },
      taxRate: 8,
    });
    expect(pctDiscount.discountCents).toBe(2500);
    expect(pctDiscount.discountLabel).toBe('Veteran Discount (10%)');
    expect(pctDiscount.taxableBaseCents).toBe(22500);
    expect(pctDiscount.taxCents).toBe(1800);
    expect(pctDiscount.totalCents).toBe(24300);
  });

  it('formats cents with thousands separators, negative sign, and custom currency', () => {
    expect(formatCents(0)).toBe('$0.00');
    expect(formatCents(5)).toBe('$0.05');
    expect(formatCents(125050)).toBe('$1,250.50');
    expect(formatCents(123456789)).toBe('$1,234,567.89');
    expect(formatCents(-5000)).toBe('-$50.00');
    expect(formatCents(5000, { currencySymbol: '€', showPlus: true })).toBe('+€50.00');
    expect(() => formatCents(12.5)).toThrowError(MoneyError);
  });
});
