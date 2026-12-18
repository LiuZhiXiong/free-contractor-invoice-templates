import { describe, expect, it } from 'vitest';
import { CsvParseError, parseCsv, parseInvoiceItemsCsv } from '../src/csv.js';

describe('RFC-4180 CSV parser and invoice line-item mapper', () => {
  it('parses quoted fields, embedded commas, escaped quotes, embedded newlines, and CRLF', () => {
    const csv =
      '\uFEFFdescription,qty,unit,rate,taxable\r\n' +
      '"Pipe, 3/4"" Copper ""Type L""",12.5,ft,$18.50,yes\r\n' +
      '"Labor:\r\nPressure test & cleanup",2,hr,135.00,no\r\n';

    const rows = parseCsv(csv);
    expect(rows).toHaveLength(3);
    expect(rows[1][0]).toBe('Pipe, 3/4" Copper "Type L"');
    expect(rows[2][0]).toBe('Labor:\r\nPressure test & cleanup');

    const items = parseInvoiceItemsCsv(csv);
    expect(items).toEqual([
      {
        description: 'Pipe, 3/4" Copper "Type L"',
        quantity: '12.5',
        unit: 'ft',
        unitPrice: '$18.50',
        taxable: true,
      },
      {
        description: 'Labor:\r\nPressure test & cleanup',
        quantity: '2',
        unit: 'hr',
        unitPrice: '135.00',
        taxable: false,
      },
    ]);
  });

  it('maps header aliases and optional line_total column', () => {
    const csv = [
      'Service,Hours,UOM,Price,Is Taxable,Line Total',
      'Panel Diagnostics,1.5,hr,140.00,0,210.00',
      'GFCI Breaker,,ea,48.50,1,48.50',
    ].join('\n');

    const items = parseInvoiceItemsCsv(csv);
    expect(items[0]).toEqual({
      description: 'Panel Diagnostics',
      quantity: '1.5',
      unit: 'hr',
      unitPrice: '140.00',
      taxable: false,
      lineTotal: '210.00',
    });
    expect(items[1].quantity).toBe('1');
    expect(items[1].taxable).toBe(true);
  });

  it('throws clear row-numbered CsvParseError on malformed CSV', () => {
    // Unterminated quote on row 2
    try {
      parseCsv('a,b\n"unterminated,2');
      expect.unreachable('should have thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(CsvParseError);
      expect(err.row).toBe(2);
      expect(err.message).toMatch(/Row 2/);
    }

    // Unexpected char after closing quote on row 2
    expect(() => parseCsv('a,b\n"ok"extra,2')).toThrowError(/Row 2/);

    // Quote inside unquoted field on row 2
    expect(() => parseCsv('a,b\nabc"def,2')).toThrowError(/Row 2/);

    // Column count mismatch on row 3
    expect(() =>
      parseInvoiceItemsCsv('description,qty,unit_price\nItem 1,1,10.00\nBroken,1')
    ).toThrowError(/Row 3/);

    // Invalid taxable flag on row 2
    expect(() =>
      parseInvoiceItemsCsv('description,unit_price,taxable\nItem 1,10.00,maybe')
    ).toThrowError(/Row 2/);

    // Missing required column
    expect(() => parseInvoiceItemsCsv('description,qty\nItem 1,2')).toThrowError(/unit_price/);
  });
});
