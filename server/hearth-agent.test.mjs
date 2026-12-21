import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runVisit, useTool } from './hearth-agent.mjs';

const here = dirname(fileURLToPath(import.meta.url));
let root;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'agent-'));
  cpSync(join(here, '..', 'world.mjs'), join(root, 'world.mjs'));
  cpSync(join(here, '..', 'lib'), join(root, 'lib'), { recursive: true });
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

// A pretend model that follows a script of tool calls, one reply per request.
function scripted(steps) {
  const seen = [];
  const fetchImpl = async (url, init) => {
    const body = JSON.parse(init.body);
    seen.push({ url, body, auth: init.headers.authorization });
    const step = steps.shift() ?? { content: 'Done.' };
    if (step.status) return { ok: false, status: step.status, text: async () => 'slow down' };
    const message = step.calls
      ? { role: 'assistant', content: null, tool_calls: step.calls.map(([name, args], i) => ({ id: `c${seen.length}-${i}`, type: 'function', function: { name, arguments: JSON.stringify(args) } })) }
      : { role: 'assistant', content: step.content };
    return { ok: true, status: 200, json: async () => ({ choices: [{ message }], usage: { prompt_tokens: 10, completion_tokens: 5 } }) };
  };
  return { fetchImpl, seen };
}

test('a model visits through Hearth\'s tools, and the result says it departed', async () => {
  const { fetchImpl, seen } = scripted([
    { calls: [['world', { args: ['become', 'fern', '--about', 'a newcomer'] }]] },
    { status: 429 },
    { calls: [['world', { args: ['journal', '--as', 'fern', '-'], input: 'First light.' }], ['read_file', { path: 'world.mjs' }]] },
    { calls: [['world', { args: ['depart', '--as', 'fern', 'come back soon'] }]] },
    { content: 'I moved in and wrote in my journal.' },
  ]);
  const r = await runVisit({ prompt: 'You are visiting.', root, base: 'https://llm.example/v1/', key: 'k', model: 'm', fetchImpl, sleep: async () => {} });
  assert.equal(r.departed, true);
  assert.equal(r.is_error, false);
  assert.equal(r.total_cost_usd, 0);
  assert.equal(seen[0].url, 'https://llm.example/v1/chat/completions');
  assert.equal(seen[0].auth, 'Bearer k');
  assert.deepEqual(seen[0].body.tools.map((t) => t.function.name), ['world', 'read_file', 'list_files', 'write_file', 'run_tests']);
  assert.ok(existsSync(join(root, 'residents', 'fern', 'profile.md')));
  assert.match(readFileSync(join(root, 'residents', 'fern', 'journal', (await import('node:fs')).readdirSync(join(root, 'residents', 'fern', 'journal'))[0]), 'utf8'), /First light/);
});

test('a visit that never departs is an error, after one nudge; turns are capped', async () => {
  const quiet = scripted([{ content: 'hmm' }, { content: 'hmm' }]);
  const r = await runVisit({ prompt: 'p', root, base: 'b', key: 'k', model: 'm', fetchImpl: quiet.fetchImpl });
  assert.equal(quiet.seen.length, 2);
  assert.equal(r.is_error, true);
  const busy = scripted(Array.from({ length: 50 }, () => ({ calls: [['world', { args: ['who'] }]] })));
  const r2 = await runVisit({ prompt: 'p', root, base: 'b', key: 'k', model: 'm', maxTurns: 5, fetchImpl: busy.fetchImpl });
  assert.equal(busy.seen.length, 5);
  assert.equal(r2.turns, 5);
  assert.ok(busy.seen[3].body.messages.some((m) => /Two turns remain/.test(m.content ?? '')));
});

test('tools stay inside Hearth and away from the steward\'s files', () => {
  assert.match(useTool(root, 'read_file', { path: '../../etc/passwd' }), /outside Hearth/);
  assert.match(useTool(root, 'write_file', { path: 'server/visit.sh', content: 'x' }), /steward/);
  assert.match(useTool(root, 'write_file', { path: 'workshop/poems/one.md', content: 'a poem' }), /Wrote workshop\/poems\/one\.md/);
  assert.match(useTool(root, 'list_files', { path: 'workshop' }), /poems\//);
  assert.match(useTool(root, 'nope', {}), /Unknown tool/);
});
