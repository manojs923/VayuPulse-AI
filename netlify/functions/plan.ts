import { defaultOrchestrator } from '../../server/ai/orchestrator';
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
    const plan = await defaultOrchestrator.planRoutine(body);
    return json(plan);
  } catch {
    return json({ error: 'Internal Server Error' }, 500);
  }
};

export const config = { path: '/api/ai/plan' };
