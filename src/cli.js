/**
 * Zero-dependency CLI implementation for contractor-invoice.
 *
 * Exit codes:
 *   0 - Success
 *   1 - Validation, parse, runtime, or I/O error
 *   2 - CLI argument / usage error
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CsvParseError, parseInvoiceItemsCsv } from './csv.js';
import { formatCents } from './money.js';
import { PRESET_NAMES, getPreset, listPresets } from './presets.js';
import { renderInvoiceHtml } from './render.js';
import {
  VALID_PAGE_SIZES,
  VALID_STAMPS,
  VALID_TYPES,
  validateInvoice,
} from './validate.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PKG_PATH = path.resolve(__dirname, '../package.json');

export const EXIT_OK = 0;
export const EXIT_ERROR = 1;
export const EXIT_USAGE = 2;

/**
 * Read package version from package.json.
 * @returns {string}
 */
export function getPackageVersion() {
  const raw = fs.readFileSync(PKG_PATH, 'utf8');
  return JSON.parse(raw).version;
}

export class CliUsageError extends Error {
  /**
   * @param {string} message
   */
  constructor(message) {
    super(message);
    this.name = 'CliUsageError';
  }
}

const VALUE_FLAGS = new Set([
  '--preset',
  '--input',
  '--format',
  '--output',
  '--page-size',
  '--type',
  '--stamp',
  '--company',
  '--client',
  '--invoice-number',
  '--tax-rate',
  '--deposit-rate',
  '--venmo',
  '--zelle',
  '--currency',
]);

const BOOLEAN_FLAGS = new Set([
  '--list-presets',
  '--validate',
  '--json',
  '--help',
  '-h',
  '--version',
  '-v',
]);

/**
 * Build CLI help text.
 * @returns {string}
 */
export function getHelpText() {
  return `contractor-invoice — Offline HTML/CSS contractor invoice & estimate generator

USAGE
  contractor-invoice --preset <name> [options]
  contractor-invoice --input <file.json|file.csv|-> [options]
  contractor-invoice --input <file.json|file.csv|-> --validate [--json]
  contractor-invoice --list-presets [--json]

INPUT & TEMPLATE OPTIONS
  --preset <name>          Built-in trade preset (${PRESET_NAMES.join(', ')})
  --list-presets           List available built-in presets and exit
  --input <path|->         Read invoice JSON or line-items CSV ("-" for stdin)
  --format <json|csv>      Force input format (auto-detected from extension by default)
  --output <path>          Write offline HTML to file (prints to stdout if omitted)

LAYOUT & STATUS OPTIONS
  --page-size <letter|a4>  Print page size (default: letter)
  --type <invoice|estimate> Override document type
  --stamp <status>         Override stamp (${VALID_STAMPS.join(', ')})

METADATA OVERRIDES (especially useful with CSV input)
  --company <name>         Override business.name
  --client <name>          Override client.name
  --invoice-number <id>    Override invoiceNumber
  --tax-rate <percent>     Override taxRate (0..100)
  --deposit-rate <percent> Override depositPercent (0..100)
  --venmo <handle>         Override payment.venmo
  --zelle <contact>        Override payment.zelle
  --currency <symbol>      Override currencySymbol (default: $)

VALIDATION & GENERAL
  --validate               Validate schema & integer-cent math without rendering HTML
  --json                   Output structured JSON (with --validate or --list-presets)
  -h, --help               Show this help message
  -v, --version            Show version

EXIT CODES
  0  Success
  1  Validation, parse, or I/O error
  2  CLI argument or usage error
`;
}

/**
 * Parse CLI argument array into normalized option values.
 * @param {string[]} argv
 * @returns {Record<string, any>}
 */
