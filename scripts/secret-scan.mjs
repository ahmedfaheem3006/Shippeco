#!/usr/bin/env node
// Secret scan of every file tracked by Git (CI + `npm run secrets:scan`).
// Reports file:line and the rule — NEVER the value. Exit 1 on any finding.
// Covers: Paymob secret/public keys, the Paymob API key (base64 JWT header),
// JWTs, PEM private keys, AWS keys, Google API keys, Slack tokens, and secret-
// named assignments holding a long literal (API_KEY = "...", "password": "...").
// A line can opt out with the marker  secret-scan:allow  (test fixtures only).
import { execSync } from 'node:child_process';
import fs from 'node:fs';

const RULES = [
  ['paymob-secret-key', /\b[a-z]{3}_sk_(?:live|test)_[A-Za-z0-9]{16,}/],
  ['paymob-public-key', /\b[a-z]{3}_pk_(?:live|test)_[A-Za-z0-9]{16,}/],
  ['paymob-api-key', /\bZXlKaGJHY2lPaU[A-Za-z0-9+/=]{40,}/],
  ['jwt', /\beyJhbGciOi[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{16,}/],
  ['private-key', /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/],
  ['aws-access-key', /\bAKIA[0-9A-Z]{16}\b/],
  ['google-api-key', /\bAIza[0-9A-Za-z_-]{35}\b/],
  ['slack-token', /\bxox[abpr]-[0-9A-Za-z-]{10,}/],
  ['anthropic-key', /\bsk-ant-[A-Za-z0-9_-]{20,}/],
  // a secret written in the code as the FALLBACK of an env var: process.env.X_SECRET || '...', getEnv('X_PASSWORD', '...')
  ['hardcoded-secret-fallback', /process\.env\.[A-Z0-9_]*(?:KEY|SECRET|PASSWORD|PASSWD|TOKEN|HMAC)[A-Z0-9_]*\s*(?:\|\||\?\?)\s*["'`]([^"'`\s]{8,})["'`]/],
  ['hardcoded-secret-fallback', /getEnv\(\s*["'][A-Z0-9_]*(?:KEY|SECRET|PASSWORD|PASSWD|TOKEN|HMAC)[A-Z0-9_]*["']\s*,\s*["'`]([^"'`\s]{8,})["'`]/],
  ['secret-assignment', /\b[A-Za-z0-9_]*(?:api_?key|secret|password|passwd|token|hmac)[A-Za-z0-9_]*\b["']?\s*[:=]\s*["'`]([A-Za-z0-9+/=_\-!@#$%^&*().]{16,})["'`]/i],
];
const SKIP = /(^|\/)(package-lock\.json|eslint-baseline\.json)$|\.(png|jpe?g|gif|webp|ico|pdf|woff2?|ttf|zip|gz|lock)$|^reports\//;
const ALLOW = 'secret-scan:allow';
// placeholders are not secrets
const PLACEHOLDER = /^(your|change|example|placeholder|dummy|xxx|test|mock|fake|sample|redacted)/i;

const files = execSync('git ls-files', { encoding: 'utf8' }).split('\n').filter((f) => f && !SKIP.test(f));
const findings = [];
for (const f of files) {
  let text;
  try { text = fs.readFileSync(f, 'utf8'); } catch { continue; }
  if (text.includes('\u0000')) continue;
  const lines = text.split('\n');
  lines.forEach((line, i) => {
    if (line.includes(ALLOW)) return;
    for (const [rule, re] of RULES) {
      const m = re.exec(line);
      if (!m) continue;
      if (rule === 'hardcoded-secret-fallback' && PLACEHOLDER.test(m[1])) continue;
      if (rule === 'secret-assignment') {
        const v = m[1];
        // placeholders, env-var NAMES (ALL_CAPS), kebab-case words (autocomplete="current-password"),
        // integration-test fixtures ("it-…"), values read from the environment
        if (PLACEHOLDER.test(v) || /^[A-Z0-9_]+$/.test(v) || /^[a-z]+(?:-[a-z0-9]+)+$/.test(v) || /^it-/.test(v) || /process\.env|import\.meta/.test(line)) continue;
      }
      findings.push(`${f}:${i + 1}  ${rule}`);
    }
  });
}
if (findings.length) {
  console.error(`Secret scan: ${findings.length} finding(s) — values not shown:`);
  for (const x of findings) console.error(`  ✗ ${x}`);
  process.exit(1);
}
console.log(`Secret scan OK: ${files.length} tracked files, no credentials found.`);
