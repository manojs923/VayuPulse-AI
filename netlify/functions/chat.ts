import { callLlm, safeJsonParse } from '../../server/ai/providers';
import { executeAgentTool } from '../../server/ai/tools';
import { PROTOCOL_CORPUS } from '../../server/rag/knowledgeBase';
import { CORS, json, readBody } from './_lib';

export default async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  const body = await readBody<{ query: string; zoneId?: string; household?: unknown }>(req);
  if (!body?.query) return json({ error: 'Bad Request' }, 400);

  const grounding = await executeAgentTool('search_health_protocols', { query: body.query })
    .catch(() => null);
  const telemetry = await executeAgentTool('get_zone_telemetry', { zoneId: body.zoneId ?? 'CBD' })
    .catch(() => null);

  const system = `You are the VayuPulse Clean-Air Copilot. Answer in the user's language, 120 words max.
Cite only these ids inline: ${PROTOCOL_CORPUS.map((c) => c.id).join(', ')}.
Never compute numbers; quote them from GROUNDING. If symptoms are acute, open with an emergency notice.
If household details are provided (such as homeSizeM2 or primary room size), explicitly mention and incorporate their specific room size / dwelling area in your advice.
Return ONLY JSON: {"answer":string,"citations":string[]}`;

  const chatPromise = callLlm(
    system,
    JSON.stringify({
      query: body.query,
      household: body.household ?? null,
      GROUNDING: { grounding, telemetry },
    }),
    'fast'
  );
  const timeoutPromise = new Promise<null>((resolve) => setTimeout(() => resolve(null), 7000));
  const result = await Promise.race([chatPromise, timeoutPromise]);
  if (!result) return json({ provider: 'deterministic-fallback' }, 503);

  const parsed = safeJsonParse(result.text) as { answer?: string; citations?: string[] } | null;
  if (!parsed?.answer) return json({ provider: 'deterministic-fallback' }, 503);

  const allowed = new Set(PROTOCOL_CORPUS.map((c) => c.id));
  return json({
    answer: parsed.answer,
    citations: (parsed.citations ?? []).filter((c) => allowed.has(c)),
    provider: result.provider,
    model: result.model,
  });
};

export const config = { path: '/api/ai/chat' };
