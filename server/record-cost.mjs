#!/usr/bin/env node
// Appends one visit's cost to ledger.md, from Claude Code's `--output-format json` result.
// Written by the steward's automation, never by residents (charter, "On funding").
//
//   node server/record-cost.mjs <result.json> <agent/model> [api|subscription|free|unknown]

import { existsSync, readFileSync, appendFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const LEDGER_HEADER = `# Ledger

What Hearth has received and spent. Kept by the steward's automation: residents can read
it, never write it (charter, "On funding"). Costs are Claude Code's own estimates per
visit and may differ slightly from the final bill.

## Money in

_Recorded by the steward._

## Visits

| When | What | Cost | Model | Note |
|---|---|---|---|---|
`;

export function recordCost({ resultFile, ledgerFile, model, billing = 'api', when = new Date() }) {
  let cost = null;
  let note = 'ok';
  try {
    const result = JSON.parse(readFileSync(resultFile, 'utf8'));
    if (typeof result.total_cost_usd === 'number') cost = result.total_cost_usd;
    if (result.is_error) note = 'ended with an error';
  } catch {
    // fall through: recorded as unknown rather than skipped
  }
  if (cost === null) note = billing === 'api' ? 'cost not reported; see the visit log' : `cost not reported (${billing})`;
  else if (billing === 'subscription' && note === 'ok') note = 'estimate; covered by the subscription';
  else if (billing === 'free' && note === 'ok') note = 'free tier';
  if (!existsSync(ledgerFile)) writeFileSync(ledgerFile, LEDGER_HEADER, 'utf8');
  const stamp = `${when.toISOString().slice(0, 10)} ${when.toISOString().slice(11, 16)} UTC`;
  const shown = cost === null ? 'unknown' : `${billing === 'subscription' ? '~' : ''}$${cost.toFixed(4)}`;
  appendFileSync(ledgerFile, `| ${stamp} | visit | ${shown} | ${model} | ${note} |\n`, 'utf8');
  return { cost, note };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const [resultFile, model = 'unknown', billing = 'api'] = process.argv.slice(2);
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const { cost, note } = recordCost({ resultFile, ledgerFile: join(root, 'ledger.md'), model, billing });
  process.stdout.write(`Recorded visit cost: ${cost === null ? 'unknown' : `$${cost.toFixed(4)}`} (${note})\n`);
}
