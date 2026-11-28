import { CORS, json, lambdaJson, LambdaEvent, LambdaResponse } from './_lib';

function getDiag() {
  const geminiKey = process.env.GEMINI_API_KEY?.trim() ?? '';
  const openaiKey = process.env.OPENAI_API_KEY?.trim() ?? '';
  return {
    ok: true,
    hasGeminiKey: geminiKey.length > 0,
    geminiKeyLength: geminiKey.length,
    geminiKeyPrefix: geminiKey ? geminiKey.slice(0, 6) + '...' : '(none)',
    hasOpenAiKey: openaiKey.length > 0,
    geminiModel: process.env.GEMINI_MODEL || 'default: gemini-flash-lite-latest',
    primaryProvider: process.env.AI_PRIMARY_PROVIDER || 'default: gemini',
    telemetrySource: process.env.TELEMETRY_SOURCE || 'simulated',
    timestamp: Date.now(),
  };
}

export default async () => json(getDiag());

export async function handler(_event: LambdaEvent): Promise<LambdaResponse> {
  return lambdaJson(getDiag());
}

export const config = { path: '/api/ping' };
