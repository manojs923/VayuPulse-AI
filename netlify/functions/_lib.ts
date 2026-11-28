export const CORS = {
  'Access-Control-Allow-Origin': process.env.ALLOWED_ORIGINS || 'https://vayupulseai.netlify.app',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Content-Type': 'application/json',
};

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: CORS });

export async function readBody<T>(req: Request, maxBytes = 15_000): Promise<T | null> {
  const raw = await req.text();
  if (raw.length > maxBytes) return null;
  try { return JSON.parse(raw) as T; } catch { return null; }
}

export interface LambdaEvent {
  httpMethod: string;
  path?: string;
  body: string | null;
  headers?: Record<string, string | undefined>;
}

export interface LambdaResponse {
  statusCode: number;
  headers: Record<string, string>;
  body: string;
}

export const lambdaJson = (body: unknown, statusCode = 200): LambdaResponse => ({
  statusCode,
  headers: CORS,
  body: JSON.stringify(body),
});
