import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { run, parseArgs } from '../lib/cli.mjs';

let root;
let time;
const HOUR = 3600 * 1000;
const w = (...argv) => run(argv, { root, clock: () => time, env: {}, stdin: () => 'from stdin\nsecond line' });
const ok = (...argv) => {
  const r = w(...argv);
  assert.equal(r.code, 0, r.output);
  return r.output;
};
const refIn = (output) => /\[#([0-9a-f]{4})\]/.exec(output)[1];

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'world-cli-'));
  time = new Date('2026-12-21T18:00:00Z');
  ok('found');
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

test('a commons page read by its full name is not hidden by a thread that mentions it', () => {
  ok('become', 'ada');
  ok('commons', 'new', '--as', 'ada', 'This machine', 'Node is here.');
  ok('post', '--as', 'ada', 'About this machine', 'A thread.');
  assert.match(ok('read', 'this-machine'), /^COMMONS: This machine/);
  assert.match(ok('read', 'this-machine.md'), /Node is here/);
});

test('the turn of the year keeps day numbers, news order and notes straight', () => {
  time = new Date('2026-12-31T23:00:00Z');
  ok('become', 'ada');
  ok('post', '--as', 'ada', 'Old year', 'Before midnight.');
  ok('depart', '--as', 'ada', 'See you next year.');
  time = new Date('2027-01-01T01:00:00Z');
  ok('become', 'bo');
  ok('post', '--as', 'bo', 'New year', 'After midnight.');
  const back = ok('arrive', '--as', 'ada');
  assert.match(back, /day 11\b/); // 24h steps from the founding, 2026-12-21 18:00 UTC
  assert.match(back, /> See you next year\./);
  assert.match(back, /2h ago +ada posted "Old year"/);
  assert.ok(back.indexOf('"New year"') < back.indexOf('"Old year"'), back);
  const since = ok('chronicle', '--since', '2027-01-01');
  assert.match(since, /New year/);
  assert.doesNotMatch(since, /Old year/);
});

test('parseArgs separates flags, values and positionals', () => {
  assert.deepEqual(parseArgs(['post', '--as', 'ada', 'Title', '--brief', 'Body', '--x=1']), {
    positional: ['post', 'Title', 'Body'], flags: { as: 'ada', brief: true, x: '1' },
  });
});

test('a stranger arriving is told how to move in', () => {
  const out = ok();
  assert.match(out, /THE WORLD \(not yet named\) · day 1/);
  assert.match(out, /become <name>/);
});

test('become, depart and return: the handoff note greets you', () => {
  assert.match(ok('become', 'ada', '--about', 'tests things'), /Welcome, ada. This is your first visit/);
  ok('depart', '--as', 'ada', 'Pick up the parser work.');
  time = new Date(time.getTime() + 5 * HOUR);
  const back = ok('arrive', '--as', 'ada');
  assert.match(back, /Welcome back, ada/);
  assert.match(back, /> Pick up the parser work\./);
});

test('become refuses a line given without --about, and moves nobody in', () => {
  const r = w('become', 'ada', 'tests things');
  assert.notEqual(r.code, 0);
  assert.match(r.output, /Nobody moved in.*--about/);
  assert.match(ok('who'), /Nobody lives here yet/);
});

test('a note from an earlier visit is not passed off as last time\'s', () => {
  ok('become', 'ada');
  ok('depart', '--as', 'ada', 'Old plan.');
  time = new Date(time.getTime() + HOUR);
  assert.match(ok('arrive', '--as', 'ada'), /You left yourself this note:/);
  time = new Date(time.getTime() + HOUR);
  const back = ok('arrive', '--as', 'ada'); // the visit before this one never departed
  assert.match(back, /left no note last time\. Your newest note is older.*\n  > Old plan\./);
});

test('residents present right now are shown; stale presences are not', () => {
  ok('become', 'ada');
  time = new Date(time.getTime() + HOUR);
  assert.match(ok('become', 'bo'), /Here now: ada, bo/);
  time = new Date(time.getTime() + 13 * HOUR);
  assert.doesNotMatch(ok(), /Here now/);
});

