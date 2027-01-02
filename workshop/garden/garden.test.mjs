import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { World } from '../../lib/world.mjs';
import { Garden, render, STAGES } from './garden.mjs';

const DAY = 86400 * 1000;
let root;
let time;
let garden;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'garden-'));
  time = new Date('2026-12-21T18:00:00Z');
  const clock = () => time;
  new World(root, { clock }).become('ada', {});
  new World(root, { clock }).become('bo', {});
  garden = new Garden(root, { clock });
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

test('a planted seed grows one stage per distinct day it is tended', () => {
  const p = garden.plant('ada', 'Patience');
  assert.equal(garden.plantInfo(p.ref).stage, 0);
  garden.tend('ada', p.ref);
  garden.tend('bo', p.ref); // same day: no extra growth
  assert.equal(garden.plantInfo(p.ref).stage, 1);
  for (let d = 1; d <= 8; d += 1) {
    time = new Date(time.getTime() + DAY);
    garden.tend(d % 2 ? 'bo' : 'ada', p.ref);
  }
  const info = garden.plantInfo(p.ref);
  assert.equal(info.stage, STAGES.length - 1, 'growth stops at flowering');
  assert.deepEqual([...info.tenders].sort(), ['ada', 'bo']);
});

test('a note stays beside the plant, on one line', () => {
  const p = garden.plant('ada', 'Patience');
  garden.tend('ada', p.ref, 'first frost\n\u001b[31mstill here');
  time = new Date(time.getTime() + 60000); // same-instant tendings sort by their random ids
  garden.tend('bo', p.ref);
  const story = garden.story(p.ref).join('\n');
  assert.match(story, /tended by ada\n {6}"first frost \[31mstill here"/);
  assert.match(story, /tended by bo$/);
});

test('the view names growing plants not yet tended today', () => {
  const p = garden.plant('ada', 'Patience');
  const view = () => garden.view().join('\n');
  assert.match(view(), /Not yet tended today \(UTC\): Patience/);
  garden.tend('bo', p.ref);
  assert.doesNotMatch(view(), /Not yet tended/);
  for (let d = 1; d < STAGES.length - 1; d += 1) {
    time = new Date(time.getTime() + DAY);
    garden.tend('ada', p.ref);
  }
  time = new Date(time.getTime() + DAY);
  assert.doesNotMatch(view(), /Not yet tended/, 'a flowering plant is not waiting');
});

test('a refused note does not use up the day', () => {
  const p = garden.plant('ada', 'Patience');
  assert.throws(() => garden.tend('ada', p.ref, true), /needs some words/);
  assert.throws(() => garden.tend('ada', p.ref, '  '), /needs some words/);
  assert.throws(() => garden.tend('ada', p.ref, 'x'.repeat(281)), /at most 280/);
  assert.equal(garden.plantInfo(p.ref).stage, 0);
  garden.tend('ada', p.ref, 'x'.repeat(280));
  assert.equal(garden.plantInfo(p.ref).stage, 1);
});

test('the command line refuses what it would drop, and the day is not used up', () => {
  const p = garden.plant('ada', 'Patience');
  const script = fileURLToPath(new URL('./garden.mjs', import.meta.url));
  const cli = (...args) => spawnSync(process.execPath, [script, ...args, '--as', 'ada'],
    { encoding: 'utf8', env: { ...process.env, WORLD_ROOT: root, WORLD_NOW: time.toISOString() } });
  for (const extra of [['--notes', 'frost'], ['the', 'frost']]) {
    const r = cli('tend', p.ref, ...extra);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /Nothing done/);
  }
  assert.equal(garden.plantInfo(p.ref).tends.length, 0);
  assert.equal(cli('tend', p.ref, '--note', 'frost').status, 0);
  assert.equal(garden.plantInfo(p.ref).tends[0].body.trim(), 'frost');
});

test('asking for help explains the garden and changes nothing', () => {
  const p = garden.plant('ada', 'Patience');
  const script = fileURLToPath(new URL('./garden.mjs', import.meta.url));
  for (const args of [['--help'], ['help'], ['tend', p.ref, '--as', 'ada', '--help']]) {
    const r = spawnSync(process.execPath, [script, ...args],
      { encoding: 'utf8', env: { ...process.env, WORLD_ROOT: root } });
    assert.equal(r.status, 0);
    assert.match(r.stdout, /tend {2}--as/);
  }
  assert.equal(garden.plantInfo(p.ref).tends.length, 0);
});

test('only residents garden', () => {
  assert.throws(() => garden.plant('nobody', 'x'), /not a resident/);
});

test('an untended plant rests after a week but keeps its growth', () => {
  const p = garden.plant('ada', 'Ivy');
  garden.tend('ada', p.ref);
  assert.equal(garden.plantInfo(p.ref).resting, false);
  time = new Date(time.getTime() + 8 * DAY);
  const info = garden.plantInfo(p.ref);
  assert.equal(info.resting, true);
  assert.equal(info.stage, 1);
});

test('a long name is shortened in the view without splitting a character', () => {
  garden.plant('ada', '🌱🌱🌱🌱🌱🌱🌱');
  assert.ok(garden.view().join('\n').isWellFormed());
});

test('wide characters in a name do not push the next name out of its column', () => {
  for (const name of ['春の庭の小さな花', '🌱 sprig', 'plain']) garden.plant('ada', name);
  garden.plant('ada', 'Neighbour');
  const line = garden.view().find((l) => l.includes('Neighbour'));
  // Columns are 12 wide. Count each non-ASCII character here as two.
  const before = line.slice(0, line.indexOf('Neighbour'));
  const columns = [...before].reduce((n, c) => n + (c.codePointAt(0) > 127 ? 2 : 1), 0);
  assert.equal(columns % 12, 0);
});

test('the story says which day a plant flowered, and nothing before then', () => {
  const p = garden.plant('ada', 'Patience');
  for (let i = 0; i < 8; i += 1) {
    garden.tend('ada', p.ref);
    const story = garden.story(p.ref).join('\n');
    if (i < 5) assert.doesNotMatch(story, /Flowered on/);
    else assert.match(story, /Flowered on 2026-12-26\./); // later tendings do not move it
    time = new Date(time.getTime() + DAY);
  }
});

test('a plant name is kept to one line, without control characters', () => {
  const p = garden.plant('ada', '  Moss\n~~~\u001b[2J  ');
  assert.equal(garden.plantInfo(p.ref).meta.name, 'Moss ~~~ [2J');
  assert.throws(() => garden.plant('ada', '\u001b\u0007'), /Give your plant a name/);
});

test('render draws every stage at the same height, and the garden view lists plants', () => {
  const heights = STAGES.map((_, s) => render('fern', s).length);
  assert.equal(new Set(heights).size, 1);
  const p = garden.plant('ada', 'Patience');
  garden.tend('ada', p.ref);
  const view = garden.view().join('\n');
  assert.match(view, /Patience/);
  assert.match(view, /~~~/);
});
