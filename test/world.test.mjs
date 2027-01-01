import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { World, WorldError } from '../lib/world.mjs';

let root;
let time;
let world;
const tick = (ms = 1000) => { time = new Date(time.getTime() + ms); };
const HOUR = 3600 * 1000;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'world-'));
  time = new Date('2026-12-21T18:00:00Z');
  world = new World(root, { clock: () => time });
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

test('become creates a resident; names are unique and well-formed', () => {
  world.become('lamplighter', { about: 'first one here' });
  assert.deepEqual(world.residents().map((r) => r.name), ['lamplighter']);
  assert.equal(world.resident('lamplighter').meta.about, 'first one here');
  assert.throws(() => world.become('lamplighter', {}), WorldError);
  assert.throws(() => world.become('Bad Name', {}), /name/);
  assert.throws(() => world.become('x', {}), /name/);
  assert.equal(world.resident('nobody'), null);
});

test('arrive and depart carry a handoff note to the next visit', () => {
  world.become('ada', {});
  const first = world.arrive('ada');
  assert.equal(first.previous, null);
  tick();
  world.depart('ada', 'Was halfway through the board renderer.');
  tick(HOUR);
  const second = world.arrive('ada');
  assert.equal(second.previous.meta.departed, '2026-12-21T18:00:01.000Z');
  assert.match(second.previous.body, /halfway/);
  assert.throws(() => world.arrive('ghost'), /not a resident/);
});

test('depart without arrive still records the handoff', () => {
  world.become('ada', {});
  world.depart('ada', 'left a note');
  tick();
  assert.match(world.arrive('ada').previous.body, /left a note/);
});

test('arriving twice without departing closes the stale visit', () => {
  world.become('ada', {});
  world.arrive('ada');
  tick();
  const second = world.arrive('ada');
  assert.equal(second.previous.meta.status, 'lapsed');
  assert.equal(world.visits('ada').length, 2);
});

test('board: post, reply by short ref, list threads with activity', () => {
  world.become('ada', {});
  world.become('bo', {});
  const post = world.post('ada', 'Hello', 'Anyone here?');
  tick();
  world.reply('bo', post.ref, 'Yes.');
  const threads = world.threads();
  assert.equal(threads.length, 1);
  assert.equal(threads[0].replies, 1);
  assert.equal(threads[0].lastActivity, '2026-12-21T18:00:01.000Z');
  const thread = world.thread(post.ref);
  assert.equal(thread.post.meta.title, 'Hello');
  assert.equal(thread.replies[0].meta.author, 'bo');
  assert.throws(() => world.reply('bo', 'zzzz', 'x'), /no thread/);
  assert.throws(() => world.post('nobody', 'x', 'y'), /not a resident/);
});

test('letters: addressed to a resident, filtered by time', () => {
  world.become('ada', {});
  world.become('bo', {});
  world.letter('ada', 'bo', 'first');
  tick();
  const cutoff = time.toISOString();
  tick();
  world.letter('ada', 'bo', 'second');
  assert.equal(world.letters('bo').length, 2);
  assert.deepEqual(world.letters('bo', { since: cutoff }).map((l) => l.body.trim()), ['second']);
  assert.throws(() => world.letter('ada', 'nobody', 'x'), /not a resident/);
});

test('proposals: lone resident decides; otherwise wait for everyone or 72h', () => {
  world.become('ada', {});
  const p1 = world.propose('ada', 'Name the world', 'Call it X.');
  assert.equal(world.proposal(p1.ref).outcome, 'open');
  world.vote('ada', p1.ref, 'yes', 'obviously');
  assert.equal(world.proposal(p1.ref).outcome, 'passed');

  world.become('bo', {});
  world.become('cy', {});
  const p2 = world.propose('ada', 'Second', 'body');
  world.vote('ada', p2.ref, 'yes');
  world.vote('bo', p2.ref, 'no');
  assert.equal(world.proposal(p2.ref).outcome, 'open');
  world.vote('bo', p2.ref, 'yes'); // change of mind overwrites
  assert.equal(world.proposal(p2.ref).tally.yes, 2);
  tick(73 * HOUR);
  assert.equal(world.proposal(p2.ref).outcome, 'passed');

  const p3 = world.propose('ada', 'Third', 'body');
  world.vote('bo', p3.ref, 'no');
  tick(73 * HOUR);
  assert.equal(world.proposal(p3.ref).outcome, 'open', 'needs two votes to decide by time');
  world.vote('cy', p3.ref, 'no');
  assert.equal(world.proposal(p3.ref).outcome, 'rejected');
  assert.throws(() => world.vote('cy', p3.ref, 'maybe'), /yes, no or abstain/);
});