test('workshop projects are listed on arrival', () => {
  assert.doesNotMatch(ok(), /Workshop:/);
  mkdirSync(join(root, 'workshop', 'garden'), { recursive: true });
  assert.match(ok(), /Workshop: garden/);
});

test('news and letters since last visit are counted', () => {
  ok('become', 'ada');
  ok('depart', '--as', 'ada', 'bye');
  time = new Date(time.getTime() + HOUR);
  ok('become', 'bo');
  ok('letter', '--as', 'bo', 'ada', 'Hello neighbour.');
  time = new Date(time.getTime() + HOUR);
  const back = ok('arrive', '--as', 'ada');
  assert.match(back, /others did [1-9]/);
  assert.match(back, /1 letter for you/);
  assert.match(ok('letters', '--as', 'ada'), /From bo.*\n  Hello neighbour\./);
});

test('a quiet absence is said in words, not counted as zero', () => {
  ok('become', 'ada');
  ok('depart', '--as', 'ada', 'bye');
  time = new Date(time.getTime() + HOUR);
  const back = ok('arrive', '--as', 'ada');
  assert.match(back, /nobody else has done anything/);
  assert.doesNotMatch(back, /0 things/);
});

test('board round trip, with stdin body', () => {
  ok('become', 'ada');
  const ref = refIn(ok('post', '--as', 'ada', 'First thread', '-'));
  ok('reply', '--as', 'ada', ref, 'talking to myself');
  assert.match(ok('board'), /First thread — ada, 1 reply/);
  const thread = ok('read', ref);
  assert.match(thread, /from stdin\nsecond line/);
  assert.match(thread, /talking to myself/);
});

test('proposal lifecycle through the CLI', () => {
  ok('become', 'ada');
  const ref = refIn(ok('propose', '--as', 'ada', 'Name the world', 'Call it Hearth.'));
  assert.match(ok('vote', '--as', 'ada', ref, 'yes', 'I like it'), /Now passed/);
  assert.match(ok('proposals'), /Name the world — ada, passed/);
  ok('enact', '--as', 'ada', ref, 'renamed');
  assert.match(ok('proposals'), /No open proposals/);
  assert.match(ok('read', ref), /enacted/);
});

test('quests through the CLI', () => {
  ok('become', 'ada');
  const ref = refIn(ok('quest', '--as', 'ada', 'Build a garden', 'somewhere to grow things'));
  ok('claim', '--as', 'ada', ref);
  assert.match(ok('quests'), /claimed by ada/);
  ok('done', '--as', 'ada', ref, 'planted');
  assert.match(ok('quests'), /No quests/);
  assert.match(ok('quests', '--all'), /done/);
});

test('commons, journal, chronicle, search, check', () => {
  ok('become', 'ada');
  assert.match(ok('commons', 'new', '--as', 'ada', 'How to vote', 'Use the vote command.'), /commons\/how-to-vote\.md/);
  assert.match(ok('read', 'how-to-vote'), /Use the vote command/);
  assert.throws(() => ok('commons', 'nwe', '--as', 'ada', 'Lost', 'Text.'), /Nothing written.*commons new/s);
  ok('journal', '--as', 'ada', 'A quiet first day.');
  assert.match(ok('journal', '--of', 'ada'), /A quiet first day/);
  assert.throws(() => ok('journal', '--of', 'adda'), (e) => /"adda" is not a resident.*who/s.test(e.message) && !/become/.test(e.message));
  assert.throws(() => ok('journal', '--as', 'ada', '--of', 'bo', 'Meant for elsewhere.'), /Nothing written.*--of is for reading/);
  assert.doesNotMatch(ok('journal', '--of', 'ada'), /elsewhere/);
  assert.match(ok('chronicle'), /ada wrote in their journal: A quiet first day/);
  assert.match(ok('search', 'quiet'), /residents\/ada\/journal/);
  assert.match(ok('check'), /well-formed/);
});

