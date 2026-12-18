export type DocumentType = 'invoice' | 'estimate';
export type PageSize = 'letter' | 'a4';
export type StampType = 'none' | 'paid' | 'estimate' | 'overdue' | 'void';
export type PresetName = 'plumbing' | 'handyman' | 'electrical' | 'cleaning' | 'freelance';

export interface ThemePalette {
  primary: string;
  accent: string;
  tint: string;
  border: string;
  muted: string;
}

export interface BusinessInfo {
  name: string;
  trade?: string;
  license?: string;
  address?: string;
  phone?: string;
  email?: string;
}

export interface ClientInfo {
  name: string;
  company?: string;
  address?: string;
  phone?: string;
  email?: string;
}

export interface PaymentInfo {
  venmo?: string;
  zelle?: string;
  checkPayableTo?: string;
  instructions?: string;
}

export interface DiscountConfig {
  type: 'percent' | 'flat';
  value: number | string;
  label?: string;
}

export interface InvoiceLineItemInput {
  description: string;
  quantity?: number | string;
  unit?: string;
  unitPrice?: number | string;
  unitPriceCents?: number;
  taxable?: boolean;
  lineTotal?: number | string;
  lineTotalCents?: number;
}

export interface InvoiceTotalsPrecomputed {
  subtotal?: number | string;
  subtotalCents?: number;
  discount?: number | string;
  discountCents?: number;
  tax?: number | string;
  taxCents?: number;
  total?: number | string;
  totalCents?: number;
  deposit?: number | string;
  depositCents?: number;
  balanceDue?: number | string;
  balanceDueCents?: number;
}

export interface InvoiceInput {
  preset?: PresetName;
  presetLabel?: string;
  type?: DocumentType;
  pageSize?: PageSize;
  stamp?: StampType;
  currencySymbol?: string;
  invoiceNumber?: string;
  issueDate?: string;
  dueDate?: string;
  jobNumber?: string;
  projectTitle?: string;
  theme?: Partial<ThemePalette>;
  business: BusinessInfo;
  client: ClientInfo;
  items: InvoiceLineItemInput[];
  taxRate?: number | string;
  depositPercent?: number | string;
  discountPercent?: number | string;
  discountAmount?: number | string;
  discountCents?: number;
  discount?: DiscountConfig | number | string;
  payment?: PaymentInfo;
  notes?: string;
  terms?: string;
  subtotal?: number | string;
  subtotalCents?: number;
  tax?: number | string;
  taxCents?: number;
  total?: number | string;
  totalCents?: number;
  deposit?: number | string;
  depositCents?: number;
  balanceDue?: number | string;
  balanceDueCents?: number;
  totals?: InvoiceTotalsPrecomputed;
}

export interface ComputedLineItem {
  index: number;
  description: string;
  quantity: string;
  unit: string;
  unitPriceCents: number;
  taxable: boolean;
  lineTotalCents: number;
}

export interface ComputedInvoiceTotals {
  currencySymbol: string;
  items: ComputedLineItem[];
  subtotalCents: number;
  taxableSubtotalCents: number;
  nonTaxableSubtotalCents: number;
  discountCents: number;
  discountLabel: string;
  taxableBaseCents: number;
  taxRate: string;
  taxCents: number;
  totalCents: number;
  depositPercent: string;
  depositCents: number;
  balanceDueCents: number;
}

export interface ParsedRational {
  sign: bigint;
  numerator: bigint;
  denominator: bigint;
  decimals: number;
  intPart: string;
  fracPart: string;
}

export interface ParseDecimalOptions {
  label?: string;
  allowNegative?: boolean;
  allowPercent?: boolean;
  maxDecimals?: number;
}

export interface ParseCentsOptions {
  label?: string;
  allowNegative?: boolean;
  currencySymbol?: string;
}

export interface FormatCentsOptions {
  currencySymbol?: string;
  showPlus?: boolean;
}

export interface MultiplyOptions {
  label?: string;
  allowNegative?: boolean;
}

