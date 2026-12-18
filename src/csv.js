/**
 * Zero-dependency RFC-4180 CSV parser and invoice line-item mapper.
 *
 * Supports quoted fields, embedded commas, embedded newlines, escaped double
 * quotes (""), CRLF/LF line endings, and produces row-numbered errors on
 * malformed CSV input.
 */

export class CsvParseError extends Error {
  /**
   * @param {string} message
   * @param {number} row 1-based line number
   * @param {number} [column] 1-based column number
   */
  constructor(message, row, column) {
    const location = column !== undefined ? `Row ${row}, column ${column}` : `Row ${row}`;
    super(`${location}: ${message}`);
    this.name = 'CsvParseError';
    this.row = row;
    this.column = column;
  }
}

/**
 * Parse raw RFC-4180 CSV text into an array of records with 1-based start row numbers.
 *
 * @param {string} input
 * @param {object} [options]
 * @param {string} [options.delimiter=',']
 * @returns {Array<{ rowNumber: number, fields: string[] }>}
 */
export function parseCsvRecords(input, options = {}) {
  if (typeof input !== 'string') {
    throw new CsvParseError('CSV input must be a string.', 1, 1);
  }
  const delimiter = options.delimiter ?? ',';
  if (delimiter.length !== 1 || delimiter === '"' || delimiter === '\r' || delimiter === '\n') {
    throw new CsvParseError('Invalid CSV delimiter.', 1, 1);
  }

  // Strip optional UTF-8 BOM.
  const text = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
  const len = text.length;
  if (len === 0) {
    return [];
  }

  /** @type {Array<{ rowNumber: number, fields: string[] }>} */
  const records = [];
  let i = 0;
  let lineNumber = 1;

  while (i < len) {
    const recordStartRow = lineNumber;
    /** @type {string[]} */
    const fields = [];
    let colNumber = 1;

    // Parse all fields in the current record.
    while (true) {
      let field = '';
      const ch = text[i];

      if (ch === '"') {
        // Quoted field.
        const fieldStartRow = lineNumber;
        i += 1; // consume opening quote
        let closed = false;

        while (i < len) {
          const c = text[i];
          if (c === '"') {
            if (i + 1 < len && text[i + 1] === '"') {
              field += '"';
              i += 2;
            } else {
              closed = true;
              i += 1; // consume closing quote
              break;
            }
          } else {
            if (c === '\n') {
              lineNumber += 1;
            } else if (c === '\r' && text[i + 1] !== '\n') {
              lineNumber += 1;
            }
            field += c;
            i += 1;
          }
        }

        if (!closed) {
          throw new CsvParseError(
            'Unterminated quoted field (missing closing double quote).',
            fieldStartRow,
            colNumber
          );
        }

        // After a closing quote, only delimiter, line ending, or EOF is valid per RFC-4180.
        if (i < len) {
          const next = text[i];
          if (next !== delimiter && next !== '\r' && next !== '\n') {
            throw new CsvParseError(
              `Unexpected character "${next}" after closing quote.`,
              lineNumber,
              colNumber
            );
          }
        }
      } else {
        // Unquoted field.
        while (i < len) {
          const c = text[i];
          if (c === delimiter || c === '\r' || c === '\n') {
            break;
          }
          if (c === '"') {
            throw new CsvParseError(
              'Unexpected double quote inside unquoted field.',
              lineNumber,
              colNumber
            );
          }
          field += c;
          i += 1;
        }
      }

      fields.push(field);

      if (i >= len) {
        records.push({ rowNumber: recordStartRow, fields });
        break;
      }

      const sep = text[i];
      if (sep === delimiter) {
        i += 1;
        colNumber += 1;
        // Handle trailing comma at end of line or EOF: produces an empty final field.
        if (i >= len) {
          fields.push('');
          records.push({ rowNumber: recordStartRow, fields });
          break;
        }
        continue;
      }

      if (sep === '\r') {
        i += 1;
        if (i < len && text[i] === '\n') {
          i += 1;
        }
        lineNumber += 1;
        records.push({ rowNumber: recordStartRow, fields });
        break;
      }

      if (sep === '\n') {
        i += 1;
        lineNumber += 1;
        records.push({ rowNumber: recordStartRow, fields });
        break;
      }
    }
  }

  return records;
}

/**
 * Convenience wrapper returning plain 2D string array from RFC-4180 CSV text.
 * @param {string} input
 * @param {object} [options]
 * @returns {string[][]}
 */
export function parseCsv(input, options = {}) {
  return parseCsvRecords(input, options).map((r) => r.fields);
}

const HEADER_ALIASES = {
  description: ['description', 'item', 'item_description', 'service', 'name'],
  quantity: ['quantity', 'qty', 'hours', 'count'],
  unit: ['unit', 'uom', 'units'],
  unitPrice: ['unit_price', 'unitprice', 'rate', 'price', 'amount', 'cost'],
  taxable: ['taxable', 'tax', 'is_taxable'],
  lineTotal: ['line_total', 'linetotal', 'subtotal', 'total'],
};

