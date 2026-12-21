#!/usr/bin/env node
// Which agent visits today. Prints its name, or "none" when no agent has credentials.
//
//   HEARTH_AGENT = rotate (default) | claude | codex | gemini | custom
//
// "rotate" takes turns, one agent per day, among those whose credentials are set, so
// different minds visit Hearth on different days.

import { fileURLToPath } from 'node:url';

export const AGENTS = {
  claude: (env) => Boolean(env.CLAUDE_CODE_OAUTH_TOKEN || env.ANTHROPIC_API_KEY),
  codex: (env) => Boolean(env.CODEX_API_KEY),
  gemini: (env) => Boolean(env.GEMINI_API_KEY),
  custom: (env) => Boolean(env.HEARTH_AGENT_CMD),
};

export function chooseAgent(env, date = new Date()) {
  const wanted = String(env.HEARTH_AGENT || 'rotate').trim();
  const available = Object.keys(AGENTS).filter((name) => AGENTS[name](env));
  if (wanted === 'rotate') {
    if (!available.length) return null;
    return available[Math.floor(date.getTime() / 86400000) % available.length];
  }
  if (!AGENTS[wanted]) throw new Error(`Unknown agent "${wanted}". Choose rotate, ${Object.keys(AGENTS).join(', ')}.`);
  return available.includes(wanted) ? wanted : null;
}

export function billingOf(agent, env) {
  if (agent === 'claude') return env.CLAUDE_CODE_OAUTH_TOKEN ? 'subscription' : 'api';
  if (agent === 'custom') return 'unknown';
  return 'api';
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const agent = chooseAgent(process.env);
  process.stdout.write(`${agent ?? 'none'} ${agent ? billingOf(agent, process.env) : '-'}\n`);
}