export function parseCliArgs(argv) {
  /** @type {Record<string, any>} */
  const opts = {
    listPresets: false,
    validate: false,
    json: false,
    help: false,
    version: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith('-')) {
      throw new CliUsageError(`Unexpected positional argument "${token}". Use --input or --preset.`);
    }

    let flag = token;
    let inlineValue;
    const eqIndex = token.indexOf('=');
    if (eqIndex !== -1 && token.startsWith('--')) {
      flag = token.slice(0, eqIndex);
      inlineValue = token.slice(eqIndex + 1);
    }

    if (BOOLEAN_FLAGS.has(flag)) {
      if (inlineValue !== undefined) {
        throw new CliUsageError(`Flag "${flag}" does not accept a value.`);
      }
      if (flag === '--list-presets') opts.listPresets = true;
      if (flag === '--validate') opts.validate = true;
      if (flag === '--json') opts.json = true;
      if (flag === '--help' || flag === '-h') opts.help = true;
      if (flag === '--version' || flag === '-v') opts.version = true;
      continue;
    }

    if (VALUE_FLAGS.has(flag)) {
      let value = inlineValue;
      if (value === undefined) {
        if (i + 1 >= argv.length) {
          throw new CliUsageError(`Missing value for "${flag}".`);
        }
        value = argv[i + 1];
        // Allow "-" as a value for --input (stdin), otherwise reject another flag.
        if (value.startsWith('-') && !(flag === '--input' && value === '-')) {
          throw new CliUsageError(`Missing value for "${flag}" (got "${value}").`);
        }
        i += 1;
      }

      switch (flag) {
        case '--preset':
          opts.preset = value;
          break;
        case '--input':
          opts.input = value;
          break;
        case '--format':
          opts.format = value.toLowerCase();
          break;
        case '--output':
          opts.output = value;
          break;
        case '--page-size':
          opts.pageSize = value.toLowerCase();
          break;
        case '--type':
          opts.type = value.toLowerCase();
          break;
        case '--stamp':
          opts.stamp = value.toLowerCase();
          break;
        case '--company':
          opts.company = value;
          break;
        case '--client':
          opts.client = value;
          break;
        case '--invoice-number':
          opts.invoiceNumber = value;
          break;
        case '--tax-rate':
          opts.taxRate = value;
          break;
        case '--deposit-rate':
          opts.depositRate = value;
          break;
        case '--venmo':
          opts.venmo = value;
          break;
        case '--zelle':
          opts.zelle = value;
          break;
        case '--currency':
          opts.currency = value;
          break;
      }
      continue;
    }

    throw new CliUsageError(`Unknown option "${flag}". Run with --help to see available options.`);
  }

  // Validate option enum values at the CLI layer (exit code 2 on misuse).
  if (opts.preset !== undefined && !PRESET_NAMES.includes(opts.preset.toLowerCase())) {
    throw new CliUsageError(
      `Unknown preset "${opts.preset}". Available presets: ${PRESET_NAMES.join(', ')}.`
    );
  }
  if (opts.format !== undefined && opts.format !== 'json' && opts.format !== 'csv') {
    throw new CliUsageError(`Invalid --format "${opts.format}". Expected "json" or "csv".`);
  }
  if (opts.pageSize !== undefined && !VALID_PAGE_SIZES.includes(opts.pageSize)) {
    throw new CliUsageError(
      `Invalid --page-size "${opts.pageSize}". Expected one of: ${VALID_PAGE_SIZES.join(', ')}.`
    );
  }
  if (opts.type !== undefined && !VALID_TYPES.includes(opts.type)) {
    throw new CliUsageError(
      `Invalid --type "${opts.type}". Expected one of: ${VALID_TYPES.join(', ')}.`
    );
  }
  if (opts.stamp !== undefined && !VALID_STAMPS.includes(opts.stamp)) {
    throw new CliUsageError(
      `Invalid --stamp "${opts.stamp}". Expected one of: ${VALID_STAMPS.join(', ')}.`
    );
  }

  return opts;
}

/**
 * Read all data from a Node readable stream as UTF-8 text.
 * @param {NodeJS.ReadableStream} stream
 * @returns {Promise<string>}
 */
async function readStreamText(stream) {
  const chunks = [];
  for await (const chunk of stream) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

/**
 * Detect whether input text/path should be parsed as JSON or CSV.
 * @param {string} inputPath
 * @param {string} rawText
 * @param {string | undefined} explicitFormat
 * @returns {'json'|'csv'}
 */
function detectInputFormat(inputPath, rawText, explicitFormat) {
  if (explicitFormat === 'json' || explicitFormat === 'csv') {
    return explicitFormat;
  }
  if (inputPath !== '-') {
    const ext = path.extname(inputPath).toLowerCase();
    if (ext === '.json') return 'json';
    if (ext === '.csv') return 'csv';
  }
  const trimmed = rawText.trimStart();
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    return 'json';
  }
  return 'csv';
}

