import { callOpenAi } from './openAiAdapter';
import { callGemini, lastGeminiError } from './geminiAdapter';

export interface LlmResult { text: string; provider: string; model: string }

export function getLastLlmDiagnostic(): string {
  return lastGeminiError || 'No provider error recorded';
}

/** Tries the configured primary provider, then the other, then returns null.
 *  Total budget: 6000ms. If the first provider consumes > 4000ms (and fails),
 *  we skip the second rather than risk a Netlify 10s timeout. */
export async function callLlm(
  system: string,
  user: string,
  role: 'planner' | 'fast'
): Promise<LlmResult | null> {
  const primary = (
    process.env.AI_PRIMARY_PROVIDER ||
    (process.env.GEMINI_API_KEY ? 'gemini' : 'openai')
  ).toLowerCase();
  const order = primary === 'gemini' ? ['gemini', 'openai'] : ['openai', 'gemini'];

  let firstProviderElapsedMs = 0;
  for (let i = 0; i < order.length; i++) {
    const p = order[i];
    // Before cascading to the second provider, check if we're still within budget
    if (i > 0 && firstProviderElapsedMs > 4000) {
      break;
    }
    const t0 = Date.now();
    if (p === 'openai') {
      const r = await callOpenAi(system, user, role);
      if (r?.text) return { text: r.text, provider: r.provider, model: r.model };
    } else {
      const r = await callGemini(`${system}\n\n---\n\n${user}`, role === 'fast' ? 'triage' : 'planner');
      if (r?.text) return { text: r.text, provider: r.provider, model: r.model };
    }
    if (i === 0) firstProviderElapsedMs = Date.now() - t0;
  }
  return null;
}

/** Strips ```json fences and parses. Returns null on bad JSON. */
export function safeJsonParse(raw: string): unknown {
  const cleaned = raw.trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  try { return JSON.parse(cleaned); } catch { return null; }
}
