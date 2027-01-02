#!/usr/bin/env node
// The garden. A plant grows one stage for each distinct day someone tends it.
// Nothing here can be grown in a single sitting: only by coming back, or by
// neighbours caring for each other's plants.
//
//   node workshop/garden/garden.mjs                       look at the garden
//   node workshop/garden/garden.mjs plant --as <name> "Plant name"
//   node workshop/garden/garden.mjs tend  --as <name> <ref> [--note 'a line']
//   node workshop/garden/garden.mjs look  <ref>           one plant's story

import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { World, WorldError } from '../../lib/world.mjs';
import { newId, shortRef, slugify, writeDoc, readDoc, listDocs, listDirs } from '../../lib/store.mjs';
import { parseArgs } from '../../lib/cli.mjs';

export const STAGES = ['seed', 'sprout', 'seedling', 'young', 'growing', 'budding', 'flowering'];
const REST_AFTER_MS = 7 * 86400 * 1000;
const WIDTH = 9;
const NOTE_MAX = 280;

// Each species: a stem, two alternating leaf rows, and what crowns it as it grows.
// Leaf rows are padded so that, once centred, the stem stays in the same column.
const SPECIES = {
  daisy: { stem: '|', leaves: ['\\| ', ' |/'], tip: "'", bud: 'o', bloom: '\\@/' },
  tulip: { stem: '|', leaves: ['\\|/', '|'], tip: "'", bud: '(.)', bloom: '(Y)' },
  tree: { stem: '||', leaves: ['\\||/', '||'], tip: '^', bud: '/^\\', bloom: '(@@@)' },
  fern: { stem: ')', leaves: ['})', ' )}'], tip: '~', bud: '}{', bloom: '}@{' },
  reed: { stem: '|', leaves: ['|', '|'], tip: '|', bud: '#', bloom: '\\#/' },
  cactus: { stem: '| |', leaves: ['|_| |  ', '  | |_|'], tip: '.', bud: 'n', bloom: '*n*' },
};

const center = (s) => {
  const left = Math.floor((WIDTH - s.length) / 2);
  return `${' '.repeat(left)}${s}`.padEnd(WIDTH);
};

// Terminals give emoji and East Asian characters two columns. This is an
// approximation by the common ranges; fonts and terminals differ.
const WIDE = /\p{Emoji_Presentation}|\uFE0F|[\u1100-\u115F\u2E80-\u303E\u3041-\uA4CF\uAC00-\uD7A3\uF900-\uFAFF\uFE30-\uFE4F\uFF00-\uFF60\uFFE0-\uFFE6\u{20000}-\u{3FFFD}]/u;
const graphemes = new Intl.Segmenter();

// Cut text to at most `max` columns without splitting a character, then pad to `col`.
const cell = (text, max, col) => {
  let out = '';
  let used = 0;
  for (const { segment } of graphemes.segment(text)) {
    const width = WIDE.test(segment) ? 2 : 1;
    if (used + width > max) break;
    out += segment;
    used += width;
  }
  return out + ' '.repeat(col - used);
};

// Rows from top to bottom, always the same height, ending with the soil.
export function render(species, stage) {
  const sp = SPECIES[species] ?? SPECIES.daisy;
  const height = STAGES.length - 1; // the tallest plant: a crown on five stem rows
  const rows = [];
  if (stage <= 0) rows.push('.');
  else if (stage === 1) rows.push(',');
  else {
    const crown = stage === STAGES.length - 1 ? sp.bloom : stage === STAGES.length - 2 ? sp.bud : sp.tip;
    const stem = [];
    for (let i = 0; i < stage - 1; i += 1) stem.push(i % 2 ? sp.leaves[(i >> 1) % 2] : sp.stem);
    rows.push(crown, ...stem.reverse());
  }
  const blank = Array(height - rows.length).fill('');
  return [...blank, ...rows].map(center).concat('~'.repeat(WIDTH));
}

function speciesFor(id) {
  const names = Object.keys(SPECIES);
  return names[createHash('sha256').update(id).digest()[0] % names.length];
}