/**
 * Apply CLI metadata overrides to an invoice object (mutating a copy).
 * @param {Record<string, any>} baseInvoice
 * @param {Record<string, any>} opts
 * @returns {Record<string, any>}
 */
function applyCliOverrides(baseInvoice, opts) {
  const inv = structuredClone(baseInvoice);
  if (opts.pageSize !== undefined) inv.pageSize = opts.pageSize;
  if (opts.type !== undefined) inv.type = opts.type;
  if (opts.stamp !== undefined) inv.stamp = opts.stamp;
  if (opts.invoiceNumber !== undefined) inv.invoiceNumber = opts.invoiceNumber;
  if (opts.taxRate !== undefined) inv.taxRate = opts.taxRate;
  if (opts.depositRate !== undefined) inv.depositPercent = opts.depositRate;
  if (opts.currency !== undefined) inv.currencySymbol = opts.currency;

  if (opts.company !== undefined) {
    inv.business = inv.business && typeof inv.business === 'object' ? inv.business : {};
    inv.business.name = opts.company;
  }
  if (opts.client !== undefined) {
    inv.client = inv.client && typeof inv.client === 'object' ? inv.client : {};
    inv.client.name = opts.client;
  }
  if (opts.venmo !== undefined || opts.zelle !== undefined) {
    inv.payment = inv.payment && typeof inv.payment === 'object' ? inv.payment : {};
    if (opts.venmo !== undefined) inv.payment.venmo = opts.venmo;
    if (opts.zelle !== undefined) inv.payment.zelle = opts.zelle;
  }

  return inv;
}

/**
 * Format a human-readable validation report.
 * @param {ReturnType<typeof validateInvoice>} result
 * @returns {string}
 */
function formatValidationReport(result) {
  const lines = [];
  if (result.valid) {
    lines.push('VALID: Invoice passed schema and strict integer-cent verification.');
  } else {
    lines.push(`INVALID: Found ${result.errors.length} error(s).`);
    for (const err of result.errors) {
      lines.push(`  - [${err.code}] ${err.path}: ${err.message}`);
    }
  }

  if (result.warnings.length > 0) {
    lines.push(`Warnings (${result.warnings.length}):`);
    for (const warn of result.warnings) {
      lines.push(`  - [${warn.code}] ${warn.path}: ${warn.message}`);
    }
  }

  if (result.computed) {
    const c = result.computed;
    const fmt = (cents) => formatCents(cents, { currencySymbol: c.currencySymbol });
    lines.push('Computed Totals (integer cents):');
    lines.push(`  Subtotal:    ${fmt(c.subtotalCents)} (${c.subtotalCents} cents)`);
    if (c.discountCents > 0) {
      lines.push(`  Discount:   -${fmt(c.discountCents)} (-${c.discountCents} cents)`);
    }
    lines.push(`  Tax (${c.taxRate}%):   ${fmt(c.taxCents)} (${c.taxCents} cents)`);
    lines.push(`  Grand Total: ${fmt(c.totalCents)} (${c.totalCents} cents)`);
    if (c.depositCents > 0 || Number(c.depositPercent) > 0) {
      lines.push(`  Deposit (${c.depositPercent}%): ${fmt(c.depositCents)} (${c.depositCents} cents)`);
    }
    lines.push(`  Balance Due: ${fmt(c.balanceDueCents)} (${c.balanceDueCents} cents)`);
  }

  return `${lines.join('\n')}\n`;
}

/**
 * Execute the contractor-invoice CLI.
 *
 * @param {string[]} argv Arguments after executable & script name
 * @param {object} [io] Optional injected I/O streams for testing
 * @param {NodeJS.ReadableStream} [io.stdin]
 * @param {(text: string) => void} [io.writeStdout]
 * @param {(text: string) => void} [io.writeStderr]
 * @returns {Promise<number>} Process exit code (0, 1, or 2)
 */
