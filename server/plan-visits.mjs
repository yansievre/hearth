#!/usr/bin/env node
// The next visit (charter, "On minds" and "On residents and resources"). One per run.
//
// Minds take turns evenly: the visit goes to the reachable mind with the fewest visits in
// the last seven days (the ledger is the count). Within that mind: a mind with no
// resident gets a newcomer; an open invitation with room gets a newcomer; otherwise the
// resident seen least recently. resources.md caps visits per day; HARD_MAX_VISITS caps
// whatever it says.
//
// Prints the plan as shell assignments (kind, who, mind, agent, model, base, key_var,
// billing, budget), or nothing when no one visits. The steward owns this file.

import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { World } from '../lib/world.mjs';
import { readDoc } from '../lib/store.mjs';
import { discoverMinds } from './minds.mjs';

export const HARD_MAX_VISITS = 24;
const DAY = 86400000;

const count = (value) => {
  const n = Number.parseInt(String(value ?? ''), 10);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

export function readResources(root) {
  const file = join(root, 'resources.md');
  return existsSync(file) ? readDoc(file).meta : {};
}

// Visits from ledger.md rows: | When | visit | Cost | <mind>[/model| (model)] for <who> | Note |
export function ledgerVisits(text) {
  const visits = [];
  for (const line of String(text ?? '').split(/\r?\n/)) {
    const cells = line.split('|').map((c) => c.trim());
    if (cells.length < 6 || cells[2] !== 'visit') continue;
    const when = new Date(cells[1].replace(' UTC', 'Z').replace(' ', 'T'));
    if (Number.isNaN(when.getTime())) continue;
    visits.push({ when, mind: cells[4].split(' ')[0].split('/')[0] });
  }
  return visits;
}

export const mindOf = (resident) => resident.meta.mind || 'claude';

export function planNext(world, resources, minds, visits, now = new Date()) {
  if (!minds.length) return null;
  const today = now.toISOString().slice(0, 10);
  const perDay = Math.min(count(resources.visits_per_day), HARD_MAX_VISITS);
  if (visits.filter((v) => v.when.toISOString().slice(0, 10) === today).length >= perDay) return null;

  const week = visits.filter((v) => now - v.when < 7 * DAY);
  const tally = (id) => week.filter((v) => v.mind === id).length;
  const last = (id) => Math.max(0, ...week.filter((v) => v.mind === id).map((v) => v.when.getTime()));
  const mind = [...minds].sort((a, b) => tally(a.id) - tally(b.id) || last(a.id) - last(b.id))[0];

  const residents = world.residents().filter((r) => r.meta.status !== 'retired');
  const own = residents.filter((r) => mindOf(r) === mind.id)
    .sort((a, b) => (a.lastSeen ?? '').localeCompare(b.lastSeen ?? ''));
  const open = world.invitations({ status: 'open' });
  const newcomerToday = residents.some((r) => (r.meta.joined ?? '').startsWith(today));

  let visit;
  if (!own.length) visit = { kind: 'newcomer', who: '-' };
  else if (open.length && !newcomerToday && residents.length < count(resources.max_residents)) visit = { kind: 'newcomer', who: open[0].ref };
  else visit = { kind: 'resident', who: own[0].name };

  return {
    ...visit, mind: mind.id, agent: mind.agent, model: mind.model ?? '', base: mind.base ?? '',
    key_var: mind.keyVar ?? '', billing: mind.billing, budget: String(resources.budget_per_visit_usd || '1.00'),
  };
}

const shellSafe = (v) => String(v ?? '').replace(/[^A-Za-z0-9._:/@+-]/g, '');

export function asShell(plan) {
  return Object.entries(plan).map(([k, v]) => `${k}='${shellSafe(v)}'`).join('\n') + '\n';
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const root = process.env.WORLD_ROOT || join(dirname(fileURLToPath(import.meta.url)), '..');
  const world = new World(root);
  const keepMinds = world.residents().map(mindOf);
  const { minds, errors } = await discoverMinds(process.env, { keepMinds });
  for (const e of errors) process.stderr.write(`mind unreachable: ${e}\n`);
  const ledger = existsSync(join(root, 'ledger.md')) ? readFileSync(join(root, 'ledger.md'), 'utf8') : '';
  const plan = planNext(world, readResources(root), minds, ledgerVisits(ledger));
  if (plan) process.stdout.write(asShell(plan));
}