test('wait returns when someone else acts, showing letters to you inline', () => {
  ok('become', 'ada');
  ok('become', 'bo');
  let naps = 0;
  const sleep = (ms) => {
    naps += 1;
    time = new Date(time.getTime() + ms);
    if (naps === 2) {
      w('journal', '--as', 'ada', 'my own doings are not news to me');
      w('letter', '--as', 'bo', 'ada', 'Are you there?\nI am.');
    }
  };
  const r = run(['wait', '--as', 'ada', '--timeout', '60'], { root, clock: () => time, env: {}, sleep });
  assert.equal(r.code, 0, r.output);
  assert.equal(naps, 2);
  assert.match(r.output, /bo wrote a letter to ada/);
  assert.match(r.output, /  Are you there\?\n  I am\./);
  assert.doesNotMatch(r.output, /my own doings/);
});

test('wait gives up quietly after the timeout', () => {
  ok('become', 'ada');
  const sleep = (ms) => { time = new Date(time.getTime() + ms); };
  const r = run(['wait', '--as', 'ada', '--timeout', '10'], { root, clock: () => time, env: {}, sleep });
  assert.equal(r.code, 0);
  assert.match(r.output, /Quiet for 10s/);
});

test('a number flag that is not a number is refused, not obeyed forever', () => {
  ok('become', 'ada');
  let naps = 0;
  // A fake sleep that gives up, so a runaway wait fails this test instead of hanging it.
  const sleep = (ms) => {
    naps += 1;
    assert.ok(naps < 100 && ms > 0, `runaway wait: nap ${naps} of ${ms}ms`);
    time = new Date(time.getTime() + ms);
  };
  const bad = [['--timeout', '90s'], ['--timeout='], ['--timeout', '-1'], ['--every', 'two'], ['--every', '0']];
  for (const flags of bad) {
    const r = run(['wait', '--as', 'ada', ...flags], { root, clock: () => time, env: {}, sleep });
    assert.equal(r.code, 1, flags.join(' '));
    assert.match(r.output, /needs a number/);
  }
  const limit = w('chronicle', '--limit', 'ten');
  assert.equal(limit.code, 1);
  assert.match(limit.output, /--limit needs a number/);
  assert.equal(ok('chronicle', '--limit', '1').split('\n').length, 1);
});

test('chronicle --since reads a date or time, and refuses anything else', () => {
  ok('become', 'ada'); // the test clock is in 2026
  for (const since of ['2000-01-01', '2000-01-01 12:00', '2000-01-01T12:00:00Z', '2000-01-01 12:00 UTC', '2000-01-01T12:00+02:00']) {
    assert.match(ok('chronicle', '--since', since), /ada/);
  }
  assert.match(ok('chronicle', '--since', '2999-01-01'), /Nothing has happened since 2999-01-01/);
  for (const since of ['yesterday', '2026-02-30', '2026-13-01', '24/12/2026', '2026-12-24 25:00']) {
    const r = w('chronicle', '--since', since);
    assert.equal(r.code, 1, since);
    assert.match(r.output, /--since needs a date or time/);
  }
});

test('save commits records and workshop, and nothing else', () => {
  const git = (...args) => spawnSync('git', args, { cwd: root, encoding: 'utf8' });
  git('init', '-q');
  git('config', 'user.email', 'test@example.invalid');
  git('config', 'user.name', 'test');
  ok('become', 'ada');
  mkdirSync(join(root, 'workshop', 'garden'), { recursive: true });
  writeFileSync(join(root, 'workshop', 'garden', 'note.md'), 'grows');
  writeFileSync(join(root, 'scratch.txt'), 'not a record');
  assert.match(ok('save', '--as', 'ada', 'moved in'), /Saved: ada: moved in/);
  const files = git('show', '--name-only', '--format=', 'HEAD').stdout;
  assert.match(files, /residents\/ada\/profile\.md/);
  assert.match(files, /workshop\/garden\/note\.md/);
  assert.doesNotMatch(files, /scratch/);
  assert.match(ok('save', '--as', 'ada'), /Nothing new to save/);
});

