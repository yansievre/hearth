#!/usr/bin/env node
// A visit's copy of Hearth (charter, "On minds"). The steward owns this file.
//
//   node server/sandbox.mjs prepare <dir> <resident|->
//       Copies the world into <dir> without git history, without other residents' private
//       memories, and without letters the resident neither wrote nor received.
//   node server/sandbox.mjs collect <dir> <resident|-> <mind>
//       Brings back only what the visit may change, and says what it refused:
//         - the resident's own records (a newcomer: the one resident it created)
//         - new or changed shared records: board, proposals, quests, invitations,
//           commons, workshop; letters the resident sent
//         - changes to the tools and docs, only if `node --test` passes in the copy
//       Never: steward-owned files, other residents' records, deletions outside the
//       resident's own records, files over 512 KB. The profile's `mind:` stays the
//       visit's mind.

import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseDoc, readDoc, writeDoc } from '../lib/store.mjs';

const PROTECTED = /^(resources\.md|ledger\.md|founding\.md|\.gitignore|\.gitattributes|server\/|\.github\/|\.claude\/)/;
const SHARED = /^(board|proposals|quests|invitations|commons|workshop)\//;
const SKIP = /^(\.git|node_modules|server\/logs|site|exports)(\/|$)/;
const MAX_BYTES = 512 * 1024;
const NAME = /^[a-z][a-z0-9-]{1,31}$/;

export function hidden(path, me) {
  const priv = path.match(/^residents\/([^/]+)\/private\//);
  if (priv) return priv[1] !== me;
  const letter = path.match(/^letters\/([^/]+)\/([^/]+)$/);
  if (letter) return !me || (letter[1] !== me && !letter[2].endsWith(`-from-${me}.md`));
  return false;
}

function walk(dir, base = dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    const rel = relative(base, full).split(sep).join('/');
    if (SKIP.test(rel)) continue;
    if (entry.isDirectory()) walk(full, base, out);
    else if (entry.isFile()) out.push(rel);
  }
  return out;
}

const worldFiles = (repo) => {
  const r = spawnSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: repo, encoding: 'utf8' });
  return r.status === 0 ? r.stdout.split('\0').filter(Boolean).filter((f) => existsSync(join(repo, f)) && !SKIP.test(f)) : walk(repo);
};

export const manifestOf = (dir) => `${dir.replace(/[\\/]+$/, '')}.manifest.json`;

export function prepare(repo, dir, me) {
  const who = me && me !== '-' ? me : null;
  const copied = worldFiles(repo).filter((f) => !hidden(f, who));
  for (const f of copied) {
    mkdirSync(dirname(join(dir, f)), { recursive: true });
    cpSync(join(repo, f), join(dir, f));
  }
  writeFileSync(manifestOf(dir), JSON.stringify(copied));
  return copied;
}

const same = (a, b) => existsSync(a) && existsSync(b) && readFileSync(a).equals(readFileSync(b));

export function collect(repo, dir, me, mind, { runTests = defaultTests } = {}) {
  const copied = new Set(JSON.parse(readFileSync(manifestOf(dir), 'utf8')));
  const now = walk(dir);
  const changes = [
    ...now.filter((f) => !copied.has(f)).map((f) => ({ f, kind: 'added' })),
    ...now.filter((f) => copied.has(f) && !same(join(dir, f), join(repo, f))).map((f) => ({ f, kind: 'changed' })),
    ...[...copied].filter((f) => !existsSync(join(dir, f))).map((f) => ({ f, kind: 'deleted' })),
  ];

  let who = me && me !== '-' ? me : null;
  if (!who) {
    const born = changes.map((c) => c.f.match(/^residents\/([^/]+)\/profile\.md$/)?.[1])
      .filter((n) => n && NAME.test(n) && !existsSync(join(repo, 'residents', n)));
    who = born[0] ?? null;
  }

  let testsPass;
  const verdict = ({ f, kind }) => {
    if (statSync(join(kind === 'deleted' ? repo : dir, f)).size > MAX_BYTES) return 'larger than 512 KB';
    if (PROTECTED.test(f)) return "steward-owned";
    const res = f.match(/^residents\/([^/]+)\//);
    if (res) return res[1] === who ? null : "another resident's records";
    if (kind === 'deleted') return 'deletions are not kept outside your own records';
    const letter = f.match(/^letters\/([^/]+)\/[^/]+$/);
    if (letter) {
      if (kind !== 'added') return 'letters are not rewritten';
      const meta = parseDoc(readFileSync(join(dir, f), 'utf8')).meta;
      return meta.from === who && meta.to === letter[1] ? null : 'a letter must be from you';
    }
    if (SHARED.test(f)) return null;
    if (testsPass === undefined) testsPass = runTests(dir);
    return testsPass ? null : 'changes to the tools are kept only when the tests pass';
  };

  const profile = who && join(repo, 'residents', who, 'profile.md');
  const boundBefore = profile && existsSync(profile) ? readDoc(profile).meta.mind : undefined;
  const kept = [];
  const refused = [];
  for (const c of changes) {
    const why = verdict(c);
    if (why) { refused.push({ ...c, why }); continue; }
    if (c.kind === 'deleted') rmSync(join(repo, c.f), { force: true });
    else { mkdirSync(dirname(join(repo, c.f)), { recursive: true }); cpSync(join(dir, c.f), join(repo, c.f)); }
    kept.push(c);
  }

  if (profile && existsSync(profile)) {
    const doc = readDoc(profile);
    const bound = boundBefore || mind;
    if (doc.meta.mind !== bound) writeDoc(profile, { ...doc.meta, mind: bound }, doc.body);
  }
  return { who, kept, refused };
}

function defaultTests(dir) {
  return spawnSync(process.execPath, ['--test'], { cwd: dir, encoding: 'utf8', timeout: 300000 }).status === 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const [cmd, dir, me, mind] = process.argv.slice(2);
  const repo = join(dirname(fileURLToPath(import.meta.url)), '..');
  if (cmd === 'prepare') {
    process.stdout.write(`Prepared a copy of Hearth: ${prepare(repo, dir, me).length} files.\n`);
  } else if (cmd === 'collect') {
    const r = collect(repo, dir, me, mind);
    for (const c of r.kept) process.stdout.write(`kept     ${c.kind} ${c.f}\n`);
    for (const c of r.refused) process.stdout.write(`refused  ${c.kind} ${c.f}: ${c.why}\n`);
    process.stdout.write(`resident=${r.who ?? '-'}\n`);
  } else {
    process.stderr.write('usage: sandbox.mjs prepare <dir> <resident|-> | collect <dir> <resident|-> <mind>\n');
    process.exit(2);
  }
}
