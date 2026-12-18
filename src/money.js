/**
 * Strict integer-cent financial arithmetic engine.
 *
 * Uses pure decimal string parsing and BigInt rational arithmetic with
 * deterministic sign-preserving half-up rounding. Never uses floating-point
 * arithmetic for monetary totals.
 */

const MAX_SAFE_BIGINT = BigInt(Number.MAX_SAFE_INTEGER);
const MIN_SAFE_BIGINT = BigInt(Number.MIN_SAFE_INTEGER);

/**
 * Custom error for monetary parsing and arithmetic failures.
 */
export class MoneyError extends Error {
  /**
   * @param {string} code
   * @param {string} message
   */
  constructor(code, message) {
    super(message);
    this.name = 'MoneyError';
    this.code = code;
  }
}

/**
 * Convert a BigInt to a safe JS integer or throw an overflow MoneyError.
 * @param {bigint} value
 * @param {string} [label]
 * @returns {number}
 */
export function bigIntToSafeInt(value, label = 'amount') {
  if (value > MAX_SAFE_BIGINT || value < MIN_SAFE_BIGINT) {
    throw new MoneyError(
      'OVERFLOW',
      `${label} exceeds JavaScript safe integer cent range.`
    );
  }
  return Number(value);
}

/**
 * Expand a finite number's string form (including scientific notation like 1e-2)
 * into a plain base-10 decimal string without floating-point arithmetic.
 * @param {number} num
 * @returns {string}
 */
function numberToDecimalString(num) {
  if (!Number.isFinite(num)) {
    throw new MoneyError('INVALID_NUMBER', `Expected a finite number, got ${num}.`);
  }
  if (Object.is(num, -0) || num === 0) {
    return '0';
  }
  const str = String(num);
  if (!/[eE]/.test(str)) {
    return str;
  }
  const sign = str.startsWith('-') ? '-' : '';
  const unsigned = sign ? str.slice(1) : str;
  const [mantissa, expPart] = unsigned.split(/[eE]/);
  const exp = Number.parseInt(expPart, 10);
  const [intDigits, fracDigits = ''] = mantissa.split('.');
  const digits = intDigits + fracDigits;
  const decimalPos = intDigits.length + exp;

  if (decimalPos <= 0) {
    return `${sign}0.${'0'.repeat(-decimalPos)}${digits}`;
  }
  if (decimalPos >= digits.length) {
    return `${sign}${digits}${'0'.repeat(decimalPos - digits.length)}`;
  }
  return `${sign}${digits.slice(0, decimalPos)}.${digits.slice(decimalPos)}`;
}

/**
 * Escape special regex characters in a literal string.
 * @param {string} str
 * @returns {string}
 */
function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Normalize and validate a decimal string (optional commas, optional sign).
 * @param {string|number} value
 * @param {object} [options]
 * @param {string} [options.label='value']
 * @param {boolean} [options.allowNegative=true]
 * @param {boolean} [options.allowPercent=false]
 * @param {number} [options.maxDecimals]
 * @returns {{ sign: bigint, numerator: bigint, denominator: bigint, decimals: number, intPart: string, fracPart: string }}
 */
export function parseDecimalToRational(value, options = {}) {
  const {
    label = 'value',
    allowNegative = true,
    allowPercent = false,
    maxDecimals,
  } = options;

  let raw;
  if (typeof value === 'number') {
    raw = numberToDecimalString(value);
  } else if (typeof value === 'string') {
    raw = value.trim();
  } else {
    throw new MoneyError(
      'INVALID_TYPE',
      `${label} must be a string or finite number.`
    );
  }

  if (raw.length === 0) {
    throw new MoneyError('EMPTY_VALUE', `${label} cannot be empty.`);
  }

  if (allowPercent && raw.endsWith('%')) {
    raw = raw.slice(0, -1).trim();
  }

  let sign = 1n;
  if (raw.startsWith('-')) {
    sign = -1n;
    raw = raw.slice(1).trim();
  } else if (raw.startsWith('+')) {
    raw = raw.slice(1).trim();
  }

  // Validate comma grouping if commas are present (e.g. 1,250.50).
  if (raw.includes(',')) {
    const [intSegment, fracSegment] = raw.split('.');
    if (fracSegment !== undefined && fracSegment.includes(',')) {
      throw new MoneyError(
        'INVALID_FORMAT',
        `${label} has invalid comma placement: "${value}".`
      );
    }
    if (!/^\d{1,3}(?:,\d{3})+$/.test(intSegment)) {
      throw new MoneyError(
        'INVALID_FORMAT',
        `${label} has malformed thousands separators: "${value}".`
      );
    }
    raw = raw.replace(/,/g, '');
  }

  const match = /^(\d+)?(?:\.(\d+))?$/.exec(raw);
  if (!match || (!match[1] && !match[2])) {
    throw new MoneyError(
      'INVALID_FORMAT',
      `${label} is not a valid decimal number: "${value}".`
    );
  }

  const intPart = match[1] ?? '0';
  const fracPart = match[2] ?? '';

  if (maxDecimals !== undefined && fracPart.length > maxDecimals) {
    throw new MoneyError(
      'PRECISION_EXCEEDED',
      `${label} ("${value}") has ${fracPart.length} decimal places; maximum allowed is ${maxDecimals}.`
    );
  }

  const digits = BigInt(intPart + fracPart);
  const numerator = digits === 0n ? 0n : sign * digits;

  if (!allowNegative && numerator < 0n) {
    throw new MoneyError(
      'NEGATIVE_NOT_ALLOWED',
      `${label} cannot be negative: "${value}".`
    );
  }

  const denominator = 10n ** BigInt(fracPart.length);
  return {
    sign: numerator < 0n ? -1n : 1n,
    numerator,
    denominator,
    decimals: fracPart.length,
    intPart,
    fracPart,
  };
}

