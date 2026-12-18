import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const BIN = path.join(ROOT, 'bin', 'contractor-invoice.js');

/** @type {string[]} */
const tempDirs = [];

function makeTempDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'contractor-invoice-test-'));
  tempDirs.push(dir);
  return dir;
}

function runBin(args, options = {}) {
  return spawnSync(process.execPath, [BIN, ...args], {
    encoding: 'utf8',
    ...options,
  });
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir && fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('contractor-invoice CLI subprocess tests', () => {
  it('prints help, version, and presets with exit code 0', () => {
    const help = runBin(['--help']);
    expect(help.status).toBe(0);
    expect(help.stdout).toContain('contractor-invoice');
    expect(help.stdout).toContain('--validate');

    const version = runBin(['--version']);
    expect(version.status).toBe(0);
    expect(version.stdout.trim()).toBe('1.0.0');

    const list = runBin(['--list-presets']);
    expect(list.status).toBe(0);
    expect(list.stdout).toContain('plumbing');
    expect(list.stdout).toContain('freelance');

    const listJson = runBin(['--list-presets', '--json']);
    expect(listJson.status).toBe(0);
    const presets = JSON.parse(listJson.stdout);
    expect(presets).toHaveLength(5);
  });

  it('generates offline HTML file from preset with A4 and stamp override', () => {
    const tmp = makeTempDir();
    const outPath = path.join(tmp, 'out', 'custom-invoice.html');
    const res = runBin([
      '--preset',
      'plumbing',
      '--page-size',
      'a4',
      '--stamp',
      'overdue',
      '--type',
      'invoice',
      '--output',
      outPath,
    ]);
    expect(res.status).toBe(0);
    const html = fs.readFileSync(outPath, 'utf8');
    expect(html).toContain('size: 210mm 297mm;');
    expect(html).toContain('stamp-overdue');
    expect(html).not.toMatch(/https?:\/\//i);
  });

  it('validates JSON input and reports cent-level mismatches with exit code 1', () => {
    const sampleJson = path.join(ROOT, 'examples', 'sample-invoice.json');
    const ok = runBin(['--input', sampleJson, '--validate', '--json']);
    expect(ok.status).toBe(0);
    const okParsed = JSON.parse(ok.stdout);
    expect(okParsed.valid).toBe(true);
    expect(okParsed.computed.totalCents).toBe(34477);

    const tmp = makeTempDir();
    const badPath = path.join(tmp, 'bad.json');
    fs.writeFileSync(
      badPath,
      JSON.stringify({
        business: { name: 'Bad Math Co' },
        client: { name: 'Client' },
        items: [{ description: 'Bolt', quantity: 3, unitPrice: '19.99' }],
        subtotal: '59.96',
        total: '59.96',
      })
    );
    const bad = runBin(['--input', badPath, '--validate', '--json']);
    expect(bad.status).toBe(1);
    const badParsed = JSON.parse(bad.stdout);
    expect(badParsed.valid).toBe(false);
    expect(badParsed.errors.some((e) => e.code === 'SUBTOTAL_MISMATCH')).toBe(true);
  });

  it('supports CSV input with metadata overrides and stdin (-)', () => {
    const sampleCsv = path.join(ROOT, 'examples', 'sample-items.csv');
    const res = runBin([
      '--input',
      sampleCsv,
      '--company',
      'Summit Fence Builders',
      '--client',
      'Taylor Morgan',
      '--invoice-number',
      'INV-CSV-99',
      '--tax-rate',
      '7.875',
      '--deposit-rate',
      '50',
      '--venmo',
      '@SummitFence',
      '--zelle',
      'pay@summitfence.example',
    ]);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain('Summit Fence Builders');
    expect(res.stdout).toContain('Taylor Morgan');
    expect(res.stdout).toContain('INV-CSV-99');
    expect(res.stdout).toContain('@SummitFence');
    expect(res.stdout).toContain('50% Deposit');

    // Stdin CSV piped via `--input -`
    const csvBody = fs.readFileSync(sampleCsv, 'utf8');
    const stdinRes = runBin(
      ['--input', '-', '--format', 'csv', '--preset', 'handyman', '--validate'],
      { input: csvBody }
    );
    expect(stdinRes.status).toBe(0);
    expect(stdinRes.stdout).toContain('VALID:');
  });

  it('returns exit code 1 on runtime/IO/parse errors and exit code 2 on CLI usage errors', () => {
    // Missing input file -> exit 1
    const missing = runBin(['--input', '/nonexistent/path/invoice.json']);
    expect(missing.status).toBe(1);

    // Malformed CSV -> exit 1
    const badCsv = runBin(['--input', '-', '--format', 'csv', '--preset', 'plumbing'], {
      input: 'description,unit_price\n"unclosed,10.00',
    });
    expect(badCsv.status).toBe(1);
    expect(badCsv.stderr).toContain('Row 2');

    // Usage errors -> exit 2
    expect(runBin([]).status).toBe(2);
    expect(runBin(['--unknown-flag']).status).toBe(2);
    expect(runBin(['--preset', 'nonexistent']).status).toBe(2);
    expect(runBin(['--preset', 'plumbing', '--page-size', 'tabloid']).status).toBe(2);
    expect(runBin(['--preset']).status).toBe(2);
  });
});