/**
 * Normalize a CSV header name for alias matching.
 * @param {string} header
 * @returns {string}
 */
function normalizeHeader(header) {
  return header.trim().toLowerCase().replace(/[\s-]+/g, '_');
}

/**
 * Parse a boolean taxable cell value.
 * @param {string} raw
 * @param {number} rowNumber
 * @param {number} colNumber
 * @returns {boolean}
 */
function parseBooleanCell(raw, rowNumber, colNumber) {
  const normalized = raw.trim().toLowerCase();
  if (normalized === '' || normalized === 'true' || normalized === 'yes' || normalized === '1' || normalized === 'y') {
    return true;
  }
  if (normalized === 'false' || normalized === 'no' || normalized === '0' || normalized === 'n') {
    return false;
  }
  throw new CsvParseError(
    `Invalid taxable value "${raw}" (expected true/false, yes/no, or 1/0).`,
    rowNumber,
    colNumber
  );
}

/**
 * Parse a CSV string of line items into structured invoice items.
 *
 * Supported header aliases (case-insensitive):
 * - description | item | item_description | service | name (required)
 * - quantity | qty | hours | count (optional, defaults to "1")
 * - unit | uom | units (optional)
 * - unit_price | unitprice | rate | price | amount | cost (required)
 * - taxable | tax | is_taxable (optional, defaults to true)
 * - line_total | linetotal | subtotal | total (optional, passed through for --validate reconciliation)
 *
 * @param {string} csvText
 * @param {object} [options]
 * @returns {Array<{
 *   description: string,
 *   quantity: string,
 *   unit: string,
 *   unitPrice: string,
 *   taxable: boolean,
 *   lineTotal?: string
 * }>}
 */
export function parseInvoiceItemsCsv(csvText, options = {}) {
  const records = parseCsvRecords(csvText, options).filter(
    (rec) => !(rec.fields.length === 1 && rec.fields[0].trim() === '')
  );

  if (records.length === 0) {
    throw new CsvParseError('CSV file is empty.', 1, 1);
  }

  const headerRecord = records[0];
  const normalizedHeaders = headerRecord.fields.map(normalizeHeader);
  const expectedColCount = normalizedHeaders.length;

  /** @type {Record<string, number>} */
  const colIndex = {};
  for (const [canonical, aliases] of Object.entries(HEADER_ALIASES)) {
    const idx = normalizedHeaders.findIndex((h) => aliases.includes(h));
    if (idx !== -1) {
      colIndex[canonical] = idx;
    }
  }

  if (colIndex.description === undefined) {
    throw new CsvParseError(
      'Missing required "description" column in CSV header.',
      headerRecord.rowNumber
    );
  }
  if (colIndex.unitPrice === undefined) {
    throw new CsvParseError(
      'Missing required "unit_price" (or "rate"/"price") column in CSV header.',
      headerRecord.rowNumber
    );
  }

  const dataRecords = records.slice(1);
  if (dataRecords.length === 0) {
    throw new CsvParseError(
      'CSV contains a header row but no line item rows.',
      headerRecord.rowNumber
    );
  }

  return dataRecords.map((rec) => {
    if (rec.fields.length !== expectedColCount) {
      throw new CsvParseError(
        `Column count mismatch: header has ${expectedColCount} columns, row has ${rec.fields.length}.`,
        rec.rowNumber
      );
    }

    const description = rec.fields[colIndex.description].trim();
    if (!description) {
      throw new CsvParseError(
        'Line item description cannot be empty.',
        rec.rowNumber,
        colIndex.description + 1
      );
    }

    const rawPrice = rec.fields[colIndex.unitPrice].trim();
    if (!rawPrice) {
      throw new CsvParseError(
        'Line item unit_price cannot be empty.',
        rec.rowNumber,
        colIndex.unitPrice + 1
      );
    }

    const quantity =
      colIndex.quantity !== undefined && rec.fields[colIndex.quantity].trim() !== ''
        ? rec.fields[colIndex.quantity].trim()
        : '1';

    const unit =
      colIndex.unit !== undefined ? rec.fields[colIndex.unit].trim() : '';

    const taxable =
      colIndex.taxable !== undefined
        ? parseBooleanCell(
            rec.fields[colIndex.taxable],
            rec.rowNumber,
            colIndex.taxable + 1
          )
        : true;

    /** @type {{ description: string, quantity: string, unit: string, unitPrice: string, taxable: boolean, lineTotal?: string }} */
    const item = {
      description,
      quantity,
      unit,
      unitPrice: rawPrice,
      taxable,
    };

    if (colIndex.lineTotal !== undefined) {
      const rawLineTotal = rec.fields[colIndex.lineTotal].trim();
      if (rawLineTotal !== '') {
        item.lineTotal = rawLineTotal;
      }
    }

    return item;
  });
}
