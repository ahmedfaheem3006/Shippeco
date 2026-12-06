#!/usr/bin/env node
// Lint ratchet: the code base carries pre-existing ESLint errors (recorded per
// file in eslint-baseline.json). This check FAILS when a file gets MORE errors
// than its baseline, or a new / unlisted file has any — so the debt can only
// shrink. No rule is switched off to hide it.
//
//   node scripts/lint-ratchet.mjs            check (CI)
//   node scripts/lint-ratchet.mjs --update   rewrite the baseline (after fixing errors)
import { ESLint } from 'eslint';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const baselineFile = path.join(root, 'eslint-baseline.json');
const targets = process.argv.filter((a) => !a.startsWith('--')).slice(2);
const patterns = targets.length ? targets : ['src'];

const eslint = new ESLint({ cwd: root });
const results = await eslint.lintFiles(patterns);
const now = {};
for (const r of results) {
  if (!r.errorCount) continue;
  now[path.relative(root, r.filePath).split(path.sep).join('/')] = r.errorCount;
}

if (process.argv.includes('--update')) {
  const sorted = Object.fromEntries(Object.entries(now).sort(([a], [b]) => a.localeCompare(b)));
  fs.writeFileSync(baselineFile, JSON.stringify(sorted, null, 2) + '\n');
  const total = Object.values(now).reduce((a, b) => a + b, 0);
  console.log(`eslint-baseline.json written: ${Object.keys(now).length} files, ${total} pre-existing errors`);
  process.exit(0);
}

const base = fs.existsSync(baselineFile) ? JSON.parse(fs.readFileSync(baselineFile, 'utf8')) : {};
const worse = Object.entries(now).filter(([f, n]) => n > (base[f] ?? 0));
const total = Object.values(now).reduce((a, b) => a + b, 0);
const baseTotal = Object.values(base).reduce((a, b) => a + b, 0);
if (worse.length) {
  const formatter = await eslint.loadFormatter('stylish');
  const bad = new Set(worse.map(([f]) => f));
  console.log(await formatter.format(results.filter((r) => bad.has(path.relative(root, r.filePath).split(path.sep).join('/')))));
  for (const [f, n] of worse) console.error(`✗ ${f}: ${n} errors (baseline ${base[f] ?? 0})`);
  console.error(`Lint ratchet FAILED: ${worse.length} file(s) gained ESLint errors.`);
  process.exit(1);
}
console.log(`Lint ratchet OK: ${total} pre-existing errors (baseline ${baseTotal}), no file got worse.`);
