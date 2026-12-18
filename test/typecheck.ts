import {
  CliUsageError,
  CsvParseError,
  EXIT_ERROR,
  EXIT_OK,
  EXIT_USAGE,
  MoneyError,
  PRESET_NAMES,
  PRESET_THEMES,
  VALID_PAGE_SIZES,
  VALID_STAMPS,
  VALID_TYPES,
  calculateInvoiceTotals,
  calculatePercentageCents,
  divRoundHalfUp,
  escapeHtml,
  formatCents,
  getHelpText,
  getPackageVersion,
  getPreset,
  listPresets,
  multiplyCentsByDecimal,
  parseCents,
  parseCliArgs,
  parseCsv,
  parseInvoiceItemsCsv,
  renderInvoiceHtml,
  runCli,
  validateInvoice,
  type ComputedInvoiceTotals,
  type InvoiceInput,
  type PresetSummary,
  type ValidationResult,
} from '../src/index.js';

const cents: number = parseCents('$129.99', { allowNegative: false, currencySymbol: '$' });
const line: number = multiplyCentsByDecimal(cents, 1.5);
const tax: number = calculatePercentageCents(line, '8.25');
const rounded: number = divRoundHalfUp(10001n * 50n, 100n);
const formatted: string = formatCents(rounded, { currencySymbol: '$' });

const preset: InvoiceInput = getPreset('plumbing');
const totals: ComputedInvoiceTotals = calculateInvoiceTotals(preset);
const validation: ValidationResult = validateInvoice(preset);
const summaries: PresetSummary[] = listPresets();
const html: string = renderInvoiceHtml(preset, {
  pageSize: 'a4',
  type: 'invoice',
  stamp: 'paid',
});
const safe: string = escapeHtml('<b>ok</b>');

const rawCsv: string[][] = parseCsv('description,unit_price\nTest,10.00');
const csvItems = parseInvoiceItemsCsv('description,unit_price\nTest,10.00');
const parsedArgs = parseCliArgs(['--preset', 'plumbing', '--page-size', 'a4']);
const version: string = getPackageVersion();
const help: string = getHelpText();

const runPromise: Promise<number> = runCli(['--help'], {
  writeStdout: (_s: string) => {},
  writeStderr: (_s: string) => {},
});

// Touch constants & error constructors to confirm exports match declarations.
const _check = [
  MoneyError,
  CsvParseError,
  CliUsageError,
  PRESET_NAMES,
  PRESET_THEMES,
  VALID_PAGE_SIZES,
  VALID_STAMPS,
  VALID_TYPES,
  EXIT_OK,
  EXIT_ERROR,
  EXIT_USAGE,
  tax,
  formatted,
  totals,
  validation,
  summaries,
  html,
  safe,
  rawCsv,
  csvItems,
  parsedArgs,
  version,
  help,
  runPromise,
];
void _check;
