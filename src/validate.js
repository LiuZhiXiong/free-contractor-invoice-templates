/**
 * Schema and strict integer-cent arithmetic validator for invoices and estimates.
 */

import {
  MoneyError,
  calculateInvoiceTotals,
  formatCents,
  parseCents,
  parseDecimalToRational,
} from './money.js';

export const VALID_TYPES = Object.freeze(['invoice', 'estimate']);
export const VALID_PAGE_SIZES = Object.freeze(['letter', 'a4']);
export const VALID_STAMPS = Object.freeze(['none', 'paid', 'estimate', 'overdue', 'void']);

/**
 * Check whether a value is a non-empty trimmed string.
 * @param {unknown} value
 * @returns {boolean}
 */
function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

/**
 * Validate a percentage field is in [0, 100].
 * @param {unknown} value
 * @param {string} path
 * @param {Array<object>} errors
 */
function validatePercentRange(value, path, errors) {
  if (value === undefined || value === null || value === '') {
    return;
  }
  try {
    const parsed = parseDecimalToRational(value, {
      label: path,
      allowNegative: true,
      allowPercent: true,
    });
    if (parsed.numerator < 0n || parsed.numerator > 100n * parsed.denominator) {
      errors.push({
        code: 'OUT_OF_RANGE',
        path,
        message: `${path} must be between 0 and 100 (got "${value}").`,
      });
    }
  } catch (err) {
    errors.push({
      code: err instanceof MoneyError ? err.code : 'INVALID_NUMBER',
      path,
      message: err instanceof Error ? err.message : String(err),
    });
  }
}

/**
 * Compare a pre-computed monetary field against an exact expected cent integer.
 * @param {object} params
 * @param {unknown} params.rawValue
 * @param {boolean} params.isCentsField
 * @param {number} params.expectedCents
 * @param {string} params.path
 * @param {string} params.code
 * @param {string} params.currencySymbol
 * @param {Array<object>} params.errors
 */
function verifySuppliedMoney({
  rawValue,
  isCentsField,
  expectedCents,
  path,
  code,
  currencySymbol,
  errors,
}) {
  if (rawValue === undefined || rawValue === null) {
    return;
  }

  let actualCents;
  if (isCentsField) {
    if (!Number.isSafeInteger(rawValue)) {
      errors.push({
        code: 'INVALID_CENTS',
        path,
        message: `${path} must be a safe integer (expected ${expectedCents} cents / ${formatCents(expectedCents, { currencySymbol })}).`,
        expectedCents,
        expected: formatCents(expectedCents, { currencySymbol }),
      });
      return;
    }
    actualCents = rawValue;
  } else {
    try {
      actualCents = parseCents(rawValue, {
        label: path,
        allowNegative: true,
        currencySymbol,
      });
    } catch (err) {
      const errCode = err instanceof MoneyError ? err.code : 'INVALID_MONEY';
      errors.push({
        code: errCode === 'PRECISION_EXCEEDED' ? 'FLOAT_PRECISION_DRIFT' : errCode,
        path,
        message:
          errCode === 'PRECISION_EXCEEDED'
            ? `${path} ("${rawValue}") exceeds 2 decimal places (possible floating-point drift); expected ${formatCents(expectedCents, { currencySymbol })} (${expectedCents} cents).`
            : `${err instanceof Error ? err.message : String(err)} (expected ${formatCents(expectedCents, { currencySymbol })}).`,
        expectedCents,
        expected: formatCents(expectedCents, { currencySymbol }),
        actual: String(rawValue),
      });
      return;
    }
  }

  if (actualCents !== expectedCents) {
    const diffCents = actualCents - expectedCents;
    const expectedFormatted = formatCents(expectedCents, { currencySymbol });
    const actualFormatted = formatCents(actualCents, { currencySymbol });
    const diffFormatted = formatCents(diffCents, { currencySymbol, showPlus: true });
    errors.push({
      code,
      path,
      message: `${path} mismatch: supplied ${actualFormatted} (${actualCents} cents), expected ${expectedFormatted} (${expectedCents} cents), delta ${diffFormatted} (${diffCents > 0 ? `+${diffCents}` : diffCents} cents).`,
      expectedCents,
      actualCents,
      differenceCents: diffCents,
      expected: expectedFormatted,
      actual: actualFormatted,
    });
  }
}

