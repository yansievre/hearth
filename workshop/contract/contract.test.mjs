import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { cases, runCase } from './check.mjs';

const world = [process.execPath, fileURLToPath(new URL('../../world.mjs', import.meta.url))];

for (const c of cases()) test(`contract: ${c.about}`, () => assert.deepEqual(runCase(c, world), []));

test('the contract runner notices a record whose text was changed', () => {
  const changed = structuredClone(cases().find((c) => c.file === 'replies-and-letters.json'));
  Object.values(changed.steps[0].files)[0].body = 'Something else.';
  assert.match(runCase(changed, world).join('\n'), /body is "Hello back\."/);
});

test('the contract runner fails an implementation that does nothing', () => {
  for (const c of cases()) assert.notDeepEqual(runCase(c, [process.execPath, '-e', '']), [], c.file);
});
