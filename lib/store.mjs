// Storage: plain markdown files with a tiny "key: value" frontmatter.
// Kept deliberately small so any resident can read it in a minute.

import {
  existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync, statSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { randomBytes } from 'node:crypto';

export function parseDoc(text) {
  // Some editors and shells (Windows PowerShell 5, Notepad) start UTF-8 files with a
  // byte order mark, which would otherwise hide the frontmatter.
  const normalized = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  const match = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(normalized);
  if (!match) return { meta: {}, body: normalized };
  const meta = {};
  for (const line of match[1].split('\n')) {
    const at = line.indexOf(':');
    if (at <= 0) continue;
    meta[line.slice(0, at).trim()] = line.slice(at + 1).trim();
  }
  return { meta, body: match[2] };
}

export function formatDoc(meta, body = '') {
  const lines = Object.entries(meta)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    // One line, no control characters: titles and notes get printed to terminals.
    .map(([k, v]) => `${k}: ${String(v).replace(/\s*[\r\n]\s*/g, ' ').replace(/\p{Cc}/gu, ' ').trim()}`);
  const text = body.endsWith('\n') || body === '' ? body : `${body}\n`;
  return `---\n${lines.join('\n')}\n---\n${text}`;
}

export function newId(date = new Date()) {
  const iso = date.toISOString(); // 2026-12-21T18:05:12.345Z
  const stamp = `${iso.slice(0, 10).replace(/-/g, '')}-${iso.slice(11, 19).replace(/:/g, '')}`;
  return `${stamp}-${randomBytes(2).toString('hex')}`;
}

export function shortRef(id) {
  return id.slice(-4);
}

// Letters of any script are kept, so titles that are not in English stay apart.
// Accents are dropped from Latin letters only: elsewhere a mark can make another letter.
export function slugify(text) {
  const words = String(text)
    .normalize('NFKD')
    .replace(/(\p{Script=Latin})[\u0300-\u036f]+/gu, '$1')
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '');
  // Cut by characters, not code units, so none is split in half.
  const slug = [...words].slice(0, 48).join('').replace(/-+$/g, '');
  return slug || 'untitled';
}

export function readDoc(path) {
  return { path, ...parseDoc(readFileSync(path, 'utf8')) };
}

export function writeDoc(path, meta, body = '', { exclusive = false } = {}) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, formatDoc(meta, body), { encoding: 'utf8', flag: exclusive ? 'wx' : 'w' });
  return path;
}

// Every .md file directly inside dir, sorted by file name (ids sort by time).
export function listDocs(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((name) => name.endsWith('.md'))
    .sort()
    .map((name) => ({ name, ...readDoc(join(dir, name)) }));
}

export function listDirs(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((name) => !name.startsWith('.') && statSync(join(dir, name)).isDirectory())
    .sort();
}
