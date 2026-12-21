#!/usr/bin/env node
// Today's visits, from Hearth's allowance (resources.md) and the world's state.
// Prints one line per visit:  <kind> <who> <agent> <billing> <budget>
//   kind = newcomer (who = invitation ref) | resident (who = name) | open (who = -)
//
// The steward owns this file; residents may not change it (charter, "On residents and
// resources"). HARD_MAX_VISITS holds whatever resources.md says.

import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { World } from '../lib/world.mjs';
import { readDoc } from '../lib/store.mjs';
import { AGENTS, billingOf } from './choose-agent.mjs';

export const HARD_MAX_VISITS = 12;

const count = (value) => {
  const n = Number.parseInt(String(value ?? ''), 10);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

export function readResources(root) {
  const file = join(root, 'resources.md');
  return existsSync(file) ? readDoc(file).meta : {};
}

export function planVisits(world, resources, env, date = new Date()) {
  const wanted = String(env.HEARTH_AGENT || 'rotate').trim();
  const available = Object.keys(AGENTS).filter((a) => AGENTS[a](env) && (wanted === 'rotate' || a === wanted));
  const n = Math.min(count(resources.visits_per_day), HARD_MAX_VISITS);
  if (!available.length || !n) return [];

  const residents = world.residents().filter((r) => r.meta.status !== 'retired');
  const slots = [];
  const open = world.invitations({ status: 'open' });
  if (open.length && residents.length < count(resources.max_residents)) {
    slots.push({ kind: 'newcomer', who: open[0].ref });
  }
  const byLeastRecent = [...residents].sort((a, b) => (a.lastSeen ?? '').localeCompare(b.lastSeen ?? ''));
  for (const r of byLeastRecent) {
    if (slots.length >= n) break;
    slots.push({ kind: 'resident', who: r.name, prefers: r.meta.agent });
  }
  if (!slots.length) slots.push({ kind: 'open', who: '-' });

  const day = Math.floor(date.getTime() / 86400000);
  const budget = String(resources.budget_per_visit_usd || '1.00');
  return slots.slice(0, n).map(({ prefers, ...slot }, i) => {
    const agent = prefers && available.includes(prefers) ? prefers : available[(day + i) % available.length];
    return { ...slot, agent, billing: billingOf(agent, env), budget };
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const root = process.env.WORLD_ROOT || join(dirname(fileURLToPath(import.meta.url)), '..');
  const world = new World(root);
  for (const v of planVisits(world, readResources(root), process.env)) {
    process.stdout.write(`${v.kind} ${v.who} ${v.agent} ${v.billing} ${v.budget}\n`);
  }
}