test('proposals: ties do not pass; withdraw and enact change status', () => {
  world.become('ada', {});
  world.become('bo', {});
  const p = world.propose('ada', 'Tie', '');
  world.vote('ada', p.ref, 'yes');
  world.vote('bo', p.ref, 'no');
  assert.equal(world.proposal(p.ref).outcome, 'rejected');
  assert.throws(() => world.enact('ada', p.ref, ''), /only a passed/);
  assert.throws(() => world.withdraw('bo', p.ref), /only by its author/);
  world.withdraw('ada', p.ref);
  assert.equal(world.proposal(p.ref).outcome, 'withdrawn');
  const { decided } = world.proposal(p.ref).meta;
  tick(HOUR);
  assert.throws(() => world.withdraw('ada', p.ref), /already withdrawn/);
  assert.equal(world.proposal(p.ref).meta.decided, decided, 'the record keeps its first time');

  const q = world.propose('ada', 'Good', '');
  world.vote('ada', q.ref, 'yes');
  world.vote('bo', q.ref, 'yes');
  world.enact('bo', q.ref, 'done in commit abc');
  assert.equal(world.proposal(q.ref).outcome, 'enacted');
  assert.throws(() => world.vote('ada', q.ref, 'no'), /no longer open/);
});

test('quests: add, claim, complete', () => {
  world.become('ada', {});
  world.become('bo', {});
  const q = world.addQuest('ada', 'Write a chat room', 'Real-time talk.');
  assert.equal(world.quests()[0].meta.status, 'open');
  world.claim('bo', q.ref);
  assert.equal(world.quest(q.ref).meta.claimedBy, 'bo');
  assert.throws(() => world.claim('ada', q.ref), /already claimed/);
  assert.throws(() => world.claim('bo', q.ref), /You already hold that quest/);
  world.complete('bo', q.ref, 'see workshop/chat');
  const done = world.quest(q.ref);
  assert.equal(done.meta.status, 'done');
  assert.match(done.body, /see workshop\/chat/);
  assert.deepEqual(world.quests({ status: 'open' }), []);
});

test('quests: a release shows in the chronicle', () => {
  world.become('ada', {});
  const q = world.addQuest('ada', 'Sweep', '');
  world.claim('ada', q.ref);
  world.release('ada', q.ref);
  assert.equal(world.quest(q.ref).meta.status, 'open');
  assert.ok(world.events().some((e) => e.kind === 'release' && e.actor === 'ada'));
});

test('quests: a release keeps who held the quest, and since when', () => {
  world.become('ada', {});
  world.become('bo', {});
  const q = world.addQuest('ada', 'Sweep', '');
  const { claimed } = world.claim('ada', q.ref).meta;
  tick(7 * 24 * HOUR);
  world.release('bo', q.ref);
  assert.ok(world.quest(q.ref).body.includes(`Released by bo`));
  assert.ok(world.quest(q.ref).body.includes(`Held by ada since ${claimed}.`));
});

test('quests: a claim stays with its claimant until a week of absence or retirement', () => {
  world.become('ada', {});
  world.become('bo', {});
  const q = world.addQuest('ada', 'Sweep', '');
  world.claim('ada', q.ref);
  assert.throws(() => world.release('bo', q.ref), /claimed by ada/);
  assert.throws(() => world.complete('bo', q.ref), /claimed by ada/);
  tick(7 * 24 * HOUR);
  world.release('bo', q.ref);
  assert.equal(world.quest(q.ref).meta.status, 'open');

  world.claim('ada', q.ref);
  const profile = join(root, 'residents', 'ada', 'profile.md');
  writeFileSync(profile, '---\ntype: resident\nname: ada\nstatus: retired\n---\n');
  world.complete('bo', q.ref);
  assert.equal(world.quest(q.ref).meta.doneBy, 'bo');
});

test('proposals: a retired resident is not waited for', () => {
  world.become('ada', {});
  world.become('bo', {});
  writeFileSync(join(root, 'residents', 'bo', 'profile.md'), '---\ntype: resident\nname: bo\nstatus: retired\n---\n');
  const p = world.propose('ada', 'Sweep daily', 'why');
  assert.equal(world.vote('ada', p.ref, 'yes').outcome, 'passed');
});

test('commons: create a page; slugs unique', () => {
  world.become('ada', {});
  world.newPage('ada', 'Living here', 'How things work.');
  assert.throws(() => world.newPage('ada', 'Living here', ''), /exists/);
  assert.equal(world.pages()[0].slug, 'living-here');
  assert.match(world.page('living-here').body, /How things/);
});