export interface ValidationIssue {
  code: string;
  path: string;
  message: string;
  expectedCents?: number;
  actualCents?: number;
  differenceCents?: number;
  expected?: string;
  actual?: string;
}

export interface ValidationResult {
  valid: boolean;
  errors: ValidationIssue[];
  warnings: Array<{ code: string; path: string; message: string }>;
  computed: ComputedInvoiceTotals | null;
}

export interface CsvRecord {
  rowNumber: number;
  fields: string[];
}

export interface CsvParseOptions {
  delimiter?: string;
}

export interface CsvLineItem {
  description: string;
  quantity: string;
  unit: string;
  unitPrice: string;
  taxable: boolean;
  lineTotal?: string;
}

export interface PresetSummary {
  name: PresetName;
  label: string;
  type: DocumentType;
  defaultStamp: StampType;
  businessName: string;
  projectTitle: string;
}

export interface RenderOptions {
  pageSize?: PageSize;
  type?: DocumentType;
  stamp?: StampType;
}

export interface CliIo {
  stdin?: AsyncIterable<string | Uint8Array>;
  writeStdout?: (text: string) => void;
  writeStderr?: (text: string) => void;
}

export interface ParsedCliArgs {
  preset?: string;
  input?: string;
  format?: 'json' | 'csv';
  output?: string;
  pageSize?: PageSize;
  type?: DocumentType;
  stamp?: StampType;
  company?: string;
  client?: string;
  invoiceNumber?: string;
  taxRate?: string;
  depositRate?: string;
  venmo?: string;
  zelle?: string;
  currency?: string;
  listPresets: boolean;
  validate: boolean;
  json: boolean;
  help: boolean;
  version: boolean;
}

export class MoneyError extends Error {
  readonly code: string;
  constructor(code: string, message: string);
}

export class CsvParseError extends Error {
  readonly row: number;
  readonly column?: number;
  constructor(message: string, row: number, column?: number);
}

export class CliUsageError extends Error {
  constructor(message: string);
}

export const VALID_TYPES: readonly DocumentType[];
export const VALID_PAGE_SIZES: readonly PageSize[];
export const VALID_STAMPS: readonly StampType[];
export const PRESET_NAMES: readonly PresetName[];
export const PRESET_THEMES: Readonly<Record<PresetName, Readonly<ThemePalette>>>;

export const EXIT_OK: 0;
export const EXIT_ERROR: 1;
export const EXIT_USAGE: 2;

export function bigIntToSafeInt(value: bigint, label?: string): number;
export function parseDecimalToRational(value: string | number, options?: ParseDecimalOptions): ParsedRational;
export function parseCents(value: string | number, options?: ParseCentsOptions): number;
export function divRoundHalfUpBigInt(numerator: bigint, denominator: bigint): bigint;
export function divRoundHalfUp(numerator: bigint, denominator: bigint, label?: string): number;
export function multiplyCentsByDecimal(unitPriceCents: number, quantity: string | number, options?: MultiplyOptions): number;
export function calculatePercentageCents(baseCents: number, percent: string | number, options?: MultiplyOptions): number;
export function formatCents(cents: number, options?: FormatCentsOptions): string;
export function formatDecimal(value: string | number): string;
export function calculateInvoiceTotals(invoice: InvoiceInput): ComputedInvoiceTotals;

export function validateInvoice(invoice: unknown): ValidationResult;

export function parseCsvRecords(input: string, options?: CsvParseOptions): CsvRecord[];
export function parseCsv(input: string, options?: CsvParseOptions): string[][];
export function parseInvoiceItemsCsv(csvText: string, options?: CsvParseOptions): CsvLineItem[];

export function listPresets(): PresetSummary[];
export function getPreset(name: PresetName | string): InvoiceInput;

export function escapeHtml(value: unknown): string;
export function renderInvoiceHtml(invoice: InvoiceInput, options?: RenderOptions): string;

export function getPackageVersion(): string;
export function getHelpText(): string;
export function parseCliArgs(argv: string[]): ParsedCliArgs;
export function runCli(argv: string[], io?: CliIo): Promise<number>;
