import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../../server/ai/providers', async () => {
  const actual = await vi.importActual<typeof import('../../server/ai/providers')>('../../server/ai/providers');
  return { ...actual, callLlm: vi.fn() };
});

import { callLlm } from '../../server/ai/providers';
import { defaultOrchestrator } from '../../server/ai/orchestrator';

const validPlan = {
  riskSummary: 'Inversion active.',
  hourlyRoutine: [
    { hour: 7, timeLabel: '07:00', exposureRisk: 'SEVERE', activityRecommendation: 'Stay in.', ventilationStatus: 'SEALED', maskingRequired: true },
  ],
  physiologicalImpact: 'Reactive airways.',
  cleanRouteAdvice: 'Take the metro.',
  iaqActionPlan: 'Run a CR box.',
  citations: ['[WHO-PM25-24H]'],
  confidence: 0.9,
  confidenceRationale: 'Grounded.',
};

describe('orchestrator LLM path', () => {
  beforeEach(() => vi.mocked(callLlm).mockReset());

  it('returns the provider that produced the draft', async () => {
    vi.mocked(callLlm)
      .mockResolvedValueOnce({ text: JSON.stringify(validPlan), provider: 'openai', model: 'gpt-6.1-sol' })
      .mockResolvedValueOnce({ text: JSON.stringify({ verdict: 'PASS', issues: [] }), provider: 'openai', model: 'gpt-6-luna' });

    const plan = await defaultOrchestrator.planRoutine({ persona: 'ASTHMATIC_CHILD', zoneId: 'RES' });
    expect(plan.modelTelemetry.provider).toBe('openai');
    expect(plan.modelTelemetry.criticVerdict).toBe('PASSED');
  });

  it('falls back to the heuristic when every provider returns null', async () => {
    vi.mocked(callLlm).mockResolvedValue(null);
    const plan = await defaultOrchestrator.planRoutine({ persona: 'NEWBORN_INFANT', zoneId: 'RES' });
    expect(plan.modelTelemetry.provider).toBe('deterministic-heuristic');
    expect(plan.modelTelemetry.criticVerdict).toBe('FALLBACK_HEURISTIC');
    expect(plan.hourlyRoutine.every((h) => !h.maskingRequired)).toBe(true);
  });
});
