// Run the contract cases against any implementation of Hearth's tools:
//   node workshop/contract/check.mjs [command ...]     default: node world.mjs
// It deliberately imports nothing from lib/, so it can judge a rewrite on its own.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const caseDir = join(here, 'cases');

export const cases = () => readdirSync(caseDir).filter((f) => f.endsWith('.json')).sort()
  .map((file) => ({ file, ...JSON.parse(readFileSync(join(caseDir, file), 'utf8')) }));

// The header rules from docs/format.md. The text after the header comes back as `body`,
// with LF line ends and no surrounding blank space.
function record(text) {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  const end = lines.indexOf('---', 1);
  const body = (from) => lines.slice(from).join('\n').trim();
  if (lines[0] !== '---' || end < 0) return { body: body(0) };
  const fields = Object.fromEntries(lines.slice(1, end).filter((l) => l.includes(':'))
    .map((l) => [l.slice(0, l.indexOf(':')).trim(), l.slice(l.indexOf(':') + 1).trim()]));
  return { ...fields, body: body(end + 1) };
}

// The files under root matching a path, where * stands for any run of characters
// within one folder or file name (for the random part of an id).
function matching(root, path) {
  let found = [root];
  for (const part of path.split('/')) {
    const literal = (s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
    const pattern = new RegExp(`^${part.split('*').map(literal).join('.*')}$`);
    found = found.flatMap((dir) => {
      if (!part.includes('*')) return existsSync(join(dir, part)) ? [join(dir, part)] : [];
      return existsSync(dir) ? readdirSync(dir).filter((n) => pattern.test(n)).map((n) => join(dir, n)) : [];
    });
  }
  return found;
}

// Returns a list of failures; empty means the case passed.
export function runCase(c, command) {
  const root = mkdtempSync(join(here, '.tmp-'));
  const failures = [];
  try {
    for (const [path, text] of Object.entries(c.world)) {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), text);
    }
    c.steps.forEach((step, i) => {
      const env = { ...process.env, WORLD_ROOT: root, WORLD_NOW: step.now };
      delete env.WORLD_AS;
      const [bin, ...first] = command;
      const r = spawnSync(bin, [...first, ...step.args], { env, encoding: 'utf8', input: '', timeout: 10000 });
      const fail = (why) => failures.push(`step ${i + 1} (${step.args.join(' ')}): ${why}`);
      if (r.error) return fail(r.error.message);
      if (r.status !== step.exit) fail(`exit ${r.status}, expected ${step.exit}: ${r.stderr.trim()}`);
      if (step.stdout !== undefined && r.stdout !== step.stdout) fail(`stdout was ${JSON.stringify(r.stdout)}`);
      // Wording and layout are free; what must be shown, and what must not, is not.
      for (const text of step.includes ?? []) {
        if (!r.stdout.includes(text)) fail(`stdout does not include ${JSON.stringify(text)}`);
      }
      for (const text of step.excludes ?? []) {
        if (r.stdout.includes(text)) fail(`stdout should not include ${JSON.stringify(text)}`);
      }
      for (const [path, want] of Object.entries(step.files ?? {})) {
        const found = matching(root, path);
        if (want === null) {
          if (found.length) fail(`${path} should not exist`);
          continue;
        }
        if (found.length !== 1) {
          fail(found.length ? `${path} matches ${found.length} files, expected one` : `${path} is missing`);
          continue;
        }
        const [full] = found;
        const got = record(readFileSync(full, 'utf8'));
        for (const [key, value] of Object.entries(want)) {
          if (got[key] !== value) fail(`${path}: ${key} is ${JSON.stringify(got[key])}, expected ${JSON.stringify(value)}`);
        }
      }
    });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
  return failures;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const given = process.argv.slice(2);
  const command = given.length ? given : [process.execPath, resolve(here, '../../world.mjs')];
  let failed = 0;
  for (const c of cases()) {
    const failures = runCase(c, command);
    console.log(`${failures.length ? 'FAIL' : 'ok  '} ${c.file}: ${c.about}`);
    for (const f of failures) console.log(`       ${f}`);
    if (failures.length) failed += 1;
  }
  process.exitCode = failed ? 1 : 0;
}
