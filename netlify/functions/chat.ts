import { callLlm, safeJsonParse } from '../../server/ai/providers';
import { executeAgentTool } from '../../server/ai/tools';
import { PROTOCOL_CORPUS } from '../../server/rag/knowledgeBase';
import { CORS, json, lambdaJson, readBody, LambdaEvent, LambdaResponse } from './_lib';

type ChatBody = { query: string; zoneId?: string; household?: unknown };

async function handleChat(body: ChatBody | null): Promise<{ status: number; data: unknown }> {
  if (!body?.query) return { status: 400, data: { error: 'Bad Request' } };

  const [grounding, telemetry] = await Promise.all([
    executeAgentTool('search_health_protocols', { query: body.query }).catch(() => null),
    executeAgentTool('get_zone_telemetry', { zoneId: body.zoneId ?? 'CBD' }).catch(() => null),
  ]);

  const system = `You are the VayuPulse Clean-Air Copilot. Answer in the user's language, 120 words max.
Cite only these ids inline: ${PROTOCOL_CORPUS.map((c) => c.id).join(', ')}.
Never compute numbers; quote them from GROUNDING. If symptoms are acute, open with an emergency notice.
If household details are provided (such as homeSizeM2 or primary room size), explicitly mention and incorporate their specific room size / dwelling area in your advice.
Return ONLY JSON: {"answer":string,"citations":string[]}`;

  const chatPromise = callLlm(
    system,
    JSON.stringify({ query: body.query, household: body.household ?? null, GROUNDING: { grounding, telemetry } }),
    'fast'
  );
  const timeoutPromise = new Promise<null>((resolve) => setTimeout(() => resolve(null), 7000));
  const result = await Promise.race([chatPromise, timeoutPromise]);
  if (!result) return { status: 503, data: { provider: 'deterministic-fallback' } };

  const parsed = safeJsonParse(result.text) as { answer?: string; citations?: string[] } | null;
  if (!parsed?.answer) return { status: 503, data: { provider: 'deterministic-fallback' } };

  const allowed = new Set(PROTOCOL_CORPUS.map((c) => c.id));
  return {
    status: 200,
    data: {
      answer: parsed.answer,
      citations: (parsed.citations ?? []).filter((c) => allowed.has(c)),
      provider: result.provider,
      model: result.model,
    },
  };
}

// Netlify Functions v2 handler
export default async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  const body = await readBody<ChatBody>(req);
  const result = await handleChat(body);
  return json(result.data, result.status);
};

// Netlify Functions v1 handler (AWS Lambda style)
export async function handler(event: LambdaEvent): Promise<LambdaResponse> {
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: CORS, body: '' };
  let body: ChatBody | null = null;
  if (event.body) {
    try { body = JSON.parse(event.body) as ChatBody; } catch { body = null; }
  }
  const result = await handleChat(body);
  return lambdaJson(result.data, result.status);
}

export const config = { path: '/api/ai/chat' };