/**
 * Parse a monetary dollar/unit amount into exact safe integer cents.
 * Accepts strings like "129.99", "$1,250.50", "-10.00", "-$10.00" or finite numbers.
 * Never uses parseFloat(x) * 100.
 *
 * @param {string|number} value
 * @param {object} [options]
 * @param {string} [options.label='amount']
 * @param {boolean} [options.allowNegative=true]
 * @param {string} [options.currencySymbol='$']
 * @returns {number} Safe integer cents
 */
export function parseCents(value, options = {}) {
  const {
    label = 'amount',
    allowNegative = true,
    currencySymbol = '$',
  } = options;

  let cleaned = value;
  if (typeof value === 'string') {
    let s = value.trim();
    if (s.length === 0) {
      throw new MoneyError('EMPTY_VALUE', `${label} cannot be empty.`);
    }

    // Extract leading sign if before currency symbol (e.g. "-$10.00").
    let leadingSign = '';
    if (s.startsWith('-') || s.startsWith('+')) {
      leadingSign = s[0];
      s = s.slice(1).trim();
    }

    // Strip configured currency symbol or common currency prefixes.
    const symbols = [currencySymbol, '$', '€', '£', '¥', 'USD', 'CAD', 'AUD', 'GBP', 'EUR']
      .filter((sym) => typeof sym === 'string' && sym.length > 0);
    // Sort longest first so "USD" matches before "$", etc.
    const uniqueSymbols = [...new Set(symbols)].sort((a, b) => b.length - a.length);
    for (const sym of uniqueSymbols) {
      const re = new RegExp(`^${escapeRegExp(sym)}\\s*`);
      if (re.test(s)) {
        s = s.replace(re, '');
        break;
      }
    }

    // Support sign after currency symbol (e.g. "$-10.00").
    if (!leadingSign && (s.startsWith('-') || s.startsWith('+'))) {
      leadingSign = s[0];
      s = s.slice(1).trim();
    }

    cleaned = `${leadingSign}${s}`;
  }

  const parsed = parseDecimalToRational(cleaned, {
    label,
    allowNegative,
    allowPercent: false,
    maxDecimals: 2,
  });

  const fracPadded = parsed.fracPart.padEnd(2, '0');
  const absCents = BigInt(parsed.intPart) * 100n + BigInt(fracPadded);
  const signedCents = parsed.numerator < 0n ? -absCents : absCents;
  return bigIntToSafeInt(signedCents, label);
}

/**
 * Exact BigInt division with sign-preserving half-up rounding (half away from zero).
 *
 * Examples:
 * - 5 / 2 => 3
 * - -5 / 2 => -3
 * - 10001 * 50 / 100 => 5001
 *
 * @param {bigint} numerator
 * @param {bigint} denominator Must be > 0n
 * @returns {bigint}
 */
export function divRoundHalfUpBigInt(numerator, denominator) {
  if (denominator <= 0n) {
    throw new MoneyError('INVALID_DENOMINATOR', 'Denominator must be positive.');
  }
  if (numerator === 0n) {
    return 0n;
  }
  const sign = numerator < 0n ? -1n : 1n;
  const absNum = numerator < 0n ? -numerator : numerator;
  let quotient = absNum / denominator;
  const remainder = absNum % denominator;
  if (remainder * 2n >= denominator) {
    quotient += 1n;
  }
  return sign * quotient;
}

