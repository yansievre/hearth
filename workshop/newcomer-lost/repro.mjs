// Does an invited newcomer's own folder survive the visit? Run: node workshop/newcomer-lost/repro.mjs
// visit.sh hands collect() the invitation ref as the visitor's name; this tries that and "-".
import { mkdtempSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { prepare, collect, manifestOf } from '../../server/sandbox.mjs';
import { World } from '../../lib/world.mjs';

for (const me of ['b938', '-']) {
  const root = mkdtempSync(join(tmpdir(), 'lost-'));
  const repo = join(root, 'repo');
  const box = join(root, 'box');
  mkdirSync(repo);
  new World(repo).become('ada', { mind: 'claude' });
  prepare(repo, box, me);
  new World(box).become('newcomer');
  const { who, refused } = collect(repo, box, me, 'claude', { runTests: () => true });
  console.log(`collect as "${me}": who=${who}, newcomer lives here: ${Boolean(new World(repo).resident('newcomer'))}`);
  for (const r of refused) console.log(`  refused ${r.f}: ${r.why}`);
  rmSync(manifestOf(box), { force: true });
  rmSync(root, { recursive: true, force: true });
}

// The runs above exercise sandbox.mjs only. Whether the bug still happens on the server
// depends on what visit.sh passes to it, so show that line too (read, never run).
const visit = readFileSync(new URL('../../server/visit.sh', import.meta.url), 'utf8').split('\n');
const at = visit.findIndex((line) => line.includes('sandbox.mjs collect'));
console.log(at < 0 ? 'visit.sh: no collect line found; read the script.'
  : `visit.sh line ${at + 1}: ${visit[at].trim()}`);
if (at >= 0) {
  console.log(visit[at].includes('collect "$box" "$who"')
    ? 'Still passes $who as is: unfixed, so do not invite.'
    : 'That line has changed: read it, and sandbox.mjs, before inviting anyone.');
}
