import { defaultOrchestrator, generateHeuristicPlan } from '../../server/ai/orchestrator';
import type { PlanRequest } from '../../server/ai/orchestrator';
import { CORS, json, readBody } from './_lib';

export default async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Method Not Allowed' }, 405);

  const body = await readBody<PlanRequest>(req);
  if (!body?.persona || !body?.zoneId) {
    return json({ error: 'Bad Request', message: 'Missing required fields: persona, zoneId.' }, 400);
  }

  try {
    const planPromise = defaultOrchestrator.planRoutine(body);
    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('PLAN_TIMEOUT')), 7500)
    );
    const plan = await Promise.race([planPromise, timeoutPromise]);
    return json(plan);
  } catch {
    const fallback = generateHeuristicPlan(body, [], 'FALLBACK_HEURISTIC', 1, [
      { role: 'system', action: 'timeout_fallback', content: 'Execution bounded by serverless budget.' },
    ]);
    return json(fallback);
  }
};

export const config = { path: '/api/ai/plan' };