export async function runCli(argv, io = {}) {
  const stdin = io.stdin ?? process.stdin;
  const writeStdout = io.writeStdout ?? ((s) => process.stdout.write(s));
  const writeStderr = io.writeStderr ?? ((s) => process.stderr.write(s));

  let opts;
  try {
    opts = parseCliArgs(argv);
  } catch (err) {
    if (err instanceof CliUsageError) {
      writeStderr(`Usage error: ${err.message}\n`);
      return EXIT_USAGE;
    }
    writeStderr(`Error: ${err instanceof Error ? err.message : String(err)}\n`);
    return EXIT_ERROR;
  }

  if (opts.help) {
    writeStdout(getHelpText());
    return EXIT_OK;
  }

  if (opts.version) {
    writeStdout(`${getPackageVersion()}\n`);
    return EXIT_OK;
  }

  if (opts.listPresets) {
    const presets = listPresets();
    if (opts.json) {
      writeStdout(`${JSON.stringify(presets, null, 2)}\n`);
    } else {
      const lines = presets.map(
        (p) => `${p.name.padEnd(11)} ${p.type.padEnd(9)} ${p.label} — ${p.projectTitle}`
      );
      writeStdout(`${lines.join('\n')}\n`);
    }
    return EXIT_OK;
  }

  if (!opts.preset && !opts.input) {
    writeStderr(
      'Usage error: specify either --preset <name> or --input <path|->. Run --help for usage.\n'
    );
    return EXIT_USAGE;
  }

  let invoice;
  try {
    if (opts.input) {
      const rawText =
        opts.input === '-'
          ? await readStreamText(stdin)
          : fs.readFileSync(opts.input, 'utf8');
      const format = detectInputFormat(opts.input, rawText, opts.format);

      if (format === 'json') {
        const parsed = JSON.parse(rawText);
        if (opts.preset) {
          const base = getPreset(opts.preset);
          invoice = {
            ...base,
            ...parsed,
            business:
              parsed && typeof parsed.business === 'object'
                ? { ...base.business, ...parsed.business }
                : base.business,
            client:
              parsed && typeof parsed.client === 'object'
                ? { ...base.client, ...parsed.client }
                : base.client,
            payment:
              parsed && typeof parsed.payment === 'object'
                ? { ...base.payment, ...parsed.payment }
                : base.payment,
          };
        } else {
          invoice = parsed;
        }
      } else {
        const csvItems = parseInvoiceItemsCsv(rawText);
        if (opts.preset) {
          const base = getPreset(opts.preset);
          invoice = {
            ...base,
            items: csvItems,
          };
        } else {
          invoice = {
            type: 'invoice',
            pageSize: 'letter',
            stamp: 'none',
            invoiceNumber: 'INV-1001',
            taxRate: 0,
            depositPercent: 0,
            business: {},
            client: {},
            payment: {},
            items: csvItems,
          };
        }
      }
    } else {
      invoice = getPreset(opts.preset);
    }
  } catch (err) {
    if (err instanceof CsvParseError) {
      writeStderr(`CSV parse error: ${err.message}\n`);
    } else if (err instanceof SyntaxError) {
      writeStderr(`JSON parse error: ${err.message}\n`);
    } else {
      writeStderr(`Input error: ${err instanceof Error ? err.message : String(err)}\n`);
    }
    return EXIT_ERROR;
  }

  if (invoice && typeof invoice === 'object' && !Array.isArray(invoice)) {
    invoice = applyCliOverrides(invoice, opts);
  }

  const validation = validateInvoice(invoice);

  if (opts.validate) {
    if (opts.json) {
      writeStdout(`${JSON.stringify(validation, null, 2)}\n`);
    } else {
      const report = formatValidationReport(validation);
      if (validation.valid) {
        writeStdout(report);
      } else {
        writeStderr(report);
      }
    }
    return validation.valid ? EXIT_OK : EXIT_ERROR;
  }

  if (!validation.valid) {
    writeStderr(formatValidationReport(validation));
    return EXIT_ERROR;
  }

  try {
    const html = renderInvoiceHtml(invoice, {
      pageSize: opts.pageSize,
      type: opts.type,
      stamp: opts.stamp,
    });
    if (opts.output) {
      const outPath = path.resolve(opts.output);
      fs.mkdirSync(path.dirname(outPath), { recursive: true });
      fs.writeFileSync(outPath, html, 'utf8');
    } else {
      writeStdout(html);
    }
    return EXIT_OK;
  } catch (err) {
    writeStderr(`Render/IO error: ${err instanceof Error ? err.message : String(err)}\n`);
    return EXIT_ERROR;
  }
}
