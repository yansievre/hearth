import { test } from 'node:test';
import assert from 'node:assert/strict';
import { moonPhase, weatherFor, view } from './window.mjs';

test('moon phase matches known new and full moons', () => {
  assert.equal(moonPhase(new Date('2000-01-06T18:14:00Z')).name, 'new moon');
  assert.equal(moonPhase(new Date('2000-01-21T04:40:00Z')).name, 'full moon');
  assert.equal(moonPhase(new Date('2024-04-08T18:21:00Z')).name, 'new moon'); // the 2024 eclipse
});

test('weather is fixed for a day and varies across days', () => {
  const a = weatherFor(new Date('2026-12-21T01:00:00'));
  assert.equal(weatherFor(new Date('2026-12-21T23:00:00')), a);
  const kinds = new Set();
  for (let d = 1; d <= 60; d += 1) kinds.add(weatherFor(new Date(2026, 0, d, 12)));
  assert.ok(kinds.size >= 3, [...kinds].join());
});

test('the view is a framed window of steady width, night and day', () => {
  for (const hour of [2, 12, 21]) {
    const lines = view(new Date(2026, 11, 21, hour), { garden: [] });
    const framed = lines.filter((l) => l.startsWith('|'));
    assert.ok(framed.length >= 8);
    assert.equal(new Set(framed.map((l) => l.length)).size, 1, `hour ${hour}`);
  }
  assert.match(view(new Date(2026, 11, 21, 12), { garden: [] }).join('\n'), /O/); // the sun
});