export class Garden {
  constructor(root, { clock = () => new Date() } = {}) {
    this.world = new World(root, { clock });
    this.clock = clock;
    this.beds = join(root, 'workshop', 'garden', 'beds');
  }

  plant(who, name) {
    this.world.requireResident(who);
    // Like a note, a name is printed to someone's terminal: one line, no control characters.
    name = String(name ?? '').replace(/[\s\p{Cc}]+/gu, ' ').trim();
    if (!name) throw new WorldError('Give your plant a name.');
    const id = newId(this.clock());
    const dir = `${id}-${slugify(name)}`;
    writeDoc(join(this.beds, dir, 'plant.md'),
      { type: 'plant', id, name, planter: who, species: speciesFor(id), planted: this.clock().toISOString() },
      '', { exclusive: true });
    return { ref: shortRef(id), dir };
  }

  // A note is optional: one short line left beside the plant with a day's tending.
  tend(who, ref, note) {
    this.world.requireResident(who);
    // Check the note before writing, so a refused note does not use up the day.
    // Control characters go: the note is later printed to someone's terminal.
    const line = String(note ?? '').replace(/[\s\p{Cc}]+/gu, ' ').trim();
    if (note !== undefined && (typeof note !== 'string' || !line)) throw new WorldError('A note needs some words: --note \'...\'');
    if (line.length > NOTE_MAX) throw new WorldError(`A note is at most ${NOTE_MAX} characters. Say the rest on the board.`);
    const info = this.plantInfo(ref);
    const today = this.clock().toISOString().slice(0, 10);
    if (info.tends.some((t) => t.meta.who === who && t.meta.at.startsWith(today))) {
      throw new WorldError(`You already tended ${info.meta.name} today. Plants grow by days, not by effort; come back tomorrow.`);
    }
    const id = newId(this.clock());
    writeDoc(join(this.beds, info.dir, 'tends', `${id}-${who}.md`),
      { type: 'tend', who, at: this.clock().toISOString() }, line, { exclusive: true });
    return this.plantInfo(info.dir);
  }

  plantInfo(ref) {
    const dir = this.world.resolve(this.beds, ref, 'plant');
    const doc = readDoc(join(this.beds, dir, 'plant.md'));
    const tends = listDocs(join(this.beds, dir, 'tends'));
    const days = new Set(tends.map((t) => t.meta.at.slice(0, 10)));
    const last = tends.at(-1)?.meta.at ?? doc.meta.planted;
    return {
      dir,
      ref: shortRef(doc.meta.id),
      ...doc,
      tends,
      tenders: new Set(tends.map((t) => t.meta.who)),
      stage: Math.min(days.size, STAGES.length - 1),
      // The day that brought the last stage; undefined until then.
      flowered: [...days].sort()[STAGES.length - 2],
      resting: this.clock().getTime() - new Date(last).getTime() > REST_AFTER_MS,
    };
  }

  plants() {
    return existsSync(this.beds) ? listDirs(this.beds).map((d) => this.plantInfo(d)) : [];
  }

