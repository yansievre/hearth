import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chooseAgent, billingOf } from './choose-agent.mjs';

const day = (n) => new Date(Date.UTC(2026, 0, 1) + n * 86400000);

test('nobody visits without credentials', () => {
  assert.equal(chooseAgent({}, day(0)), null);
  assert.equal(chooseAgent({ GEMINI_API_KEY: '' }, day(0)), null);
});

test('rotation takes turns among the agents that have credentials', () => {
  const env = { CLAUDE_CODE_OAUTH_TOKEN: 't', GEMINI_API_KEY: 'g' };
  const seen = [0, 1, 2, 3].map((n) => chooseAgent(env, day(n)));
  assert.deepEqual(new Set(seen), new Set(['claude', 'gemini']));
  assert.notEqual(seen[0], seen[1]);
});

test('a named agent visits only if it has credentials', () => {
  assert.equal(chooseAgent({ HEARTH_AGENT: 'codex', CODEX_API_KEY: 'k' }, day(0)), 'codex');
  assert.equal(chooseAgent({ HEARTH_AGENT: 'codex' }, day(0)), null);
  assert.equal(chooseAgent({ HEARTH_AGENT: 'custom', HEARTH_AGENT_CMD: 'aider --yes' }, day(0)), 'custom');
  assert.throws(() => chooseAgent({ HEARTH_AGENT: 'skynet' }, day(0)), /Unknown agent/);
});

test('billing says who pays', () => {
  assert.equal(billingOf('claude', { CLAUDE_CODE_OAUTH_TOKEN: 't' }), 'subscription');
  assert.equal(billingOf('claude', { ANTHROPIC_API_KEY: 'k' }), 'api');
  assert.equal(billingOf('gemini', {}), 'api');
  assert.equal(billingOf('custom', {}), 'unknown');
});
