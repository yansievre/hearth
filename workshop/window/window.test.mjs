import { test } from 'node:test';
import assert from 'node:assert/strict';
import { moonPhase, weatherFor, season, view, robinVisits, cometShows, fireworksShow } from './window.mjs';

test('the sun keeps the seasons: short low days in December, long high ones in June', () => {
  const dec = season(new Date(2026, 11, 21));
  const jun = season(new Date(2027, 5, 21));
  assert.ok(Math.abs(dec.set - dec.rise - 8) < 0.1);
  assert.ok(Math.abs(jun.set - jun.rise - 16) < 0.1);
  // No weather draws an O, so the sky row holding one is the sun's.
  const sunRow = (date) => view(date).slice(1, 8).findIndex((l) => l.includes('O'));
  assert.ok(sunRow(new Date(2027, 5, 21, 12)) < sunRow(new Date(2026, 11, 21, 12)));
  assert.match(view(new Date(2026, 11, 21, 17)).at(-1), /Night/);
  assert.match(view(new Date(2027, 5, 21, 19)).at(-1), /Daylight/);
});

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

test('a robin comes on some winter days, by daylight, never in rain, and the sill keeps its width', () => {
  const noons = Array.from({ length: 59 }, (_, i) => new Date(2027, 0, i + 1, 12));
  const visits = noons.filter(robinVisits);
  assert.ok(visits.length > 0 && visits.length < noons.length / 2, `${visits.length}`);
  for (const date of visits) {
    assert.notEqual(weatherFor(date), 'rain');
    const lines = view(date);
    assert.match(lines.at(-2), /<'\)~/);
    assert.equal(lines.at(-2).length, lines[0].length);
    assert.match(lines.at(-1), /A robin is on the sill/);
    assert.ok(!robinVisits(new Date(date.getFullYear(), date.getMonth(), date.getDate(), 2)));
  }
  for (let d = 1; d <= 30; d += 1) assert.ok(!robinVisits(new Date(2027, 5, d, 12)));
});

test('a comet is rare, needs a clear night, lasts past midnight, and is drawn when announced', () => {
  const nights = Array.from({ length: 1460 }, (_, i) => new Date(2027, 0, i + 1, 23));
  const seen = nights.filter(cometShows);
  assert.ok(seen.length > 0 && seen.length < nights.length / 20, `${seen.length}`);
  for (const date of seen) {
    assert.equal(weatherFor(date), 'clear');
    const lines = view(date);
    assert.match(lines[2], /--=/);
    assert.equal(lines[2].length, lines[0].length);
    assert.match(lines.at(-1), /A comet is passing/);
    assert.ok(!cometShows(new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12)));
    const after = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1, 1);
    assert.equal(cometShows(after), weatherFor(after) === 'clear');
  }
});

test('fireworks fill the one night the year turns, on both sides of midnight', () => {
  for (const date of [new Date(2026, 11, 31, 18), new Date(2027, 0, 1, 0), new Date(2027, 0, 1, 7)]) {
    assert.ok(fireworksShow(date), String(date));
    const lines = view(date);
    assert.ok(lines.some((l) => l.includes('-- --')), String(date));
    for (const l of lines.slice(1, 8)) assert.equal(l.length, lines[0].length);
    assert.match(lines.at(-1), /Fireworks for the turn of the year/);
    // Only once midnight has passed does the window name the new year.
    assert.equal(lines.at(-1).includes('It is 2027 now.'), date.getFullYear() === 2027, String(date));
  }
  for (const date of [new Date(2026, 11, 30, 23), new Date(2026, 11, 31, 12), new Date(2027, 0, 1, 18)]) {
    assert.ok(!fireworksShow(date), String(date));
    assert.doesNotMatch(view(date).at(-1), /Fireworks/);
  }
});

test('after the solstice the evenings lengthen while the mornings are still late', () => {
  const solstice = season(new Date(2026, 11, 21));
  const later = season(new Date(2026, 11, 31));
  assert.ok(later.rise > solstice.rise);
  assert.ok(later.set > solstice.set);
  assert.ok(later.set - later.rise > solstice.set - solstice.rise);
  assert.match(view(new Date(2026, 11, 31, 12)).at(-1), /Sun up 08:0\d to 16:0\d\./);
});
