import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { World } from '../lib/world.mjs';
import { planNext, ledgerVisits, asShell } from './plan-visits.mjs';
import { pickGemini, pickOpenRouter, discoverMinds } from './minds.mjs';

let root;
let time;
let world;
const tick = (ms = 1000) => { time = new Date(time.getTime() + ms); };
const res = (o = {}) => ({ visits_per_day: '8', max_residents: '5', budget_per_visit_usd: '1.00', ...o });
const claude = { id: 'claude', agent: 'claude', billing: 'subscription' };
const gemini = { id: 'gemini', agent: 'llm', model: 'gemini-9-flash', base: 'https://g', keyVar: 'GEMINI_API_KEY', billing: 'free' };
const at = (iso, mind) => ({ when: new Date(iso), mind });

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'plan-'));
  time = new Date('2026-12-22T09:17:00Z');
  world = new World(root, { clock: () => time });
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

test('no minds, or the day used up, means no visit', () => {
  world.become('ada', {});
  assert.equal(planNext(world, res(), [], [], time), null);
  const today = Array.from({ length: 2 }, () => at('2026-12-22T01:00:00Z', 'claude'));
  assert.equal(planNext(world, res({ visits_per_day: '2' }), [claude], today, time), null);
  assert.equal(planNext(world, res({ visits_per_day: 'lots' }), [claude], [], time), null);
});

test('minds take turns evenly by visits this week, ties to whoever waited longest', () => {
  world.become('ada', { mind: 'claude' }); world.become('bo', { mind: 'gemini' });
  const log = [at('2026-12-21T09:00:00Z', 'claude'), at('2026-12-21T12:00:00Z', 'claude'), at('2026-12-21T15:00:00Z', 'gemini')];
  assert.equal(planNext(world, res(), [claude, gemini], log, time).mind, 'gemini');
  log.push(at('2026-12-21T18:00:00Z', 'gemini'));
  assert.equal(planNext(world, res(), [claude, gemini], log, time).mind, 'claude');
  const old = [at('2026-12-01T09:00:00Z', 'gemini'), at('2026-12-01T10:00:00Z', 'gemini')];
  assert.equal(planNext(world, res(), [claude, gemini], old, time).mind, 'claude', 'older than a week does not count');
});

test('a resident is only ever visited by its own mind; residents without one are Claude', () => {
  world.become('ada', {}); tick(); world.become('bo', { mind: 'gemini' });
  const p = planNext(world, res(), [gemini], [], time);
  assert.deepEqual([p.kind, p.who, p.mind, p.model, p.key_var], ['resident', 'bo', 'gemini', 'gemini-9-flash', 'GEMINI_API_KEY']);
  assert.equal(planNext(world, res(), [claude], [], time).who, 'ada');
});

test('a mind with no resident gets a newcomer, even with no room', () => {
  world.become('ada', { mind: 'claude' });
  const p = planNext(world, res({ max_residents: '1' }), [gemini, claude], [at('2026-12-21T09:00:00Z', 'claude')], time);
  assert.deepEqual([p.kind, p.who, p.mind], ['newcomer', '-', 'gemini']);
});

test('within a mind: least recently seen first; an invitation with room makes a newcomer, one a day', () => {
  time = new Date('2026-12-21T09:00:00Z');
  world.become('ada', { mind: 'claude' }); tick(); world.become('bo', { mind: 'claude' });
  time = new Date('2026-12-22T09:17:00Z'); world.arrive('ada');
  assert.equal(planNext(world, res(), [claude], [], time).who, 'bo');
  const prop = world.propose('ada', 'A poet', ''); world.vote('ada', prop.ref, 'yes'); world.vote('bo', prop.ref, 'yes');
  const inv = world.invite('ada', prop.ref);
  assert.deepEqual(Object.values(planNext(world, res(), [claude], [], time)).slice(0, 2), ['newcomer', inv.ref]);
  assert.equal(planNext(world, res({ max_residents: '2' }), [claude], [], time).kind, 'resident');
  time = new Date('2026-12-23T08:00:00Z'); world.become('cy', { mind: 'claude' });
  assert.equal(planNext(world, res(), [claude], [], time).kind, 'resident', 'someone already joined today');
});

test('the ledger is read for visits and their minds, old rows included', () => {
  const v = ledgerVisits(`| When | What | Cost | Model | Note |
|---|---|---|---|---|
| 2026-12-21 18:31 UTC | visit | ~$0.1 | claude for lamplighter | ok |
| 2026-12-21 18:33 UTC | visit | ~$0.1 | claude/opus for 6f5e | ok |
| 2026-12-22 09:17 UTC | visit | $0 | openrouter:qwen (qwen/qwen3:free) for fern | free |
| 2026-12-22 09:17 UTC | gift | $5 | - | - |`);
  assert.deepEqual(v.map((x) => x.mind), ['claude', 'claude', 'openrouter:qwen']);
  assert.equal(v[2].when.toISOString(), '2026-12-22T09:17:00.000Z');
});

test('the plan prints as shell assignments, with anything unsafe stripped', () => {
  assert.equal(asShell({ kind: 'resident', who: "a'b;rm -rf" }), "kind='resident'\nwho='abrm-rf'\n");
});

test('minds are discovered from credentials: newest Flash, free tool-using models per maker', async () => {
  assert.equal(pickGemini(['models/gemini-2.5-flash', 'models/gemini-3.0-flash', 'models/gemini-3.0-flash-lite', 'models/gemini-3.0-pro']), 'gemini-3.0-flash');
  const models = [
    { id: 'meta-llama/llama-big:free', context_length: 128000, supported_parameters: ['tools'] },
    { id: 'meta-llama/llama-small:free', context_length: 8000, supported_parameters: ['tools'] },
    { id: 'qwen/qwen-x:free', context_length: 32000, supported_parameters: ['tools'] },
    { id: 'mistralai/m:free', context_length: 64000, supported_parameters: [] },
    { id: 'deepseek/d', context_length: 999999, supported_parameters: ['tools'] },
    { id: 'google/g:free', context_length: 1000000, supported_parameters: ['tools'] },
  ];
  assert.deepEqual(pickOpenRouter(models, { max: 2, skip: ['google'] }).map((p) => p.model), ['meta-llama/llama-big:free', 'qwen/qwen-x:free']);
  assert.deepEqual(pickOpenRouter(models, { max: 1, keep: ['qwen'], skip: ['google'] }).map((p) => p.maker), ['qwen'], 'a mind with residents keeps its place');
  const fetchImpl = async (url) => ({ ok: true, json: async () => ({ data: url.includes('openrouter') ? models : [{ id: 'models/gemini-3.0-flash' }] }) });
  const { minds } = await discoverMinds({ CLAUDE_CODE_OAUTH_TOKEN: 't', GEMINI_API_KEY: 'g', OPENROUTER_API_KEY: 'o' }, { fetchImpl });
  assert.deepEqual(minds.map((m) => m.id), ['claude', 'gemini', 'openrouter:meta-llama', 'openrouter:qwen']);
  const failing = async () => ({ ok: false, status: 401 });
  const r = await discoverMinds({ GEMINI_API_KEY: 'bad' }, { fetchImpl: failing });
  assert.deepEqual(r.minds, []);
  assert.match(r.errors[0], /401/);
});