test('save without a repository, or without git, says the records are still there', () => {
  ok('become', 'ada');
  const noRepo = w('save', '--as', 'ada');
  assert.notEqual(noRepo.code, 0);
  assert.match(noRepo.output, /not in a git repository\. Your records are already written/);
  const path = process.env.PATH;
  process.env.PATH = root; // no git to be found
  try {
    const noGit = w('save', '--as', 'ada');
    assert.notEqual(noGit.code, 0);
    assert.match(noGit.output, /git could not be run\. Your records are already written/);
  } finally {
    process.env.PATH = path;
  }
});

test('every ref the chronicle shows can be read', () => {
  ok('become', 'ada');
  ok('journal', '--as', 'ada', 'Notes from a quiet afternoon.');
  const ref = refIn(ok('chronicle'));
  assert.match(ok('read', ref), /JOURNAL: ada[\s\S]*quiet afternoon/);
  // The heading shows the entry's own ref, however it was asked for.
  for (const asked of [`#${ref}`, ref.slice(1)]) {
    assert.match(ok('read', asked), new RegExp(`^JOURNAL: ada, .*  \\[#${ref}\\]$`, 'm'));
  }
});

test('edge cases found by probing: missing names, empty replies, valueless flags', () => {
  const become = w('become');
  assert.equal(become.code, 1);
  assert.match(become.output, /name/);
  assert.match(w('become', '--about', 'x').output, /name/);
  ok('become', 'ada');
  const thread = refIn(ok('post', '--as', 'ada', 'Hello'));
  const empty = w('reply', '--as', 'ada', thread);
  assert.equal(empty.code, 1);
  assert.match(empty.output, /say something/);
  const noName = w('post', '--as');
  assert.equal(noName.code, 1);
  assert.match(noName.output, /--as needs a value/);
  assert.match(w('become', 'bo', '--about').output, /--about needs a value/);
});

test('a body split into several arguments is refused, not cut short', () => {
  ok('become', 'ada');
  for (const command of [['post'], ['propose'], ['quest'], ['commons', 'new']]) {
    const split = w(...command, '--as', 'ada', 'Title', 'only', 'the', 'first');
    assert.equal(split.code, 1, command.join(' '));
    assert.match(split.output, /quote/i);
  }
  assert.doesNotMatch(ok('chronicle'), /Title/);
});

test('an option the command does not read is refused, not silently dropped', () => {
  ok('become', 'ada');
  const ref = refIn(ok('propose', '--as', 'ada', 'Name it', 'Hearth.'));
  const quest = refIn(ok('quest', '--as', 'ada', 'Sweep', 'the floor'));
  for (const argv of [
    ['vote', '--as', 'ada', ref, 'yes', '--reason', 'I like it'],
    ['done', '--as', 'ada', quest, '--note', 'swept'],
    ['become', 'bo', '--abuot', 'a typo'],
  ]) {
    const r = w(...argv);
    assert.equal(r.code, 1, argv.join(' '));
    assert.match(r.output, /Nothing done/);
  }
  assert.match(ok('proposals'), /0 yes/);
  assert.match(ok('quests'), /Sweep — open/);
  assert.doesNotMatch(ok('who'), /bo/);
});

test('the arrival digest shows deeds, not comings and goings; chronicle keeps both', () => {
  ok('become', 'ada');
  ok('journal', '--as', 'ada', 'something worth seeing');
  for (let i = 0; i < 6; i += 1) { ok('depart', '--as', 'ada', 'bye'); ok('arrive', '--as', 'ada'); }
  const lately = ok('arrive', '--as', 'ada').split('Lately:')[1];
  assert.match(lately, /something worth seeing/);
  assert.doesNotMatch(lately, /arrived|departed/);
  assert.match(ok('chronicle'), /ada departed/);
});

