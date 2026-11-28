import { createTelemetrySource } from '../../server/telemetry/factory';
import { DEFAULT_SIMULATED_WEATHER, SimulatedSource } from '../../src/lib/telemetrySource';
import { CORS, json, lambdaJson, LambdaEvent, LambdaResponse } from './_lib';

const telemetrySource = createTelemetrySource();

async function handleTelemetry(): Promise<{ status: number; data: unknown }> {
  try {
    const sectors = await telemetrySource.fetchAllSectors();
    return { status: 200, data: { source: telemetrySource.name, sectors } };
  } catch {
    const fallback = new SimulatedSource(
      `Live feed fallback (${DEFAULT_SIMULATED_WEATHER.groundTempC}°C ground temp)`
    );
    const sectors = await fallback.fetchAllSectors();
    return { status: 200, data: { source: fallback.name, sectors } };
  }
}

// Netlify Functions v2 handler
export default async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (req.method !== 'GET') return json({ error: 'Method Not Allowed' }, 405);
  const result = await handleTelemetry();
  return json(result.data, result.status);
};

// Netlify Functions v1 handler (AWS Lambda style)
export async function handler(event: LambdaEvent): Promise<LambdaResponse> {
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: CORS, body: '' };
  if (event.httpMethod !== 'GET') return lambdaJson({ error: 'Method Not Allowed' }, 405);
  const result = await handleTelemetry();
  return lambdaJson(result.data, result.status);
}

export const config = { path: '/api/ai/telemetry' };
