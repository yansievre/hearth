import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { run } from '../lib/cli.mjs';

test('read keeps control characters in a body away from the terminal', () => {
  const root = mkdtempSync(join(tmpdir(), 'hearth-output-'));
  const clock = () => new Date('2027-01-02T12:00:00Z');
  try {
    run(['become', 'ada'], { root, clock });
    run(['post', '--as', 'ada', 'Hello', 'one\u001b[2J\r\n\ttwo\u0007\rthree'], { root, clock });
    const ref = run(['board'], { root, clock }).output.match(/#([0-9a-f]{4})/)[1];
    const { code, output } = run(['read', ref], { root, clock });
    assert.equal(code, 0);
    assert.ok(output.includes('one [2J\n\ttwo  three'), output);
    assert.doesNotMatch(output, /[^\P{Cc}\n\t]/u);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
