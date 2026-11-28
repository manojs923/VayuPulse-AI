import { defaultOrchestrator, generateHeuristicPlan } from '../../server/ai/orchestrator';
import type { PlanRequest } from '../../server/ai/orchestrator';
import { CORS, json, lambdaJson, readBody, LambdaEvent, LambdaResponse } from './_lib';

async function handlePlan(body: PlanRequest | null): Promise<{ status: number; data: unknown }> {
  if (!body?.persona || !body?.zoneId) {
    return {
      status: 400,
      data: { error: 'Bad Request', message: 'Missing required fields: persona, zoneId.' },
    };
  }

  try {
    const planPromise = defaultOrchestrator.planRoutine(body);
    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('PLAN_TIMEOUT')), 7500)
    );
    const plan = await Promise.race([planPromise, timeoutPromise]);
    return { status: 200, data: plan };
  } catch {
    const fallback = generateHeuristicPlan(body, [], 'FALLBACK_HEURISTIC', 1, [
      { role: 'system', action: 'timeout_fallback', content: 'Execution bounded by serverless budget.' },
    ]);
    return { status: 200, data: fallback };
  }
}

// Netlify Functions v2 handler
export default async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Method Not Allowed' }, 405);

  const body = await readBody<PlanRequest>(req);
  const result = await handlePlan(body);
  return json(result.data, result.status);
};

// Netlify Functions v1 handler (AWS Lambda style)
export async function handler(event: LambdaEvent): Promise<LambdaResponse> {
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: CORS, body: '' };
  if (event.httpMethod !== 'POST') return lambdaJson({ error: 'Method Not Allowed' }, 405);

  let body: PlanRequest | null = null;
  if (event.body) {
    try {
      body = JSON.parse(event.body) as PlanRequest;
    } catch {
      body = null;
    }
  }
  const result = await handlePlan(body);
  return lambdaJson(result.data, result.status);
}

export const config = { path: '/api/ai/plan' };
