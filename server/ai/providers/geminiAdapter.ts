/**
 * @file geminiAdapter.ts
 * @description Google Gemini 3.5 Flash-Lite provider adapter.
 * 
 * Rules:
 * - Strictly OMIT temperature, top_p, top_k, and prefilled model turns (removed/deprecated for this family).
 * - Use thinking level 'medium' or 'high' for Planner and Safety Critic calls.
 * - Use 'minimal' only for fast triage/classification.
 * - Graceful fallthrough on model not found or deprecation.
 */

export interface GeminiRequestConfig {
  model: string;
  thinkingLevel: 'minimal' | 'medium' | 'high';
  systemInstruction?: string;
}

/**
 * Builds Gemini request configuration ensuring strict compliance with Gemini 3.5 Flash-Lite rules.
 * NEVER includes temperature, top_p, or top_k.
 */
export function buildGeminiRequestConfig(
  purpose: 'planner' | 'critic' | 'triage',
  modelOverride?: string
): GeminiRequestConfig {
  const model = modelOverride || process.env.GEMINI_MODEL || 'gemini-flash-lite-latest';

  // Strict thinking level rules: Planner and Critic require medium or high
  const thinkingLevel: 'minimal' | 'medium' | 'high' =
    purpose === 'triage' ? 'minimal' : 'medium';

  const systemInstruction =
    purpose === 'critic'
      ? 'You are the VayuPulse Safety Critic. Verify all protocol citations and check that vulnerable personas receive protective advice.'
      : 'You are the VayuPulse Clean-Air Planner. Ground recommendations in tools and verified protocols. Never compute numbers directly.';

  return {
    model,
    thinkingLevel,
    systemInstruction,
  };
}

export interface GeminiGenerationResult {
  text: string;
  provider: 'gemini';
  model: string;
  tokensUsed?: number;
}

export let lastGeminiError = '';

/**
 * Calls Gemini with fallback protection. In test or key-less environments,
 * falls through gracefully.
 */
export async function callGemini(
  prompt: string,
  purpose: 'planner' | 'critic' | 'triage' = 'planner'
): Promise<GeminiGenerationResult | null> {
  lastGeminiError = '';
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    lastGeminiError = 'GEMINI_API_KEY is missing from process.env';
    return null; // Graceful offline/test degradation
  }

  const config = buildGeminiRequestConfig(purpose);
  const modelName = config.model.replace(/^models\//, '');
  const timeoutMs = purpose === 'planner' ? 3200 : 1800;

  // Transient retry loop (503/429) bounded by Netlify execution budget
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${apiKey}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            responseMimeType: 'application/json',
          },
          systemInstruction: {
            parts: [{ text: config.systemInstruction }],
          },
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (!res.ok) {
        const errText = await res.text();
        lastGeminiError = `HTTP ${res.status}: ${errText.slice(0, 150)}`;
        const transient =
          res.status === 503 ||
          res.status === 429 ||
          /high demand|UNAVAILABLE|overloaded/i.test(errText);
        if (transient && attempt < 2 && purpose === 'planner') {
          await new Promise((r) => setTimeout(r, 300));
          continue;
        }
        // eslint-disable-next-line no-console
        console.warn(`[Gemini Adapter] HTTP ${res.status}: ${errText.slice(0, 200)}`);
        return null;
      }

      const data = (await res.json()) as {
        candidates?: Array<{
          content?: {
            parts?: Array<{ text?: string }>;
          };
        }>;
      };

      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) {
        lastGeminiError = 'Empty response parts from Gemini candidates';
        return null;
      }

      return {
        text,
        provider: 'gemini',
        model: modelName,
      };
    } catch (err) {
      lastGeminiError = `Fetch error: ${err instanceof Error ? err.message : String(err)}`;
      const isTimeout =
        (err instanceof Error && (err.name === 'AbortError' || err.name === 'TimeoutError')) ||
        /timeout|aborted/i.test(String(err));
      if (!isTimeout && attempt < 2 && purpose === 'planner') {
        await new Promise((r) => setTimeout(r, 300));
        continue;
      }
      // eslint-disable-next-line no-console
      console.warn(
        `[Gemini Adapter] Connection error: ${err instanceof Error ? err.message : String(err)}`
      );
      return null;
    }
  }

  return null;
}
