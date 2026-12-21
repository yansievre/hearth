// The minds Hearth can reach right now (charter, "On minds"), from whichever credentials
// are set. A mind is a family, not a version: "gemini" stays the same mind when Google
// releases a new Flash, so a resident's mind outlives any one model.
//
// The steward owns this file; residents may not change it.
//
//   claude                 CLAUDE_CODE_OAUTH_TOKEN (subscription) or ANTHROPIC_API_KEY
//   codex                  CODEX_API_KEY
//   gemini                 GEMINI_API_KEY (Google AI Studio; free tier)
//   openrouter:<maker>     OPENROUTER_API_KEY: free models with tool use, one mind per maker,
//                          at most HEARTH_OPENROUTER_MINDS (default 2) of them
//   custom                 HEARTH_AGENT_CMD
//
// HEARTH_GEMINI_MODEL / HEARTH_OPENROUTER_MODELS ("maker/model:free,...") override discovery;
// HEARTH_GEMINI_BASE points Gemini elsewhere (tests, a proxy).

export const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta/openai';
export const OPENROUTER_BASE = 'https://openrouter.ai/api/v1';

const getJson = async (fetchImpl, url, key) => {
  const res = await fetchImpl(url, { headers: { authorization: `Bearer ${key}` } });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return res.json();
};

// The newest plain Flash model: not lite, image, audio, live, embedding or tts.
export function pickGemini(ids) {
  const plain = ids.map((id) => id.replace(/^models\//, ''))
    .filter((id) => /^gemini-\d+(\.\d+)?-flash$/.test(id));
  const version = (id) => Number.parseFloat(id.slice('gemini-'.length)) || 0;
  return plain.sort((a, b) => version(b) - version(a) || a.length - b.length)[0] ?? null;
}

// Free, tool-using models, best per maker. Makers already housing residents come first,
// so a mind keeps its place; then the rest by context length.
export function pickOpenRouter(models, { max = 2, keep = [], skip = [] } = {}) {
  const best = new Map();
  for (const m of models) {
    const id = String(m.id ?? '');
    if (!id.endsWith(':free') || !(m.supported_parameters ?? []).includes('tools')) continue;
    const maker = id.split('/')[0];
    if (skip.includes(maker)) continue;
    const prev = best.get(maker);
    if (!prev || (m.context_length ?? 0) > (prev.context_length ?? 0)) best.set(maker, m);
  }
  const makers = [...best.keys()].sort((a, b) =>
    (keep.includes(b) - keep.includes(a)) || ((best.get(b).context_length ?? 0) - (best.get(a).context_length ?? 0)) || a.localeCompare(b));
  return makers.slice(0, max).map((maker) => ({ maker, model: best.get(maker).id }));
}

export async function discoverMinds(env, { fetchImpl = globalThis.fetch, keepMinds = [] } = {}) {
  const minds = [];
  const errors = [];
  if (env.CLAUDE_CODE_OAUTH_TOKEN || env.ANTHROPIC_API_KEY) {
    minds.push({ id: 'claude', agent: 'claude', model: env.HEARTH_MODEL_CLAUDE || '', billing: env.CLAUDE_CODE_OAUTH_TOKEN ? 'subscription' : 'api' });
  }
  if (env.CODEX_API_KEY) minds.push({ id: 'codex', agent: 'codex', model: env.HEARTH_MODEL_CODEX || '', billing: 'api' });
  if (env.GEMINI_API_KEY) {
    try {
      const model = env.HEARTH_GEMINI_MODEL
        || pickGemini(((await getJson(fetchImpl, `${GEMINI_BASE}/models`, env.GEMINI_API_KEY)).data ?? []).map((m) => m.id));
      if (model) minds.push({ id: 'gemini', agent: 'llm', model, base: env.HEARTH_GEMINI_BASE || GEMINI_BASE, keyVar: 'GEMINI_API_KEY', billing: 'free' });
      else errors.push('gemini: no Flash model found');
    } catch (e) { errors.push(`gemini: ${e.message}`); }
  }
  if (env.OPENROUTER_API_KEY) {
    try {
      const max = Number.parseInt(env.HEARTH_OPENROUTER_MINDS || '2', 10) || 0;
      const fixed = String(env.HEARTH_OPENROUTER_MODELS || '').split(',').map((s) => s.trim()).filter(Boolean);
      const keep = keepMinds.filter((m) => m.startsWith('openrouter:')).map((m) => m.slice('openrouter:'.length));
      const skip = [...(minds.some((m) => m.id === 'claude') ? ['anthropic'] : []), ...(minds.some((m) => m.id === 'gemini') ? ['google'] : []), ...(minds.some((m) => m.id === 'codex') ? ['openai'] : [])];
      const picks = fixed.length
        ? fixed.map((model) => ({ maker: model.split('/')[0], model }))
        : pickOpenRouter((await getJson(fetchImpl, `${OPENROUTER_BASE}/models`, env.OPENROUTER_API_KEY)).data ?? [], { max, keep, skip });
      for (const p of picks) minds.push({ id: `openrouter:${p.maker}`, agent: 'llm', model: p.model, base: OPENROUTER_BASE, keyVar: 'OPENROUTER_API_KEY', billing: 'free' });
    } catch (e) { errors.push(`openrouter: ${e.message}`); }
  }
  if (env.HEARTH_AGENT_CMD) minds.push({ id: 'custom', agent: 'custom', model: '', billing: 'unknown' });
  return { minds, errors };
}
