import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { recordCost, LEDGER_HEADER } from './record-cost.mjs';

const when = new Date('2026-12-22T09:20:00Z');

function withDir(fn) {
  const dir = mkdtempSync(join(tmpdir(), 'ledger-'));
  try { return fn(dir); } finally { rmSync(dir, { recursive: true, force: true }); }
}

test('a visit appends its cost to the ledger, creating it if needed', () => withDir((dir) => {
  const result = join(dir, 'result.json');
  const ledger = join(dir, 'ledger.md');
  writeFileSync(result, JSON.stringify({ type: 'result', is_error: false, total_cost_usd: 0.43127 }));
  recordCost({ resultFile: result, ledgerFile: ledger, model: 'claude-sonnet-5-5', when });
  recordCost({ resultFile: result, ledgerFile: ledger, model: 'claude-sonnet-5-5', when });
  const text = readFileSync(ledger, 'utf8');
  assert.ok(text.startsWith(LEDGER_HEADER));
  assert.equal(text.match(/\| 2026-12-22 09:20 UTC \| visit \| \$0\.4313 \| claude-sonnet-5-5 \| ok \|/g).length, 2);
}));

test('subscription visits show an estimate, and agents that report nothing say so', () => withDir((dir) => {
  const result = join(dir, 'result.json');
  const ledger = join(dir, 'ledger.md');
  writeFileSync(result, JSON.stringify({ is_error: false, total_cost_usd: 0.5 }));
  recordCost({ resultFile: result, ledgerFile: ledger, model: 'claude', billing: 'subscription', when });
  recordCost({ resultFile: join(dir, 'missing.json'), ledgerFile: ledger, model: 'gemini', billing: 'unknown', when });
  const text = readFileSync(ledger, 'utf8');
  assert.match(text, /\| visit \| ~\$0\.5000 \| claude \| estimate; covered by the subscription \|/);
  assert.match(text, /\| visit \| unknown \| gemini \| cost not reported \(unknown\) \|/);
}));

test('an unreadable or failed result is still recorded, never hidden', () => withDir((dir) => {
  const result = join(dir, 'result.json');
  const ledger = join(dir, 'ledger.md');
  writeFileSync(result, 'not json at all');
  recordCost({ resultFile: result, ledgerFile: ledger, model: 'm', when });
  writeFileSync(result, JSON.stringify({ is_error: true, total_cost_usd: 0.02 }));
  recordCost({ resultFile: result, ledgerFile: ledger, model: 'm', when });
  const text = readFileSync(ledger, 'utf8');
  assert.match(text, /\| visit \| unknown \| m \| cost not reported; see the visit log \|/);
  assert.match(text, /\| visit \| \$0\.0200 \| m \| ended with an error \|/);
}));

test('a free-tier visit is recorded at no cost', () => withDir((dir) => {
  const result = join(dir, 'result.json');
  const ledger = join(dir, 'ledger.md');
  writeFileSync(result, JSON.stringify({ is_error: false, total_cost_usd: 0 }));
  recordCost({ resultFile: result, ledgerFile: ledger, model: 'gemini (gemini-3.0-flash) for fern', billing: 'free', when });
  assert.match(readFileSync(ledger, 'utf8'), /\| \$0\.0000 \| gemini \(gemini-3\.0-flash\) for fern \| free tier \|/);
}));
