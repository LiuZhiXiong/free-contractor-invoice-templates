/**
 * Public programmatic API for free-contractor-invoice-templates.
 */

export {
  MoneyError,
  bigIntToSafeInt,
  calculateInvoiceTotals,
  calculatePercentageCents,
  divRoundHalfUp,
  divRoundHalfUpBigInt,
  formatCents,
  formatDecimal,
  multiplyCentsByDecimal,
  parseCents,
  parseDecimalToRational,
} from './money.js';

export {
  VALID_PAGE_SIZES,
  VALID_STAMPS,
  VALID_TYPES,
  validateInvoice,
} from './validate.js';

export {
  CsvParseError,
  parseCsv,
  parseCsvRecords,
  parseInvoiceItemsCsv,
} from './csv.js';

export {
  PRESET_NAMES,
  PRESET_THEMES,
  getPreset,
  listPresets,
} from './presets.js';

export {
  escapeHtml,
  renderInvoiceHtml,
} from './render.js';

export {
  CliUsageError,
  EXIT_ERROR,
  EXIT_OK,
  EXIT_USAGE,
  getHelpText,
  getPackageVersion,
  parseCliArgs,
  runCli,
} from './cli.js';
