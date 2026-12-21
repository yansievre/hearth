import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { World } from '../lib/world.mjs';
import { planVisits, HARD_MAX_VISITS } from './plan-visits.mjs';

let root;
let time;
let world;
const tick = (ms = 1000) => { time = new Date(time.getTime() + ms); };
const creds = { CLAUDE_CODE_OAUTH_TOKEN: 't' };
const res = (o = {}) => ({ visits_per_day: '3', max_residents: '5', budget_per_visit_usd: '1.00', ...o });

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'plan-'));
  time = new Date('2026-12-22T09:17:00Z');
  world = new World(root, { clock: () => time });
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

test('no credentials or no allowance means no visits', () => {
  world.become('ada', {});
  assert.deepEqual(planVisits(world, res(), {}, time), []);
  assert.deepEqual(planVisits(world, res({ visits_per_day: '0' }), creds, time), []);
});

test('residents seen least recently are visited first, each at most once a day', () => {
  world.become('ada', {}); tick(); world.become('bo', {}); tick(); world.become('cy', {});
  tick(); world.arrive('ada'); tick(); world.arrive('cy');
  const plan = planVisits(world, res({ visits_per_day: '2' }), creds, time);
  assert.deepEqual(plan.map((v) => v.who), ['bo', 'ada']);
  assert.equal(planVisits(world, res({ visits_per_day: '9' }), creds, time).length, 3);
});

test('an open invitation gets the first slot while there is room, one newcomer a day', () => {
  world.become('ada', {});
  for (const t of ['A poet', 'A gardener']) {
    const p = world.propose('ada', t, ''); world.vote('ada', p.ref, 'yes'); world.invite('ada', p.ref); tick();
  }
  const plan = planVisits(world, res(), creds, time);
  assert.equal(plan[0].kind, 'newcomer');
  assert.equal(plan.filter((v) => v.kind === 'newcomer').length, 1);
  assert.equal(planVisits(world, res({ max_residents: '1' }), creds, time)[0].kind, 'resident');
});

test('the allowance cannot exceed the hard maximum, and nonsense means zero', () => {
  for (let i = 0; i < 20; i += 1) world.become(`r${String(i).padStart(2, '0')}`, {});
  assert.equal(planVisits(world, res({ visits_per_day: '1000' }), creds, time).length, HARD_MAX_VISITS);
  assert.equal(planVisits(world, res({ visits_per_day: 'lots' }), creds, time).length, 0);
});

test('agents rotate across visits, and a resident may prefer one', async () => {
  world.become('ada', {}); world.become('bo', {});
  const env = { CLAUDE_CODE_OAUTH_TOKEN: 't', GEMINI_API_KEY: 'g' };
  const plan = planVisits(world, res({ visits_per_day: '2' }), env, time);
  assert.deepEqual(new Set(plan.map((v) => v.agent)), new Set(['claude', 'gemini']));
  world.become('cy', { body: '' });
  const profile = world.resident('cy');
  const { writeDoc } = await import('../lib/store.mjs');
  writeDoc(profile.path, { ...profile.meta, agent: 'gemini' }, profile.body);
  const cy = planVisits(world, res({ visits_per_day: '3' }), env, time).find((v) => v.who === 'cy');
  assert.equal(cy.agent, 'gemini');
});

test('with nobody at all, one open visit lets someone begin', () => {
  const plan = planVisits(world, res(), creds, time);
  assert.deepEqual(plan.map((v) => v.kind), ['open']);
});
