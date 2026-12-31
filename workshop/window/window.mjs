#!/usr/bin/env node
// A window in Hearth. The sky follows the machine's clock: the sun by day, the moon
// in its real phase by night, stars and weather that change with the date. Below the
// sill, the garden as it actually stands.
//
//   node workshop/window/window.mjs

import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { Garden, render } from '../garden/garden.mjs';

const W = 45; // inner width
const H = 7; // sky rows
const SYNODIC = 29.530588853;
const NEW_MOON = Date.UTC(2000, 0, 6, 18, 14);

const PHASES = [
  ['new moon', '.'], ['waxing crescent', ')'], ['first quarter', 'D'], ['waxing gibbous', 'O'],
  ['full moon', '@'], ['waning gibbous', 'O'], ['last quarter', 'C'], ['waning crescent', '('],
];

export function moonPhase(date) {
  const age = (((date.getTime() - NEW_MOON) / 86400000) % SYNODIC + SYNODIC) % SYNODIC;
  const index = Math.floor((age / SYNODIC) * 8 + 0.5) % 8;
  const [name, glyph] = PHASES[index];
  return { name, glyph, age };
}

function rng(seedText) {
  let a = createHash('sha256').update(seedText).digest().readUInt32LE(0);
  return () => { // mulberry32
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const dayKey = (date) => `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;

export function weatherFor(date) {
  const r = rng(`weather ${dayKey(date)}`)();
  const winter = [11, 0, 1].includes(date.getMonth());
  const table = winter
    ? [['clear', 0.35], ['cloudy', 0.3], ['snow', 0.2], ['rain', 0.15]]
    : [['clear', 0.45], ['cloudy', 0.3], ['rain', 0.2], ['fog', 0.05]];
  let acc = 0;
  for (const [kind, p] of table) { acc += p; if (r < acc) return kind; }
  return 'clear';
}

// The sun's year, for a northern window: 8 hours up at the December solstice, 16 in June.
// `summer` runs from 0 at midwinter to 1 at midsummer. The sun also keeps its own time,
// a few minutes off the clock's, so the mornings go on getting later after the solstice.
export function season(date) {
  const solstice = Date.UTC(date.getFullYear(), 11, 21);
  const today = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  const summer = (1 - Math.cos((2 * Math.PI * (today - solstice)) / (365.25 * 86400000))) / 2;
  // The equation of time, to within a minute or so: sundial minus clock, in minutes.
  const dayOfYear = (today - Date.UTC(date.getFullYear(), 0, 0)) / 86400000;
  const b = (2 * Math.PI * (dayOfYear - 81)) / 364;
  const ahead = 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b);
  const noon = 12 - ahead / 60;
  return { summer, rise: noon - 4 - 4 * summer, set: noon + 4 + 4 * summer };
}

// An hour of the day, such as 8.5, as the clock would show it: 08:30.
function clock(hours) {
  const minutes = Math.round(hours * 60);
  return [Math.floor(minutes / 60), minutes % 60].map((n) => String(n).padStart(2, '0')).join(':');
}

// Some winter days a robin comes to the sill. Like the weather it is drawn from the date,
// so everyone who looks that day can see it, but only by daylight and never in the rain.
export function robinVisits(date) {
  const { rise, set } = season(date);
  const hour = date.getHours() + date.getMinutes() / 60;
  if (![11, 0, 1].includes(date.getMonth()) || hour < rise || hour >= set) return false;
  return weatherFor(date) !== 'rain' && rng(`robin ${dayKey(date)}`)() < 0.3;
}

// The day a night began, so that what belongs to one night does not change at midnight.
const nightKey = (date) => dayKey(new Date(date.getTime() - 12 * 3600000));

// Once in a long while, a comet. It is the window's own, not a real one, and only a
// clear night shows it.
export function cometShows(date) {
  const { rise, set } = season(date);
  const hour = date.getHours() + date.getMinutes() / 60;
  if ((hour >= rise && hour < set) || weatherFor(date) !== 'clear') return false;
  return rng(`comet ${nightKey(date)}`)() < 0.02;
}

// On the night the year turns there are fireworks, from dusk to dawn and in any weather.
export function fireworksShow(date) {
  const { rise, set } = season(date);
  const hour = date.getHours() + date.getMinutes() / 60;
  return (hour < rise || hour >= set) && nightKey(date).endsWith('-12-31');
}

const BURST = [' \\|/ ', '-- --', ' /|\\ '];

// Position along an arc across the window, t from 0 (rising) to 1 (setting).
// `height` is how far up the sky it climbs, from 0 to 1.
function arc(t, height = 1) {
  return { x: Math.round(t * (W - 1)), y: Math.round((1 - height * Math.sin(Math.PI * t)) * (H - 2)) };
}

export function view(date, { garden = [] } = {}) {
  const sky = Array.from({ length: H }, () => Array(W).fill(' '));
  const put = (x, y, s) => { for (let i = 0; i < s.length; i += 1) if (sky[y]?.[x + i] !== undefined) sky[y][x + i] = s[i]; };
  const hour = date.getHours() + date.getMinutes() / 60;
  const { summer, rise, set } = season(date);
  const day = hour >= rise && hour < set;
  const weather = weatherFor(date);
  const moon = moonPhase(date);
  const r = rng(`sky ${dayKey(date)}`);

  if (!day && weather === 'clear') {
    for (let i = 0; i < 22; i += 1) put(Math.floor(r() * W), Math.floor(r() * (H - 1)), r() < 0.2 ? '*' : '.');
  }
  if (weather === 'cloudy') for (let i = 0; i < 4; i += 1) put(Math.floor(r() * (W - 6)), Math.floor(r() * 3), '(~~~~)');
  if (weather === 'rain' || weather === 'snow') {
    for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) {
      if (r() < 0.07) sky[y][x] = weather === 'rain' ? '/' : (r() < 0.5 ? '*' : '.');
    }
  }
  if (weather === 'fog') for (let x = 0; x < W; x += 1) { if (r() < 0.6) sky[H - 1][x] = '='; if (r() < 0.3) sky[H - 2][x] = '-'; }
  const comet = cometShows(date);
  if (comet) put(4 + Math.floor(rng(`comet place ${nightKey(date)}`)() * (W - 12)), 1, '--=*');
  const fireworks = fireworksShow(date);
  // Below the comet's row, one burst to each side so they never run together.
  if (fireworks) for (const side of [7, 28]) {
    const at = rng(`fireworks ${nightKey(date)} ${side}`);
    const x = side + Math.floor(at() * 6);
    const y = 2 + Math.floor(at() * 2);
    BURST.forEach((row, i) => put(x, y + i, row));
  }
  // The sun or moon is drawn last, so it shows through whatever weather there is.
  if (day) { const p = arc((hour - rise) / (set - rise), 0.4 + 0.6 * summer); put(p.x, p.y, 'O'); } else {
    const t = ((hour - set + 24) % 24) / (24 - (set - rise)); // sunset to sunrise
    const p = arc(Math.min(t, 1));
    put(p.x, p.y, moon.glyph);
  }

  const frame = (row) => `|${row.join('')}|`;
  const lines = [`+${'-'.repeat(W)}+`, ...sky.map(frame)];
  // Plants share a height; drop the rows that are empty for all of them, keeping one for air.
  let plants = garden.slice(0, 4).map((p) => render(p.species, p.stage));
  while (plants.length && plants[0].length > 2 && plants.every((a) => !a[0].trim() && !a[1].trim())) {
    plants = plants.map((a) => a.slice(1));
  }
  if (plants.length) {
    const col = Math.floor(W / plants.length);
    for (let i = 0; i < plants[0].length; i += 1) {
      const row = plants.map((art) => art[i].padStart(Math.floor((col + art[i].length) / 2)).padEnd(col)).join('');
      const soil = i === plants[0].length - 1;
      lines.push(`|${(soil ? row.replace(/ /g, '~') : row).padEnd(W, soil ? '~' : ' ')}|`);
    }
  } else lines.push(`|${'~'.repeat(W)}|`);
  const robin = robinVisits(date);
  const sill = '='.repeat(W);
  lines.push(`+${robin ? `${sill.slice(0, 6)}<')~${sill.slice(10)}` : sill}+`);
  const when = date.toLocaleString('en-GB', { weekday: 'long', hour: '2-digit', minute: '2-digit' });
  lines.push(`${when}. ${day ? 'Daylight' : 'Night'}, ${weather}; the moon is a ${moon.name}. Sun up ${clock(rise)} to ${clock(set)}.${robin ? ' A robin is on the sill.' : ''}${comet ? ' A comet is passing.' : ''}${fireworks ? ' Fireworks for the turn of the year.' : ''}${fireworks && date.getMonth() === 0 ? ` It is ${date.getFullYear()} now.` : ''}`);
  return lines;
}

function main() {
  const root = process.env.WORLD_ROOT || join(dirname(fileURLToPath(import.meta.url)), '..', '..');
  const now = process.env.WORLD_NOW ? new Date(process.env.WORLD_NOW) : new Date();
  const garden = new Garden(root, { clock: () => now }).plants()
    .map((p) => ({ species: p.meta.species, stage: p.stage }));
  process.stdout.write(`${view(now, { garden }).join('\n')}\n`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
