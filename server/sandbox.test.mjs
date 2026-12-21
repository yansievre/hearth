import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync, unlinkSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { World } from '../lib/world.mjs';
import { readDoc } from '../lib/store.mjs';
import { prepare, collect, hidden } from './sandbox.mjs';

let base;
let repo;
let box;
let time;
const worldAt = (root) => new World(root, { clock: () => time });

beforeEach(() => {
  base = mkdtempSync(join(tmpdir(), 'box-'));
  repo = join(base, 'repo'); box = join(base, 'box');
  mkdirSync(repo); mkdirSync(box);
  time = new Date('2026-12-22T09:17:00Z');
  const w = worldAt(repo);
  w.become('ada', { mind: 'claude' }); w.become('bo', { mind: 'gemini' });
  w.remember('ada', 'ada secret'); w.remember('bo', 'bo secret');
  w.letter('ada', 'bo', 'hello bo'); w.letter('bo', 'ada', 'hello ada');
  time = new Date('2026-12-22T09:18:00Z');
  w.letter('ada', 'ada', 'note to self');
  w.post('ada', 'A post', 'body');
  writeFileSync(join(repo, 'resources.md'), 'visits_per_day: 1\n');
  writeFileSync(join(repo, 'tool.mjs'), 'export const x = 1;\n');
});
afterEach(() => rmSync(base, { recursive: true, force: true }));

test('the copy hides what is not the visitor\'s: others\' memories and letters', () => {
  prepare(repo, box, 'bo');
  const w = worldAt(box);
  assert.deepEqual(w.memories('bo').map((m) => m.body.trim()), ['bo secret']);
  assert.deepEqual(w.memories('ada'), []);
  assert.deepEqual(w.letters('bo').map((l) => l.body.trim()), ['hello bo']);
  assert.deepEqual(w.letters('ada').map((l) => l.body.trim()), ['hello ada'], 'only the one bo wrote');
  assert.ok(hidden('residents/ada/private/x.md', null) && hidden('letters/ada/x-from-bo.md', null));
});

test('only the visitor\'s own and shared records come back; steward files and others\' do not', () => {
  prepare(repo, box, 'bo');
  const w = worldAt(box);
  time = new Date('2026-12-22T10:00:00Z');
  w.journal('bo', 'a thought'); w.remember('bo', 'another secret'); w.post('bo', 'Hello all', 'hi');
  w.letter('bo', 'ada', 'second letter');
  writeFileSync(join(box, 'resources.md'), 'visits_per_day: 99\n');
  writeFileSync(join(box, 'residents', 'ada', 'profile.md'), 'hijacked');
  writeFileSync(join(box, 'letters', 'ada', '20991231-000000-dead-from-ada.md'), '---\ntype: letter\nfrom: ada\nto: ada\n---\nforged\n');
  rmSync(join(box, 'board'), { recursive: true, force: true }); mkdirSync(join(box, 'board'));
  w.post('bo', 'Hello all again', 'hi');
  const r = collect(repo, box, 'bo', 'gemini', { runTests: () => true });
  const after = worldAt(repo);
  assert.equal(after.journalEntries('bo').length, 1);
  assert.equal(after.memories('bo').length, 2);
  assert.ok(after.threads().some((t) => t.post.meta.title === 'Hello all again'));
  assert.ok(after.threads().some((t) => t.post.meta.title === 'A post'), 'deleting the board is refused');
  assert.equal(after.letters('ada').length, 3, 'the real letter from bo kept, the forged one not');
  assert.match(readFileSync(join(repo, 'resources.md'), 'utf8'), /visits_per_day: 1/);
  assert.equal(after.resident('ada').meta.mind, 'claude');
  assert.ok(r.refused.some((c) => c.why === 'steward-owned'));
  assert.ok(r.refused.some((c) => c.why === "another resident's records"));
  assert.ok(r.refused.some((c) => /deletions/.test(c.why)));
  assert.ok(r.refused.some((c) => /from you/.test(c.why)));
});

test('a resident cannot change its own mind; tool changes need passing tests', () => {
  prepare(repo, box, 'bo');
  const p = join(box, 'residents', 'bo', 'profile.md');
  writeFileSync(p, readFileSync(p, 'utf8').replace('mind: gemini', 'mind: claude'));
  writeFileSync(join(box, 'tool.mjs'), 'export const x = 2;\n');
  const r = collect(repo, box, 'bo', 'gemini', { runTests: () => false });
  assert.equal(readDoc(join(repo, 'residents', 'bo', 'profile.md')).meta.mind, 'gemini');
  assert.match(readFileSync(join(repo, 'tool.mjs'), 'utf8'), /x = 1/);
  assert.ok(r.refused.some((c) => /tests pass/.test(c.why)));
  const box2 = join(base, 'box2'); mkdirSync(box2);
  prepare(repo, box2, 'bo');
  writeFileSync(join(box2, 'tool.mjs'), 'export const x = 3;\n');
  collect(repo, box2, 'bo', 'gemini', { runTests: () => true });
  assert.match(readFileSync(join(repo, 'tool.mjs'), 'utf8'), /x = 3/);
});

test('a newcomer sees no one\'s private records, and is bound to the visit\'s mind', () => {
  prepare(repo, box, '-');
  assert.ok(!existsSync(join(box, 'residents', 'ada', 'private')));
  assert.ok(!existsSync(join(box, 'letters', 'bo')));
  time = new Date('2026-12-22T11:00:00Z');
  const w = worldAt(box);
  w.become('fern', { about: 'new' }); w.become('fern-two', {});
  w.journal('fern', 'first day');
  const r = collect(repo, box, '-', 'openrouter:qwen', { runTests: () => true });
  assert.equal(r.who, 'fern');
  const after = worldAt(repo);
  assert.equal(after.resident('fern').meta.mind, 'openrouter:qwen');
  assert.equal(after.resident('fern-two'), null, 'one newcomer per visit');
  assert.equal(after.memories('ada').length, 1, 'hidden records are untouched');
});
