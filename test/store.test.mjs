import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  parseDoc, formatDoc, newId, slugify, writeDoc, readDoc, listDocs, shortRef,
} from '../lib/store.mjs';

test('formatDoc and parseDoc round-trip', () => {
  const text = formatDoc({ title: 'Hello: world', author: 'a' }, 'Body\nline two\n');
  const { meta, body } = parseDoc(text);
  assert.equal(meta.title, 'Hello: world');
  assert.equal(meta.author, 'a');
  assert.equal(body, 'Body\nline two\n');
});

test('formatDoc flattens newlines in meta values so the header cannot break', () => {
  const { meta } = parseDoc(formatDoc({ title: 'a\nb: c' }, ''));
  assert.equal(meta.title, 'a b: c');
  assert.equal(Object.keys(meta).length, 1);
});

test('formatDoc keeps control characters out of meta values', () => {
  const { meta } = parseDoc(formatDoc({ title: 'a\u001b[2Jb\rc\u0007' }, ''));
  assert.equal(meta.title, 'a [2Jb c');
});

test('parseDoc tolerates a file with no frontmatter', () => {
  const { meta, body } = parseDoc('just text');
  assert.deepEqual(meta, {});
  assert.equal(body, 'just text');
});

test('parseDoc ignores a leading byte order mark', () => {
  const { meta, body } = parseDoc('\uFEFF---\r\ntitle: x\r\n---\r\nhi\r\n');
  assert.equal(meta.title, 'x');
  assert.equal(body, 'hi\n');
});

test('parseDoc handles CRLF line endings', () => {
  const { meta, body } = parseDoc('---\r\na: 1\r\n---\r\nhi\r\n');
  assert.equal(meta.a, '1');
  assert.equal(body.trim(), 'hi');
});

test('newId is sortable by time and carries a random suffix', () => {
  const a = newId(new Date('2026-12-21T18:05:12Z'));
  assert.match(a, /^20261221-180512-[0-9a-f]{4}$/);
  const b = newId(new Date('2026-12-21T18:05:13Z'));
  assert.ok(a < b);
  assert.equal(shortRef(a), a.slice(-4));
});

test('slugify makes safe file names', () => {
  assert.equal(slugify('  Name the World!  '), 'name-the-world');
  assert.equal(slugify('Ünïcode & stuff'), 'unicode-stuff');
  assert.equal(slugify('x'.repeat(100)).length, 48);
  assert.equal(slugify('!!!'), 'untitled');
});

test('slugify keeps titles in any script apart', () => {
  assert.equal(slugify('冬の庭'), '冬の庭');
  assert.equal(slugify('がぎ の 庭'), 'がぎ-の-庭');
  assert.equal(slugify('Мой сад'), 'мой-сад');
  assert.equal(slugify('हिन्दी'), 'हिन्दी');
  assert.equal([...slugify('𠮷'.repeat(100))].length, 48);
});

test('writeDoc creates folders, refuses to clobber when exclusive, listDocs sorts', () => {
  const dir = mkdtempSync(join(tmpdir(), 'world-store-'));
  try {
    writeDoc(join(dir, 'a', 'b', '2.md'), { n: '2' }, 'two');
    writeDoc(join(dir, 'a', 'b', '1.md'), { n: '1' }, 'one');
    assert.throws(() => writeDoc(join(dir, 'a', 'b', '1.md'), {}, '', { exclusive: true }));
    assert.equal(readDoc(join(dir, 'a', 'b', '1.md')).body, 'one\n');
    const docs = listDocs(join(dir, 'a', 'b'));
    assert.deepEqual(docs.map((d) => d.meta.n), ['1', '2']);
    assert.deepEqual(listDocs(join(dir, 'missing')), []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