/**
 * Exact BigInt division with sign-preserving half-up rounding returning safe integer.
 * @param {bigint} numerator
 * @param {bigint} denominator
 * @param {string} [label]
 * @returns {number}
 */
export function divRoundHalfUp(numerator, denominator, label = 'amount') {
  return bigIntToSafeInt(divRoundHalfUpBigInt(numerator, denominator), label);
}

/**
 * Multiply an integer cent amount by an exact decimal quantity (e.g. 1.5, 2.25, "0.75").
 * @param {number} unitPriceCents Safe integer cents
 * @param {string|number} quantity Exact decimal multiplier
 * @param {object} [options]
 * @returns {number} Rounded safe integer cents
 */
export function multiplyCentsByDecimal(unitPriceCents, quantity, options = {}) {
  const { label = 'line total', allowNegative = false } = options;
  if (!Number.isSafeInteger(unitPriceCents)) {
    throw new MoneyError('INVALID_CENTS', 'unitPriceCents must be a safe integer.');
  }
  const qty = parseDecimalToRational(quantity, {
    label: 'quantity',
    allowNegative,
  });
  return divRoundHalfUp(BigInt(unitPriceCents) * qty.numerator, qty.denominator, label);
}

/**
 * Calculate a percentage of an integer cent amount (e.g. 8.25% tax, 50% deposit)
 * using exact BigInt rational arithmetic and half-up rounding.
 *
 * @param {number} baseCents Safe integer cents
 * @param {string|number} percent Percentage value (0..100, e.g. 8.25 or "7.875")
 * @param {object} [options]
 * @returns {number} Rounded safe integer cents
 */
export function calculatePercentageCents(baseCents, percent, options = {}) {
  const { label = 'percentage amount', allowNegative = false } = options;
  if (!Number.isSafeInteger(baseCents)) {
    throw new MoneyError('INVALID_CENTS', 'baseCents must be a safe integer.');
  }
  const pct = parseDecimalToRational(percent, {
    label: 'percentage',
    allowNegative,
    allowPercent: true,
  });
  return divRoundHalfUp(BigInt(baseCents) * pct.numerator, pct.denominator * 100n, label);
}

/**
 * Format safe integer cents as currency string with thousands separators.
 * Examples: 125050 -> "$1,250.50", -5000 -> "-$50.00", 0 -> "$0.00".
 *
 * @param {number} cents Safe integer cents
 * @param {object} [options]
 * @param {string} [options.currencySymbol='$']
 * @param {boolean} [options.showPlus=false]
 * @returns {string}
 */
export function formatCents(cents, options = {}) {
  if (!Number.isSafeInteger(cents)) {
    throw new MoneyError('INVALID_CENTS', `cents must be a safe integer, got ${cents}.`);
  }
  const { currencySymbol = '$', showPlus = false } = options;
  const big = BigInt(cents);
  const isNegative = big < 0n;
  const abs = isNegative ? -big : big;
  const dollars = abs / 100n;
  const remainder = abs % 100n;

  const dollarsWithCommas = dollars
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const centsPadded = remainder.toString().padStart(2, '0');
  const signPrefix = isNegative ? '-' : showPlus && big > 0n ? '+' : '';

  return `${signPrefix}${currencySymbol}${dollarsWithCommas}.${centsPadded}`;
}

/**
 * Format a decimal rate or quantity cleanly without trailing noise.
 * @param {string|number} value
 * @returns {string}
 */
export function formatDecimal(value) {
  const parsed = parseDecimalToRational(value, { allowNegative: true, allowPercent: true });
  const sign = parsed.numerator < 0n ? '-' : '';
  const intTrimmed = parsed.intPart.replace(/^0+(?=\d)/, '') || '0';
  const fracTrimmed = parsed.fracPart.replace(/0+$/, '');
  return fracTrimmed.length > 0 ? `${sign}${intTrimmed}.${fracTrimmed}` : `${sign}${intTrimmed}`;
}

/**
 * Resolve an item's unit price in integer cents from either unitPriceCents or unitPrice.
 * @param {object} item
 * @param {string} currencySymbol
 * @param {number} index
 * @returns {number}
 */
function resolveItemUnitPriceCents(item, currencySymbol, index) {
  if (item.unitPriceCents !== undefined) {
    if (!Number.isSafeInteger(item.unitPriceCents) || item.unitPriceCents < 0) {
      throw new MoneyError(
        'INVALID_CENTS',
        `items[${index}].unitPriceCents must be a non-negative safe integer.`
      );
    }
    return item.unitPriceCents;
  }
  return parseCents(item.unitPrice, {
    label: `items[${index}].unitPrice`,
    allowNegative: false,
    currencySymbol,
  });
}