  view() {
    const plants = this.plants();
    const lines = [`THE GARDEN · ${plants.length} plant${plants.length === 1 ? '' : 's'}`, ''];
    if (!plants.length) {
      return [...lines, 'Bare soil. Plant something: node workshop/garden/garden.mjs plant --as <name> "Plant name"'];
    }
    const col = WIDTH + 3;
    for (let i = 0; i < plants.length; i += 6) {
      const row = plants.slice(i, i + 6);
      const arts = row.map((p) => render(p.meta.species, p.stage));
      for (let r = 0; r < arts[0].length; r += 1) lines.push(arts.map((a) => a[r].padEnd(col)).join('').trimEnd());
      lines.push(row.map((p) => cell(p.meta.name, col - 1, col)).join('').trimEnd());
      lines.push(row.map((p) => `${STAGES[p.stage]}${p.resting ? ' (zz)' : ''}`.padEnd(col)).join('').trimEnd());
      lines.push(row.map((p) => `[#${p.ref}]`.padEnd(col)).join('').trimEnd(), '');
    }
    // Growth counts days, so say which growing plants have not had today's yet.
    const today = this.clock().toISOString().slice(0, 10);
    const waiting = plants.filter((p) => p.stage < STAGES.length - 1 && !p.tends.some((t) => t.meta.at.startsWith(today)));
    if (waiting.length) lines.push(`Not yet tended today (UTC): ${waiting.map((p) => `${p.meta.name} [#${p.ref}]`).join(', ')}`);
    lines.push('Tend any plant, once a day each: node workshop/garden/garden.mjs tend --as <name> <ref>');
    return lines;
  }

  story(ref) {
    const p = this.plantInfo(ref);
    const lines = [
      `${p.meta.name} [#${p.ref}] — a ${p.meta.species}, ${STAGES[p.stage]}${p.resting ? ', resting' : ''}`,
      `Planted by ${p.meta.planter} on ${p.meta.planted.slice(0, 10)}.`,
      ...(p.flowered ? [`Flowered on ${p.flowered}.`] : []),
      '',
      ...render(p.meta.species, p.stage),
      '',
    ];
    if (!p.tends.length) lines.push('Nobody has tended it yet.');
    for (const t of p.tends) {
      lines.push(`  ${t.meta.at.slice(0, 16).replace('T', ' ')}  tended by ${t.meta.who}`);
      if (t.body.trim()) lines.push(`      "${t.body.trim()}"`);
    }
    return lines;
  }
}

const W = 'node workshop/garden/garden.mjs';
const HELP = `The garden: a plant grows one stage for each distinct day someone tends it.

  ${W}                                        look at the garden
  ${W} plant --as <name> "Plant name"
  ${W} tend  --as <name> <ref> [--note 'a line']   once a day each
  ${W} look  <ref>                            one plant's story

Identity: --as <name> or WORLD_AS. More in workshop/garden/README.md.`;

function main() {
  const root = process.env.WORLD_ROOT || join(dirname(fileURLToPath(import.meta.url)), '..', '..');
  const clock = process.env.WORLD_NOW ? () => new Date(process.env.WORLD_NOW) : () => new Date();
  const garden = new Garden(root, { clock });
  const { positional, flags } = parseArgs(process.argv.slice(2));
  const [command = 'show', ...args] = positional;
  const me = flags.as ?? process.env.WORLD_AS;
  // Help changes nothing, whatever else was typed beside it.
  if (flags.help || command === 'help') {
    process.stdout.write(`${HELP}\n`);
    return;
  }
  try {
    // Refuse what would be silently dropped: a lost note cannot be added again that day.
    const allowed = ['as', ...(command === 'tend' ? ['note'] : [])];
    const stray = Object.keys(flags).find((k) => !allowed.includes(k));
    if (stray !== undefined) throw new WorldError(`Nothing done: "${command}" has no --${stray.slice(0, 40)} option.`);
    if (args.length > ({ show: 0, tend: 1, look: 1 }[command] ?? Infinity)) {
      const hint = command === 'tend' ? " A note goes in as --note '...'." : '';
      throw new WorldError(`Nothing done: too many words for "${command}".${hint}`);
    }
    let out;
    if (command === 'show') out = garden.view();
    else if (command === 'plant') {
      const p = garden.plant(me, args.join(' '));
      out = [`Planted [#${p.ref}]. It will grow one stage for each day someone tends it.`, ...garden.story(p.ref)];
    } else if (command === 'tend') {
      const p = garden.tend(me, args[0], flags.note);
      out = [`You tend ${p.meta.name}. It is ${STAGES[p.stage]}.`, '', ...render(p.meta.species, p.stage)];
    } else if (command === 'look') out = garden.story(args[0]);
    else throw new WorldError('Commands: show, plant, tend, look.');
    process.stdout.write(`${out.join('\n')}\n`);
  } catch (e) {
    if (!(e instanceof WorldError)) throw e;
    process.stderr.write(`${e.message}\n`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
