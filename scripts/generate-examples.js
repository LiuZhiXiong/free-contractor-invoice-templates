#!/usr/bin/env node

import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const BIN = path.join(ROOT, 'bin', 'contractor-invoice.js');
const EXAMPLES_DIR = path.join(ROOT, 'examples');

const TARGETS = [
  { preset: 'plumbing', file: 'plumbing-invoice.html', extraArgs: [] },
  { preset: 'handyman', file: 'handyman-estimate.html', extraArgs: [] },
  { preset: 'electrical', file: 'electrical-invoice.html', extraArgs: [] },
  { preset: 'cleaning', file: 'cleaning-invoice.html', extraArgs: [] },
  { preset: 'freelance', file: 'freelance-invoice.html', extraArgs: [] },
];

for (const target of TARGETS) {
  const outFile = path.join(EXAMPLES_DIR, target.file);
  execFileSync(
    process.execPath,
    [BIN, '--preset', target.preset, '--output', outFile, ...target.extraArgs],
    { stdio: 'inherit' }
  );
  console.log(`Generated ${path.relative(ROOT, outFile)}`);
}
