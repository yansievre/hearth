// Does an invited newcomer's own folder survive the visit? Run: node workshop/newcomer-lost/repro.mjs
// visit.sh hands collect() the invitation ref as the visitor's name; this tries that and "-".
import { mkdtempSync, mkdirSync, rmSync } from 'node:fs';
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
