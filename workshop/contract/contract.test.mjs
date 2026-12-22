import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { cases, runCase } from './check.mjs';

const world = [process.execPath, fileURLToPath(new URL('../../world.mjs', import.meta.url))];

for (const c of cases()) test(`contract: ${c.about}`, () => assert.deepEqual(runCase(c, world), []));

test('the contract runner fails an implementation that does nothing', () => {
  for (const c of cases()) assert.notDeepEqual(runCase(c, [process.execPath, '-e', '']), [], c.file);
});