/**
 * Compute all financial totals for an invoice/estimate strictly in integer cents.
 * Guarantees depositCents + balanceDueCents === totalCents.
 *
 * @param {object} invoice
 * @returns {{
 *   currencySymbol: string,
 *   items: Array<{
 *     index: number,
 *     description: string,
 *     quantity: string,
 *     unit: string,
 *     unitPriceCents: number,
 *     taxable: boolean,
 *     lineTotalCents: number
 *   }>,
 *   subtotalCents: number,
 *   taxableSubtotalCents: number,
 *   nonTaxableSubtotalCents: number,
 *   discountCents: number,
 *   discountLabel: string,
 *   taxableBaseCents: number,
 *   taxRate: string,
 *   taxCents: number,
 *   totalCents: number,
 *   depositPercent: string,
 *   depositCents: number,
 *   balanceDueCents: number
 * }}
 */
export function calculateInvoiceTotals(invoice) {
  if (!invoice || typeof invoice !== 'object') {
    throw new MoneyError('INVALID_INVOICE', 'Invoice must be an object.');
  }
  if (!Array.isArray(invoice.items) || invoice.items.length === 0) {
    throw new MoneyError('EMPTY_ITEMS', 'Invoice must contain at least one line item.');
  }

  const currencySymbol =
    typeof invoice.currencySymbol === 'string' && invoice.currencySymbol.trim().length > 0
      ? invoice.currencySymbol.trim()
      : '$';

  let subtotalBig = 0n;
  let taxableSubtotalBig = 0n;
  let nonTaxableSubtotalBig = 0n;

  const computedItems = invoice.items.map((item, index) => {
    if (!item || typeof item !== 'object') {
      throw new MoneyError('INVALID_ITEM', `items[${index}] must be an object.`);
    }
    const qtyValue = item.quantity ?? 1;
    const parsedQty = parseDecimalToRational(qtyValue, {
      label: `items[${index}].quantity`,
      allowNegative: false,
    });
    const unitPriceCents = resolveItemUnitPriceCents(item, currencySymbol, index);
    const lineTotalBig = divRoundHalfUpBigInt(
      BigInt(unitPriceCents) * parsedQty.numerator,
      parsedQty.denominator
    );
    const lineTotalCents = bigIntToSafeInt(lineTotalBig, `items[${index}].lineTotal`);
    const taxable = item.taxable !== false;

    subtotalBig += lineTotalBig;
    if (taxable) {
      taxableSubtotalBig += lineTotalBig;
    } else {
      nonTaxableSubtotalBig += lineTotalBig;
    }

    return {
      index,
      description: String(item.description ?? ''),
      quantity: formatDecimal(qtyValue),
      unit: typeof item.unit === 'string' ? item.unit : '',
      unitPriceCents,
      taxable,
      lineTotalCents,
    };
  });

  const subtotalCents = bigIntToSafeInt(subtotalBig, 'subtotal');
  const taxableSubtotalCents = bigIntToSafeInt(taxableSubtotalBig, 'taxableSubtotal');
  const nonTaxableSubtotalCents = bigIntToSafeInt(nonTaxableSubtotalBig, 'nonTaxableSubtotal');

  // Optional discount: supports discountPercent, discountAmount/discountCents,
  // or discount: { type: 'percent' | 'flat', value, label }.
  let discountCents = 0;
  let discountLabel = 'Discount';

  const hasDiscountPercent =
    invoice.discountPercent !== undefined &&
    invoice.discountPercent !== null &&
    invoice.discountPercent !== '';
  const hasDiscountAmount =
    invoice.discountAmount !== undefined &&
    invoice.discountAmount !== null &&
    invoice.discountAmount !== '';
  const hasDiscountCents =
    invoice.discountCents !== undefined && invoice.discountCents !== null;
  const hasDiscountObj =
    invoice.discount !== undefined &&
    invoice.discount !== null &&
    typeof invoice.discount === 'object';

  if (hasDiscountObj) {
    const { type, value, label } = invoice.discount;
    if (type === 'percent') {
      const pct = parseDecimalToRational(value, {
        label: 'discount.value',
        allowNegative: false,
        allowPercent: true,
      });
      if (pct.numerator > 100n * pct.denominator) {
        throw new MoneyError('INVALID_DISCOUNT', 'Discount percentage cannot exceed 100%.');
      }
      discountCents = calculatePercentageCents(subtotalCents, value, {
        label: 'discount',
      });
      discountLabel = label || `Discount (${formatDecimal(value)}%)`;
    } else if (type === 'flat') {
      discountCents = parseCents(value, {
        label: 'discount.value',
        allowNegative: false,
        currencySymbol,
      });
      discountLabel = label || 'Discount';
    } else {
      throw new MoneyError(
        'INVALID_DISCOUNT',
        `discount.type must be "percent" or "flat", got "${type}".`
      );
    }
  } else if (hasDiscountPercent) {
    const pct = parseDecimalToRational(invoice.discountPercent, {
      label: 'discountPercent',
      allowNegative: false,
      allowPercent: true,
    });
    if (pct.numerator > 100n * pct.denominator) {
      throw new MoneyError('INVALID_DISCOUNT', 'discountPercent cannot exceed 100%.');
    }
    discountCents = calculatePercentageCents(subtotalCents, invoice.discountPercent, {
      label: 'discount',
    });
    discountLabel = `Discount (${formatDecimal(invoice.discountPercent)}%)`;
  } else if (hasDiscountCents) {
    if (!Number.isSafeInteger(invoice.discountCents) || invoice.discountCents < 0) {
      throw new MoneyError(
        'INVALID_DISCOUNT',
        'discountCents must be a non-negative safe integer.'
      );
    }
    discountCents = invoice.discountCents;
  } else if (hasDiscountAmount) {
    discountCents = parseCents(invoice.discountAmount, {
      label: 'discountAmount',
      allowNegative: false,
      currencySymbol,
    });
  }

  if (discountCents > subtotalCents) {
    throw new MoneyError(
      'INVALID_DISCOUNT',
      `Discount (${formatCents(discountCents, { currencySymbol })}) cannot exceed subtotal (${formatCents(subtotalCents, { currencySymbol })}).`
    );
  }

  // Prorate discount across taxable subtotal when mixed taxable/non-taxable items exist.
  let taxableBaseCents = taxableSubtotalCents;
  if (discountCents > 0 && subtotalCents > 0 && taxableSubtotalCents > 0) {
    if (taxableSubtotalCents === subtotalCents) {
      taxableBaseCents = subtotalCents - discountCents;
    } else {
      const taxableDiscountCents = divRoundHalfUp(
        BigInt(discountCents) * BigInt(taxableSubtotalCents),
        BigInt(subtotalCents),
        'taxableDiscount'
      );
      taxableBaseCents = Math.max(0, taxableSubtotalCents - taxableDiscountCents);
    }
  }

  // Tax rate (0..100).
  const taxRateRaw = invoice.taxRate ?? 0;
  const parsedTaxRate = parseDecimalToRational(taxRateRaw, {
    label: 'taxRate',
    allowNegative: false,
    allowPercent: true,
  });
  if (parsedTaxRate.numerator > 100n * parsedTaxRate.denominator) {
    throw new MoneyError('INVALID_TAX_RATE', 'taxRate cannot exceed 100%.');
  }
  const taxRate = formatDecimal(taxRateRaw);
  const taxCents = calculatePercentageCents(taxableBaseCents, taxRateRaw, {
    label: 'tax',
  });

  const totalBig = subtotalBig - BigInt(discountCents) + BigInt(taxCents);
  const totalCents = bigIntToSafeInt(totalBig, 'total');

  // Deposit percent (0..100). Half-up split guarantees depositCents + balanceDueCents === totalCents.
  const depositPercentRaw = invoice.depositPercent ?? 0;
  const parsedDepositPct = parseDecimalToRational(depositPercentRaw, {
    label: 'depositPercent',
    allowNegative: false,
    allowPercent: true,
  });
  if (parsedDepositPct.numerator > 100n * parsedDepositPct.denominator) {
    throw new MoneyError('INVALID_DEPOSIT_PERCENT', 'depositPercent cannot exceed 100%.');
  }
  const depositPercent = formatDecimal(depositPercentRaw);
  const depositCents = calculatePercentageCents(totalCents, depositPercentRaw, {
    label: 'deposit',
  });
  const balanceDueCents = totalCents - depositCents;

  return {
    currencySymbol,
    items: computedItems,
    subtotalCents,
    taxableSubtotalCents,
    nonTaxableSubtotalCents,
    discountCents,
    discountLabel,
    taxableBaseCents,
    taxRate,
    taxCents,
    totalCents,
    depositPercent,
    depositCents,
    balanceDueCents,
  };
}