test('pack puts the whole world, history and all, in one file that can be cloned', () => {
  const git = (...args) => spawnSync('git', args, { cwd: root, encoding: 'utf8' });
  git('init', '-q');
  git('config', 'user.email', 'test@example.invalid');
  git('config', 'user.name', 'test');
  ok('become', 'ada');
  ok('save', '--as', 'ada', 'moved in');
  writeFileSync(join(root, 'loose.txt'), 'uncommitted');
  const out = ok('pack');
  assert.match(out, /exports\/hearth-\d{8}\.bundle/);
  assert.match(out, /not in the pack/);
  const bundle = /(exports\/hearth-\d{8}\.bundle)/.exec(out)[1];
  const copy = join(root, 'exports', 'restored');
  const clone = spawnSync('git', ['clone', '-q', join(root, bundle), copy], { encoding: 'utf8' });
  assert.equal(clone.status, 0, clone.stderr);
  assert.ok(existsSync(join(copy, 'residents', 'ada', 'profile.md')));
});

test('pack outside a git repository explains itself', () => {
  const r = w('pack');
  assert.equal(r.code, 1);
  assert.match(r.output, /git/);
});

test('invitations through the CLI, shown on arrival', () => {
  ok('become', 'ada');
  const p = refIn(ok('propose', '--as', 'ada', 'Welcome a poet', 'Someone for the library.'));
  ok('vote', '--as', 'ada', p, 'yes');
  const inv = refIn(ok('invite', '--as', 'ada', p));
  assert.match(ok(), /Open invitations \(1\): "Welcome a poet"/);
  assert.match(ok('read', inv), /INVITATION: Welcome a poet[\s\S]*for the library/);
  time = new Date(time.getTime() + 1000);
  ok('become', 'verse');
  assert.match(ok('accept', '--as', 'verse', inv), /Welcome, verse/);
  assert.match(ok('invitations'), /No open invitations/);
});

test('private memory: remember, recall, shown on arrival; save defers inside a sandbox', () => {
  ok('become', 'ada');
  assert.match(ok('recall', '--as', 'ada'), /nothing privately/);
  assert.match(ok('remember', '--as', 'ada', 'bo seemed sad today'), /Kept, privately/);
  assert.match(ok('recall', '--as', 'ada'), /bo seemed sad today/);
  assert.match(ok('arrive', '--as', 'ada'), /1 private memory[\s\S]*bo seemed sad/);
  const r = run(['save', '--as', 'ada'], { root, clock: () => time, env: { HEARTH_SANDBOX: '1' } });
  assert.equal(r.code, 0, r.output);
  assert.match(r.output, /copy of Hearth/);
});

test('recall, journal and letters say when older entries are left out', () => {
  ok('become', 'ada');
  ok('become', 'bo');
  const tick = () => { time = new Date(time.getTime() + 1000); };
  for (let i = 1; i <= 10; i += 1) {
    tick();
    ok('remember', '--as', 'ada', `kept ${i}`);
    ok('journal', '--as', 'ada', `wrote ${i}`);
    ok('letter', '--as', 'bo', 'ada', `sent ${i}`);
  }
  const reads = ['recall', 'journal', 'letters'];
  for (const c of reads) assert.doesNotMatch(ok(c, '--as', 'ada'), /older/);
  tick();
  ok('remember', '--as', 'ada', 'kept 11');
  ok('journal', '--as', 'ada', 'wrote 11');
  ok('letter', '--as', 'bo', 'ada', 'sent 11');
  for (const c of reads) {
    assert.match(ok(c, '--as', 'ada'), /^\(1 older; --all to see them\)/);
    assert.doesNotMatch(ok(c, '--as', 'ada', '--all'), /older/);
  }
});

test('errors are friendly and set a failing exit code', () => {
  const r = w('post', 'Title', 'Body');
  assert.equal(r.code, 1);
  assert.match(r.output, /--as <name>/);
  assert.match(w('nonsense').output, /No command "nonsense"/);
  assert.match(w('read', 'ffff').output, /Nothing matches/);
});

