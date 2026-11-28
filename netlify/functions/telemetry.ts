import { createTelemetrySource } from '../../server/telemetry/factory';
import { DEFAULT_SIMULATED_WEATHER, SimulatedSource } from '../../src/lib/telemetrySource';
import { CORS, json } from './_lib';

const telemetrySource = createTelemetrySource();

export default async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (req.method !== 'GET') return json({ error: 'Method Not Allowed' }, 405);

  try {
    const sectors = await telemetrySource.fetchAllSectors();
    return json({ source: telemetrySource.name, sectors });
  } catch {
    const fallback = new SimulatedSource(
      `Live feed fallback (${DEFAULT_SIMULATED_WEATHER.groundTempC}°C ground temp)`
    );
    const sectors = await fallback.fetchAllSectors();
    return json({ source: fallback.name, sectors });
  }
};

export const config = { path: '/api/ai/telemetry' };