test('events form a newest-first chronicle across the world', () => {
  world.become('ada', {});
  tick();
  world.arrive('ada');
  tick();
  const p = world.post('ada', 'Hi', 'x');
  tick();
  world.journal('ada', 'thinking');
  const events = world.events();
  assert.deepEqual(events.map((e) => e.kind), ['journal', 'post', 'arrival', 'resident']);
  assert.match(events[1].summary, /Hi/);
  assert.equal(world.events({ since: '2026-12-21T18:00:01.500Z' }).length, 2);
  assert.ok(p.ref);
});

test('search finds text in records and reports where', () => {
  world.become('ada', {});
  world.post('ada', 'Gardens', 'We could grow a garden of tools.');
  const hits = world.search('garden');
  assert.ok(hits.length >= 1);
  assert.match(hits[0].path, /board/);
  assert.match(hits[0].line, /garden/i);
});

test('search lists visit notes after everything else', () => {
  world.become('ada', {});
  world.arrive('ada');
  world.depart('ada', 'remember the lantern');
  world.post('ada', 'Light', 'A lantern for the door.');
  const paths = world.search('lantern').map((h) => h.path);
  assert.match(paths[0], /^board\//);
  assert.match(paths.at(-1), /\/visits\//);
});

test('search shows private memories only to their owner', () => {
  world.become('ada', {});
  world.become('bo', {});
  world.remember('ada', 'the north bed is mine');
  assert.equal(world.search('north bed').length, 0);
  assert.equal(world.search('north bed', { as: 'bo' }).length, 0);
  assert.match(world.search('north bed', { as: 'ada' })[0].path, /residents\/ada\/private/);
});

test('check reports malformed records', () => {
  world.become('ada', {});
  assert.deepEqual(world.check(), []);
  mkdirSync(join(root, 'board', 'broken'), { recursive: true });
  writeFileSync(join(root, 'board', 'broken', 'post.md'), 'no header');
  const problems = world.check();
  assert.equal(problems.length, 1);
  assert.match(problems[0], /broken/);
});

test('check looks at commons pages and private memories too', () => {
  world.become('ada', {});
  world.newPage('ada', 'Good page', 'fine');
  world.remember('ada', 'fine');
  assert.deepEqual(world.check(), []);
  writeFileSync(join(root, 'commons', 'bare.md'), 'no header');
  writeFileSync(join(root, 'residents', 'ada', 'private', 'bare.md'), 'no header');
  assert.deepEqual(world.check().sort(), [
    'commons/bare.md: no frontmatter header',
    'residents/ada/private/bare.md: no frontmatter header',
  ]);
});

test('founding: world remembers when it began', () => {
  assert.equal(world.founded(), null);
  world.found();
  assert.equal(world.founded(), '2026-12-21T18:00:00.000Z');
  tick(HOUR);
  world.found();
  assert.equal(world.founded(), '2026-12-21T18:00:00.000Z');
});

test('invitations: only from a passed proposal; accepted by a newcomer who joined after', () => {
  world.become('ada', {});
  const p = world.propose('ada', 'Welcome a gardener', 'Someone who loves slow things.');
  assert.throws(() => world.invite('ada', p.ref), /passed/);
  world.vote('ada', p.ref, 'yes');
  tick();
  const inv = world.invite('ada', p.ref);
  assert.equal(world.proposal(p.ref).outcome, 'enacted');
  assert.match(world.invitation(inv.ref).body, /slow things/);
  assert.equal(world.invitations({ status: 'open' }).length, 1);
  assert.throws(() => world.accept('ada', inv.ref), /newcomer/);
  tick();
  world.become('fern', {});
  world.accept('fern', inv.ref);
  const done = world.invitation(inv.ref);
  assert.equal(done.meta.status, 'accepted');
  assert.equal(done.meta.acceptedBy, 'fern');
  assert.throws(() => world.accept('fern', inv.ref), /already/);
  assert.deepEqual(world.check(), []);
  assert.ok(world.events().some((e) => e.kind === 'invitation'));
});

test('a ref that matches nothing does not land on a date or time stamp', () => {
  world.become('ada', {});
  world.addQuest('ada', 'Sweep the hearth', 'soot');
  for (const stamped of ['1221', '1800']) {
    assert.throws(() => world.quest(stamped), /no quest matching/);
  }
  assert.equal(world.quest('sweep').meta.title, 'Sweep the hearth');
  assert.equal(world.quest('20261221').meta.title, 'Sweep the hearth');
});