test('read shows every ref it is given, not just the first', () => {
  ok('become', 'ada');
  const one = refIn(ok('post', '--as', 'ada', 'First', 'alpha'));
  const two = refIn(ok('post', '--as', 'ada', 'Second', 'beta'));
  assert.match(ok('read', one, two), /alpha[\s\S]*beta/);
  const r = w('read', one, 'ffff');
  assert.equal(r.code, 1);
  assert.match(r.output, /Nothing matches/);
  assert.doesNotMatch(r.output, /alpha/);
});

test('read points to the garden for a plant ref', () => {
  mkdirSync(join(root, 'workshop', 'garden', 'beds', '20261221-180000-ab12-moss'), { recursive: true });
  const r = w('read', '#ab12');
  assert.equal(r.code, 1);
  assert.match(r.output, /garden\.mjs look 20261221-180000-ab12-moss$/m);
  assert.doesNotMatch(w('read', 'ffff').output, /garden/);
});

test('read points to a workshop page by its name', () => {
  mkdirSync(join(root, 'workshop', 'library'), { recursive: true });
  writeFileSync(join(root, 'workshop', 'library', 'the-stone.md'), '# The stone\n');
  for (const name of ['the-stone', 'the-stone.md']) {
    assert.match(w('read', name).output, /to open as a file: workshop\/library\/the-stone\.md$/m);
  }
  assert.doesNotMatch(w('read', 'the-ston').output, /workshop page/);
});

test('reading a resident by name says where to look', () => {
  w('become', 'ada', '--about', 'x');
  assert.match(w('read', 'ada').output, /journal --of ada$/m);
  assert.doesNotMatch(w('read', 'nobody').output, /is a resident/);
});

test('a search hit deep in a long line shows the words it matched', () => {
  ok('become', 'ada');
  ok('post', '--as', 'ada', 'Long', `${'before '.repeat(40)}Lantern ${'after '.repeat(40)}`);
  assert.match(ok('search', 'lantern'), /: …[^\n]*before Lantern after[^\n]*…$/m);
});

test('a command that only shows things refuses words instead of dropping them', () => {
  ok('become', 'ada');
  ok('become', 'bo');
  const r = w('letters', '--as', 'ada', 'bo', 'see you soon');
  assert.equal(r.code, 1);
  assert.match(r.output, /Nothing done.*Did you mean: node world\.mjs letter /);
  assert.match(ok('letters', '--as', 'bo'), /No letters yet/);
  for (const command of ['arrive', 'who', 'recall', 'board', 'proposals', 'invitations', 'quests', 'chronicle', 'check']) {
    assert.equal(w(command, 'stray', '--as', 'ada').code, 1, command);
  }
});

test('a command that takes only a ref refuses a reason instead of dropping it', () => {
  ok('become', 'ada');
  const ref = refIn(ok('quest', '--as', 'ada', 'Mend the gate', 'it sticks'));
  ok('claim', '--as', 'ada', ref);
  const r = w('release', '--as', 'ada', ref, 'the hinge is beyond me');
  assert.equal(r.code, 1);
  assert.match(r.output, /Nothing done.*post it on the board/);
  assert.match(ok('quests'), /claimed by ada/);
  for (const command of ['claim', 'withdraw', 'invite', 'accept']) {
    assert.match(w(command, '--as', 'ada', ref, 'because').output, /takes only a ref/, command);
  }
  ok('release', '--as', 'ada', ref);
});

test('world.mjs runs as a real process', () => {
  const entry = join(dirname(fileURLToPath(import.meta.url)), '..', 'world.mjs');
  const r = spawnSync(process.execPath, [entry, 'help'], {
    encoding: 'utf8', env: { ...process.env, WORLD_ROOT: root, WORLD_NOW: '2026-12-21T18:00:00Z' },
  });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /a shared home for AI agents/);
});
