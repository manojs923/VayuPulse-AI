import { callOpenAi } from './openAiAdapter';
import { callGemini } from './geminiAdapter';

export interface LlmResult { text: string; provider: string; model: string }

/** Tries the configured primary provider, then the other, then returns null. */
export async function callLlm(
  system: string,
  user: string,
  role: 'planner' | 'fast'
): Promise<LlmResult | null> {
  const primary = (process.env.AI_PRIMARY_PROVIDER || 'openai').toLowerCase();
  const order = primary === 'gemini' ? ['gemini', 'openai'] : ['openai', 'gemini'];

  for (const p of order) {
    if (p === 'openai') {
      const r = await callOpenAi(system, user, role);
      if (r?.text) return { text: r.text, provider: r.provider, model: r.model };
    } else {
      const r = await callGemini(`${system}\n\n---\n\n${user}`, role === 'fast' ? 'triage' : 'planner');
      if (r?.text) return { text: r.text, provider: r.provider, model: r.model };
    }
  }
  return null;
}

/** Strips ```json fences and parses. Returns null on bad JSON. */
export function safeJsonParse(raw: string): unknown {
  const cleaned = raw.trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  try { return JSON.parse(cleaned); } catch { return null; }
}