/**
 * Validate an invoice/estimate payload and reconcile any pre-computed totals
 * using strict integer-cent arithmetic.
 *
 * @param {unknown} invoice
 * @returns {{
 *   valid: boolean,
 *   errors: Array<{
 *     code: string,
 *     path: string,
 *     message: string,
 *     expectedCents?: number,
 *     actualCents?: number,
 *     differenceCents?: number,
 *     expected?: string,
 *     actual?: string
 *   }>,
 *   warnings: Array<{ code: string, path: string, message: string }>,
 *   computed: ReturnType<typeof calculateInvoiceTotals> | null
 * }}
 */
export function validateInvoice(invoice) {
  const errors = [];
  const warnings = [];

  if (!invoice || typeof invoice !== 'object' || Array.isArray(invoice)) {
    return {
      valid: false,
      errors: [
        {
          code: 'INVALID_ROOT',
          path: '$',
          message: 'Invoice payload must be a JSON object.',
        },
      ],
      warnings,
      computed: null,
    };
  }

  const inv = /** @type {Record<string, any>} */ (invoice);
  const currencySymbol =
    typeof inv.currencySymbol === 'string' && inv.currencySymbol.trim().length > 0
      ? inv.currencySymbol.trim()
      : '$';

  // Validate required business & client blocks.
  if (!inv.business || typeof inv.business !== 'object' || Array.isArray(inv.business)) {
    errors.push({
      code: 'MISSING_BUSINESS',
      path: 'business',
      message: 'business object is required.',
    });
  } else if (!isNonEmptyString(inv.business.name)) {
    errors.push({
      code: 'MISSING_BUSINESS_NAME',
      path: 'business.name',
      message: 'business.name must be a non-empty string.',
    });
  }

  if (!inv.client || typeof inv.client !== 'object' || Array.isArray(inv.client)) {
    errors.push({
      code: 'MISSING_CLIENT',
      path: 'client',
      message: 'client object is required.',
    });
  } else if (!isNonEmptyString(inv.client.name)) {
    errors.push({
      code: 'MISSING_CLIENT_NAME',
      path: 'client.name',
      message: 'client.name must be a non-empty string.',
    });
  }

  // Validate enum fields.
  if (inv.type !== undefined && !VALID_TYPES.includes(inv.type)) {
    errors.push({
      code: 'INVALID_TYPE',
      path: 'type',
      message: `type must be one of ${VALID_TYPES.join(', ')} (got "${inv.type}").`,
    });
  }

  if (inv.pageSize !== undefined && !VALID_PAGE_SIZES.includes(inv.pageSize)) {
    errors.push({
      code: 'INVALID_PAGE_SIZE',
      path: 'pageSize',
      message: `pageSize must be one of ${VALID_PAGE_SIZES.join(', ')} (got "${inv.pageSize}").`,
    });
  }

  if (inv.stamp !== undefined && !VALID_STAMPS.includes(inv.stamp)) {
    errors.push({
      code: 'INVALID_STAMP',
      path: 'stamp',
      message: `stamp must be one of ${VALID_STAMPS.join(', ')} (got "${inv.stamp}").`,
    });
  }

  // Validate rates.
  validatePercentRange(inv.taxRate, 'taxRate', errors);
  validatePercentRange(inv.depositPercent, 'depositPercent', errors);

  // Validate discount fields.
  const discountSpecs = [];
  if (inv.discountPercent !== undefined && inv.discountPercent !== null && inv.discountPercent !== '') {
    discountSpecs.push('discountPercent');
    validatePercentRange(inv.discountPercent, 'discountPercent', errors);
  }
  if (inv.discountAmount !== undefined && inv.discountAmount !== null && inv.discountAmount !== '') {
    discountSpecs.push('discountAmount');
    try {
      parseCents(inv.discountAmount, {
        label: 'discountAmount',
        allowNegative: false,
        currencySymbol,
      });
    } catch (err) {
      errors.push({
        code: err instanceof MoneyError ? err.code : 'INVALID_DISCOUNT',
        path: 'discountAmount',
        message: err instanceof Error ? err.message : String(err),
      });
    }
  }
  if (inv.discountCents !== undefined && inv.discountCents !== null) {
    discountSpecs.push('discountCents');
    if (!Number.isSafeInteger(inv.discountCents) || inv.discountCents < 0) {
      errors.push({
        code: 'INVALID_DISCOUNT',
        path: 'discountCents',
        message: 'discountCents must be a non-negative safe integer.',
      });
    }
  }
  if (inv.discount !== undefined && inv.discount !== null && typeof inv.discount === 'object') {
    discountSpecs.push('discount');
    if (inv.discount.type !== 'percent' && inv.discount.type !== 'flat') {
      errors.push({
        code: 'INVALID_DISCOUNT',
        path: 'discount.type',
        message: `discount.type must be "percent" or "flat" (got "${inv.discount.type}").`,
      });
    } else if (inv.discount.type === 'percent') {
      validatePercentRange(inv.discount.value, 'discount.value', errors);
    } else {
      try {
        parseCents(inv.discount.value, {
          label: 'discount.value',
          allowNegative: false,
          currencySymbol,
        });
      } catch (err) {
        errors.push({
          code: err instanceof MoneyError ? err.code : 'INVALID_DISCOUNT',
          path: 'discount.value',
          message: err instanceof Error ? err.message : String(err),
        });
      }
    }
  }
  if (discountSpecs.length > 1) {
    errors.push({
      code: 'CONFLICTING_DISCOUNT',
      path: 'discount',
      message: `Specify only one discount field; found multiple: ${discountSpecs.join(', ')}.`,
    });
  }

  // Validate line items.
  let itemsHaveValidNumericInputs = true;
  if (!Array.isArray(inv.items) || inv.items.length === 0) {
    itemsHaveValidNumericInputs = false;
    errors.push({
      code: 'MISSING_ITEMS',
      path: 'items',
      message: 'items must be a non-empty array of line items.',
    });
  } else {
    inv.items.forEach((item, index) => {
      const basePath = `items[${index}]`;
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        itemsHaveValidNumericInputs = false;
        errors.push({
          code: 'INVALID_ITEM',
          path: basePath,
          message: `${basePath} must be an object.`,
        });
        return;
      }

      if (!isNonEmptyString(item.description)) {
        errors.push({
          code: 'MISSING_DESCRIPTION',
          path: `${basePath}.description`,
          message: `${basePath}.description must be a non-empty string.`,
        });
      }

      const qty = item.quantity ?? 1;
      try {
        parseDecimalToRational(qty, {
          label: `${basePath}.quantity`,
          allowNegative: false,
        });
      } catch (err) {
        itemsHaveValidNumericInputs = false;
        errors.push({
          code: err instanceof MoneyError ? err.code : 'INVALID_QUANTITY',
          path: `${basePath}.quantity`,
          message: err instanceof Error ? err.message : String(err),
        });
      }

      if (item.unitPriceCents !== undefined) {
        if (!Number.isSafeInteger(item.unitPriceCents) || item.unitPriceCents < 0) {
          itemsHaveValidNumericInputs = false;
          errors.push({
            code: 'INVALID_UNIT_PRICE',
            path: `${basePath}.unitPriceCents`,
            message: `${basePath}.unitPriceCents must be a non-negative safe integer.`,
          });
        }
      } else if (item.unitPrice === undefined || item.unitPrice === null || item.unitPrice === '') {
        itemsHaveValidNumericInputs = false;
        errors.push({
          code: 'MISSING_UNIT_PRICE',
          path: `${basePath}.unitPrice`,
          message: `${basePath}.unitPrice (or unitPriceCents) is required.`,
        });
      } else {
        try {
          parseCents(item.unitPrice, {
            label: `${basePath}.unitPrice`,
            allowNegative: false,
            currencySymbol,
          });
        } catch (err) {
          itemsHaveValidNumericInputs = false;
          errors.push({
            code: err instanceof MoneyError ? err.code : 'INVALID_UNIT_PRICE',
            path: `${basePath}.unitPrice`,
            message: err instanceof Error ? err.message : String(err),
          });
        }
      }

      if (item.taxable !== undefined && typeof item.taxable !== 'boolean') {
        errors.push({
          code: 'INVALID_TAXABLE',
          path: `${basePath}.taxable`,
          message: `${basePath}.taxable must be a boolean.`,
        });
      }

      if (item.unit !== undefined && typeof item.unit !== 'string') {
        errors.push({
          code: 'INVALID_UNIT',
          path: `${basePath}.unit`,
          message: `${basePath}.unit must be a string.`,
        });
      }
    });
  }

  // Attempt strict integer-cent computation if inputs are numeric-valid.
  let computed = null;
  const hasMathBlocker =
    !itemsHaveValidNumericInputs ||
    errors.some((e) =>
      [
        'OUT_OF_RANGE',
        'INVALID_NUMBER',
        'INVALID_DISCOUNT',
        'CONFLICTING_DISCOUNT',
        'PRECISION_EXCEEDED',
        'NEGATIVE_NOT_ALLOWED',
        'INVALID_FORMAT',
        'INVALID_TYPE',
      ].includes(e.code)
    );

  if (!hasMathBlocker) {
    try {
      computed = calculateInvoiceTotals(inv);
    } catch (err) {
      errors.push({
        code: err instanceof MoneyError ? err.code : 'CALCULATION_ERROR',
        path: '$',
        message: err instanceof Error ? err.message : String(err),
      });
    }
  }

  // Verify pre-computed line totals & summary totals if supplied.
  if (computed) {
    inv.items.forEach((item, index) => {
      const expectedLineCents = computed.items[index].lineTotalCents;
      verifySuppliedMoney({
        rawValue: item.lineTotal,
        isCentsField: false,
        expectedCents: expectedLineCents,
        path: `items[${index}].lineTotal`,
        code: 'LINE_TOTAL_MISMATCH',
        currencySymbol,
        errors,
      });
      verifySuppliedMoney({
        rawValue: item.lineTotalCents,
        isCentsField: true,
        expectedCents: expectedLineCents,
        path: `items[${index}].lineTotalCents`,
        code: 'LINE_TOTAL_MISMATCH',
        currencySymbol,
        errors,
      });
    });

    const summaryChecks = [
      { key: 'subtotal', centsKey: 'subtotalCents', expected: computed.subtotalCents, code: 'SUBTOTAL_MISMATCH' },
      { key: 'tax', centsKey: 'taxCents', expected: computed.taxCents, code: 'TAX_MISMATCH' },
      { key: 'total', centsKey: 'totalCents', expected: computed.totalCents, code: 'TOTAL_MISMATCH' },
      { key: 'deposit', centsKey: 'depositCents', expected: computed.depositCents, code: 'DEPOSIT_MISMATCH' },
      { key: 'balanceDue', centsKey: 'balanceDueCents', expected: computed.balanceDueCents, code: 'BALANCE_DUE_MISMATCH' },
    ];

    for (const check of summaryChecks) {
      verifySuppliedMoney({
        rawValue: inv[check.key],
        isCentsField: false,
        expectedCents: check.expected,
        path: check.key,
        code: check.code,
        currencySymbol,
        errors,
      });
      verifySuppliedMoney({
        rawValue: inv[check.centsKey],
        isCentsField: true,
        expectedCents: check.expected,
        path: check.centsKey,
        code: check.code,
        currencySymbol,
        errors,
      });
    }

    // If top-level `discount` is a primitive (pre-computed total) rather than a config object, verify it too.
    if (
      inv.discount !== undefined &&
      inv.discount !== null &&
      typeof inv.discount !== 'object'
    ) {
      verifySuppliedMoney({
        rawValue: inv.discount,
        isCentsField: false,
        expectedCents: computed.discountCents,
        path: 'discount',
        code: 'DISCOUNT_MISMATCH',
        currencySymbol,
        errors,
      });
    }

    // Also support nested `totals: { subtotal, discount, tax, total, deposit, balanceDue, *Cents }`.
    if (inv.totals && typeof inv.totals === 'object' && !Array.isArray(inv.totals)) {
      const nestedChecks = [
        ...summaryChecks,
        { key: 'discount', centsKey: 'discountCents', expected: computed.discountCents, code: 'DISCOUNT_MISMATCH' },
      ];
      for (const check of nestedChecks) {
        verifySuppliedMoney({
          rawValue: inv.totals[check.key],
          isCentsField: false,
          expectedCents: check.expected,
          path: `totals.${check.key}`,
          code: check.code,
          currencySymbol,
          errors,
        });
        verifySuppliedMoney({
          rawValue: inv.totals[check.centsKey],
          isCentsField: true,
          expectedCents: check.expected,
          path: `totals.${check.centsKey}`,
          code: check.code,
          currencySymbol,
          errors,
        });
      }
    }

    if (!isNonEmptyString(inv.invoiceNumber)) {
      warnings.push({
        code: 'MISSING_INVOICE_NUMBER',
        path: 'invoiceNumber',
        message: 'invoiceNumber is not set; rendered document will use a default reference.',
      });
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    computed,
  };
}
