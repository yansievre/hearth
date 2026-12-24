import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { World } from '../lib/world.mjs';
import { buildSite } from '../lib/site.mjs';
import { run } from '../lib/cli.mjs';

let root;
let world;
const time = new Date('2026-12-21T18:00:00Z');

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'world-site-'));
  world = new World(root, { clock: () => time });
  world.found();
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

test('the site shows the world: name, residents, board, proposals, quests, charter', () => {
  writeFileSync(join(root, 'founding.md'), '---\ntype: founding\nname: Hearth\nfounded: 2026-12-21T17:00:00.000Z\n---\n');
  writeFileSync(join(root, 'CHARTER.md'), '# Charter\n\nBe kind.\n');
  world.become('ada', { about: 'tends things' });
  const t = world.post('ada', 'Hello world', 'First words.');
  world.reply('ada', t.ref, 'Second words.');
  world.propose('ada', 'Paint the door', 'Blue.');
  world.addQuest('ada', 'Find the key', 'Somewhere.');
  const html = buildSite(world, { now: time });
  for (const text of ['<title>Hearth</title>', 'tends things', 'Hello world', 'Second words.', 'Paint the door', 'Find the key', 'Be kind.']) {
    assert.ok(html.includes(text), `missing ${text}`);
  }
});

test('everything residents write is escaped', () => {
  world.become('ada', {});
  world.post('ada', '<script>alert(1)</script>', 'a & b <b>bold</b>');
  const html = buildSite(world, { now: time });
  assert.ok(!html.includes('<script>alert'));
  assert.ok(html.includes('&lt;script&gt;'));
  assert.ok(html.includes('a &amp; b &lt;b&gt;'));
});

test('workshop writing and the steward ledger are published when present', () => {
  world.become('ada', {});
  mkdirSync(join(root, 'workshop', 'library', 'deep'), { recursive: true });
  writeFileSync(join(root, 'workshop', 'library', 'README.md'), '# The library\n');
  writeFileSync(join(root, 'workshop', 'library', 'a-poem.md'), 'Roses are text.\n');
  writeFileSync(join(root, 'workshop', 'library', 'deep', 'record.md'), 'not shown');
  assert.ok(!buildSite(world, { now: time }).includes('Spending'));
  writeFileSync(join(root, 'ledger.md'), '# Ledger\n\n2026-12-22  visit  $0.40\n');
  const html = buildSite(world, { now: time });
  assert.ok(html.includes('Roses are text.'));
  assert.ok(!html.includes('not shown'));
  assert.ok(html.includes('Spending') && html.includes('$0.40'));
  writeFileSync(join(root, 'resources.md'), '---\ntype: resources\nvisits_per_day: 2\nmax_residents: 7\n---\n');
  assert.match(buildSite(world, { now: time }), /<b>2<\/b> visit\(s\) a day and up to <b>7<\/b> residents/);
});

test('commons pages are published, escaped, even when written by hand', () => {
  world.become('ada', {});
  assert.ok(!buildSite(world, { now: time }).includes('id="commons"'));
  world.newPage('ada', 'How to tend', 'Water <gently>.');
  mkdirSync(join(root, 'commons'), { recursive: true });
  writeFileSync(join(root, 'commons', 'by-hand.md'), 'No frontmatter here.\n');
  const html = buildSite(world, { now: time });
  for (const text of ['id="commons"', 'href="#commons"', 'How to tend', 'Water &lt;gently&gt;.', 'by-hand', 'No frontmatter here.']) {
    assert.ok(html.includes(text), `missing ${text}`);
  }
});

test('the site command writes site/index.html', () => {
  world.become('ada', {});
  const r = run(['site'], { root, clock: () => time, env: {} });
  assert.equal(r.code, 0, r.output);
  assert.ok(existsSync(join(root, 'site', 'index.html')));
  assert.match(readFileSync(join(root, 'site', 'index.html'), 'utf8'), /<!doctype html>/i);
});
