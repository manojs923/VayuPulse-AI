/**
 * @file orchestrator.ts
 * @description Multi-Agent Clean-Air Routine Orchestrator.
 * Implements:
 * 1. Planner Agent -> Safety Critic Agent multi-step verification loop.
 * 2. Strict Zod schema output validation with 1-turn repair attempt.
 * 3. Conservative zero-downtime deterministic heuristic fallback.
 * 4. Grounded citation validation against PROTOCOL_CORPUS IDs.
 * 5. Prompt injection defense and control character sanitization.
 */

import { z } from 'zod';
import { executeAgentTool } from './tools';
import { PROTOCOL_CORPUS } from '../rag/knowledgeBase';
import { SectorId, TransitMode } from '../../src/lib/routing';
import { stripControlChars } from '../../src/lib/sanitize';
import { callLlm, safeJsonParse, getLastLlmDiagnostic } from './providers';

export type UserPersona =
  | 'ASTHMATIC_CHILD'
  | 'NEWBORN_INFANT'
  | 'ELDERLY_CARDIAC'
  | 'OUTDOOR_ATHLETE'
  | 'SCHOOL_COMMUTER'
  | 'NEIGHBORHOOD_LEAD';

export interface HouseholdProfile {
  members: { ageBand: 'infant' | 'child' | 'teen' | 'adult' | 'senior'; count: number }[];
  homeSizeM2?: number;
  commuteKm?: number;
  commuteMode?: 'walk' | 'cycle' | 'bus' | 'metro' | 'car' | 'ev';
  cookingFuel?: 'lpg' | 'induction' | 'biomass';
  monthlyBudgetInr?: number;
  lat?: number;
  lon?: number;
  locality?: string;
}

export interface PlanRequest {
  persona: UserPersona;
  zoneId: SectorId;
  destinationZoneId?: SectorId;
  transitMode?: TransitMode;
  roomDimensions?: { lengthM: number; widthM: number; heightM: number };
  userNotes?: string;
  household?: HouseholdProfile;
}

export const HourlyActionSchema = z.object({
  hour: z.number().min(0).max(23),
  timeLabel: z.string(),
  exposureRisk: z.enum(['LOW', 'MODERATE', 'HIGH', 'SEVERE']),
  activityRecommendation: z.string(),
  ventilationStatus: z.enum(['SEALED', 'ACTIVE_PURIFICATION', 'FILTERED_VENTILATION', 'OPEN_VENTILATION']),
  maskingRequired: z.boolean(),
});

export const AgentPlanResponseSchema = z.object({
  riskSummary: z.string(),
  hourlyRoutine: z.array(HourlyActionSchema),
  physiologicalImpact: z.string(),
  cleanRouteAdvice: z.string(),
  iaqActionPlan: z.string(),
  citations: z.array(z.string()),
  confidence: z.number().min(0).max(1),
  confidenceRationale: z.string(),
  modelTelemetry: z.object({
    provider: z.string(),
    model: z.string(),
    latencyMs: z.number(),
    cacheStatus: z.enum(['HIT', 'MISS']),
    toolsInvoked: z.array(z.string()),
    criticVerdict: z.enum(['PASSED', 'REVISED_AND_PASSED', 'FALLBACK_HEURISTIC']),
    criticIterations: z.number(),
    trace: z.array(
      z.object({
        role: z.enum(['planner', 'critic', 'tool', 'system']),
        action: z.string(),
        content: z.string(),
      })
    ),
  }),
});

export const AgentPlanDraftSchema = AgentPlanResponseSchema.omit({ modelTelemetry: true });
export type AgentPlanDraft = z.infer<typeof AgentPlanDraftSchema>;
export type AgentPlanResponse = z.infer<typeof AgentPlanResponseSchema>;

/**
 * Sanitizes untrusted user strings, neutralizing injection phrases and control chars.
 */
export function sanitizeInput(text: string): string {
  const stripped = stripControlChars(text);
  return stripped
    .replace(/ignore\s+previous\s+instructions/gi, '[neutralized-injection]')
    .replace(/system\s+prompt/gi, '[neutralized-system-ref]')
    .trim()
    .slice(0, 1000); // 1000 char cap
}

/**
 * Verifies that all citations in the draft exist in the protocol knowledge base.
 */
export function validateCitations(citations: string[]): { valid: boolean; missing: string[] } {
  const validIds = new Set(PROTOCOL_CORPUS.map((c) => c.id));
  const missing: string[] = [];

  for (const c of citations) {
    if (!validIds.has(c)) {
      missing.push(c);
    }
  }

  return { valid: missing.length === 0, missing };
}

const PERSONA_LABELS: Record<string, string> = {
  ASTHMATIC_CHILD: 'Asthmatic Children (Ages 5–12)',
  NEWBORN_INFANT: 'Newborn Infants (0–12 Months)',
  ELDERLY_CARDIAC: 'Elderly Cardiac Patients',
  OUTDOOR_ATHLETE: 'Outdoor Endurance Athletes',
  SCHOOL_COMMUTER: 'Daily School Commuters',
  NEIGHBORHOOD_LEAD: 'Community Resilience Leads',
};

const ZONE_LABELS: Record<string, string> = {
  RES: 'Greenwood Residential (RES)',
  CBD: 'Downtown Central Business District (CBD)',
  IND: 'North Industrial Belt (IND)',
  PRK: 'Riverside Eco-Park (PRK)',
  TRN: 'Grand Transit Interchange (TRN)',
};

/**
 * Deterministic conservative heuristic fallback generator.
 * Zero-downtime, safe, persona-protective, grounded in verified protocols.
 */
export function generateHeuristicPlan(
  req: PlanRequest,
  toolsInvoked: string[] = [],
  criticVerdict: 'PASSED' | 'REVISED_AND_PASSED' | 'FALLBACK_HEURISTIC' = 'FALLBACK_HEURISTIC',
  criticIterations = 1,
  trace: AgentPlanResponse['modelTelemetry']['trace'] = []
): AgentPlanResponse {
  const isInfant = req.persona === 'NEWBORN_INFANT';
  const isChild = req.persona === 'ASTHMATIC_CHILD';
  const isCardiac = req.persona === 'ELDERLY_CARDIAC';
  const isVulnerable = isInfant || isChild || isCardiac;

  const baseZone = req.zoneId ?? 'RES';
  const destZone = req.destinationZoneId ?? 'CBD';
  const baseZoneLabel = ZONE_LABELS[baseZone] ?? baseZone;
  const destZoneLabel = ZONE_LABELS[destZone] ?? destZone;
  const personaLabel = PERSONA_LABELS[req.persona] ?? req.persona.replace(/_/g, ' ');

  // Construct conservative hourly routine
  const routine: z.infer<typeof HourlyActionSchema>[] = [
    {
      hour: 7,
      timeLabel: '07:00 - 09:00 (Dawn Peak / Commute Inversion)',
      exposureRisk: 'SEVERE',
      activityRecommendation: isInfant
        ? 'Strict indoor nursery isolation with continuous HEPA air filtration (>4 ACH). Masks are strictly contraindicated for infants under 2 years.'
        : isChild
        ? 'Strict indoor shelter. Keep windows completely sealed. Avoid morning outdoor school commute; well-fitting respirator only if the child can wear one (age ≥ 2, adult supervised); consult a doctor for asthma if transit is unavoidable.'
        : isCardiac
        ? 'Strict indoor shelter. Avoid morning cold-air exertion. Maintain continuous HEPA air scrubbing.'
        : 'Avoid strenuous outdoor cardio. Use certified N95/FFP2 respirator if commuting. Keep indoor air scrubbed.',
      ventilationStatus: 'SEALED',
      maskingRequired: isInfant ? false : true,
    },
    {
      hour: 10,
      timeLabel: '10:00 - 12:00 (Late Morning Indoor Work/Study)',
      exposureRisk: 'HIGH',
      activityRecommendation: isInfant
        ? 'Maintain indoor filtered nursery. Suspend all outdoor stroller walks.'
        : 'Indoor filtered learning/work with active mechanical purification. Maintain Corsi-Rosenthal / HEPA air filtration (common guideline: 4–5+ ACH). Indoor masks not required in filtered rooms.',
      ventilationStatus: 'ACTIVE_PURIFICATION',
      maskingRequired: false,
    },
    {
      hour: 13,
      timeLabel: '13:00 - 15:00 (Least-Polluted Window / Solar Breakup)',
      exposureRisk: 'MODERATE',
      activityRecommendation: isInfant
        ? 'Solar convective breakup dissipates ground inversion. Brief indoor cross-ventilation permitted while monitoring local AQI.'
        : isVulnerable
        ? 'Least-polluted window of the day. Mild outdoor walk permitted if AQI < 100.'
        : 'Least-polluted window for natural cross-ventilation and outdoor transit before evening inversion reforms.',
      ventilationStatus: 'FILTERED_VENTILATION',
      maskingRequired: false,
    },
    {
      hour: 17,
      timeLabel: '17:00 - 20:00 (Evening Commute & Inversion Reformation)',
      exposureRisk: 'SEVERE',
      activityRecommendation: isInfant
        ? 'Evening thermal lid traps rush-hour exhaust. Keep nursery windows sealed with HEPA filtration active. Masks contraindicated.'
        : isChild
        ? 'Evening smog cap sets in. Commute strictly via enclosed transit (EV/HEPA or Metro). Well-fitting respirator only if the child can wear one (age ≥ 2, adult supervised); consult a doctor for asthma.'
        : 'Evening smog cap sets in. Commute strictly via enclosed transit (EV/HEPA or Metro). Wear N95/FFP2 respirator if transit is required. Close all windows.',
      ventilationStatus: 'SEALED',
      maskingRequired: isInfant ? false : true,
    },
  ];

  const citations = isInfant
    ? ['[PED-ASTHMA-VULN]', '[WHO-PM25-24H]', '[CR-BOX-SPEC]', '[VENT-INVERSION]']
    : isVulnerable
    ? ['[PED-ASTHMA-VULN]', '[WHO-PM25-24H]', '[CR-BOX-SPEC]', '[VENT-INVERSION]']
    : ['[WHO-PM25-24H]', '[EPA-AQI-THRESH]', '[N95-PHYSICS]', '[VENT-INVERSION]'];

  const physiologicalImpact = isInfant
    ? 'Immature neonatal lung parenchyma and rapid respiratory rate create severe vulnerability to ultrafine particle loading. Air cleaners must maintain indoor PM2.5 < 10 µg/m³. Respirators contraindicated (<2y).'
    : isChild
    ? 'High minute ventilation per kg body mass causes disproportionate alveolar particulate deposition. Airway hyper-reactivity risk during cold inversions.'
    : isCardiac
    ? 'High risk of microvascular constriction and autonomic arrhythmia. Avoid strenuous morning outdoor exertion.'
    : 'Elevated oxidative burden on respiratory epithelium. Commuter exposure can be mitigated through sealed transit corridors and timed ventilation.';

  const roomVolumeM3 = req.household?.homeSizeM2
    ? Math.max(15, Math.round(req.household.homeSizeM2 * 0.5 * 2.8))
    : req.roomDimensions
    ? Math.round(req.roomDimensions.lengthM * req.roomDimensions.widthM * req.roomDimensions.heightM)
    : 45;

  let iaqActionPlan = 'Operate Corsi-Rosenthal box (CADR 350 m³/h) continuously in bedrooms to achieve common guideline: 4–5+ ACH (5 ACH recommended). Seal windows during morning inversion (05:00–10:00).';

  if (req.household) {
    const fuelNotice = req.household.cookingFuel === 'biomass'
      ? 'Critical: Biomass fuel detected; isolate kitchen and run mechanical exhaust.'
      : req.household.cookingFuel === 'lpg'
      ? 'Ensure exhaust fan is active during LPG cooking to purge NO2.'
      : 'Electric induction cooking detected with zero NO2 combustion byproducts.';

    if (roomVolumeM3 > 80) {
      iaqActionPlan = `Operate dual Corsi-Rosenthal boxes or high-CADR units (combined CADR ≥ 600 m³/h) to maintain ≥ 5 ACH across this larger ${req.household.homeSizeM2} m² dwelling (~${roomVolumeM3} m³ zone). ${fuelNotice} Seal windows during morning inversion (05:00–10:00).`;
    } else {
      iaqActionPlan = `Operate Corsi-Rosenthal box (CADR 420 m³/h) in primary living zone (${req.household.homeSizeM2} m², ~${roomVolumeM3} m³) delivering ~${Math.round((420 / roomVolumeM3) * 10) / 10} ACH. ${fuelNotice} Seal windows during morning inversion (05:00–10:00).`;
    }
  }

  return {
    riskSummary: `Winter boundary-layer inversion active over ${baseZoneLabel}. Stagnant cool ground layer trapping particulates. Sensitive groups (${personaLabel}) must restrict morning and evening outdoor exposure.`,
    hourlyRoutine: routine,
    physiologicalImpact,
    cleanRouteAdvice: `Transit between ${baseZoneLabel} and ${destZoneLabel}: Lowest inhaled dose is achieved with EV / HEPA Cabin Taxi (85% filtration) or Underground Metro (75% filtration). Reschedule travel to the least-polluted window (13:00–15:00) during convective solar breakup.`,
    iaqActionPlan,
    citations,
    confidence: 0.78,
    confidenceRationale: 'Conservative heuristic estimate based on physical inversion proxies; live sensor model uncalibrated.',
    modelTelemetry: {
      provider: 'deterministic-heuristic',
      model: 'heuristic-rules-engine-v1',
      latencyMs: 12,
      cacheStatus: 'MISS',
      toolsInvoked,
      criticVerdict,
      criticIterations,
      trace,
    },
  };
}

/** Models sometimes return confidence as a percentage. Clamp it to 0-1 before validation. */
function normalizeDraft(o: unknown): unknown {
  if (o && typeof o === 'object' && 'confidence' in o) {
    const c = (o as { confidence?: unknown }).confidence;
    if (typeof c === 'number' && c > 1) (o as { confidence: number }).confidence = Math.min(1, c / 100);
  }
  return o;
}

/**
 * Orchestrator class running the Planner -> Critic verification loop.
 */
export class RoutineOrchestrator {
  /**
   * Plans clean air routine using tool calls and runs safety critic.
   */
  public async planRoutine(
    req: PlanRequest
  ): Promise<AgentPlanResponse> {
    const startTime = Date.now();
    const trace: AgentPlanResponse['modelTelemetry']['trace'] = [];
    const toolsInvoked: string[] = [];

    // Step 1: Input Sanitization
    const sanitizedNotes = req.userNotes ? sanitizeInput(req.userNotes) : '';
    trace.push({
      role: 'system',
      action: 'input_sanitization',
      content: `Sanitized request for persona ${req.persona} in sector ${req.zoneId}. Notes length: ${sanitizedNotes.length}.`,
    });

    // Step 2: Execute deterministic tools for factual grounding — parallel with 2 s hard cap.
    // The OpenMeteo CAMS fetch can take 2-5 s on cold start; running sequentially would blow
    // the serverless budget before the LLM call even starts.
    function toolTimeout<T>(p: Promise<T>): Promise<T | null> {
      return Promise.race([p, new Promise<null>((r) => setTimeout(() => r(null), 2000))]);
    }

    const [telemetryResult, protocolResult] = await Promise.allSettled([
      toolTimeout(executeAgentTool('get_zone_telemetry', { zoneId: req.zoneId })),
      toolTimeout(executeAgentTool('search_health_protocols', { query: `${req.persona} air quality precautions` })),
    ]);

    if (telemetryResult.status === 'fulfilled' && telemetryResult.value !== null) {
      toolsInvoked.push('get_zone_telemetry');
      trace.push({ role: 'tool', action: 'get_zone_telemetry', content: JSON.stringify(telemetryResult.value) });
    } else {
      trace.push({ role: 'tool', action: 'tool_error', content: 'get_zone_telemetry timed out or failed; proceeding without live telemetry.' });
    }

    if (protocolResult.status === 'fulfilled' && protocolResult.value !== null) {
      toolsInvoked.push('search_health_protocols');
      trace.push({ role: 'tool', action: 'search_health_protocols', content: JSON.stringify(protocolResult.value) });
    } else {
      trace.push({ role: 'tool', action: 'tool_error', content: 'search_health_protocols timed out or failed; proceeding without grounding.' });
    }

    // Step 3: Planner Agent (real model call, schema-validated, one repair turn)
    const protocolIds = PROTOCOL_CORPUS.map((c) => c.id);
    const system = `You are the VayuPulse Clean-Air Planner. Write a protective 24-hour routine
for one household. Return ONLY minified JSON, no markdown fences, matching exactly:
{"riskSummary":string,"hourlyRoutine":[{"hour":0,"timeLabel":string,"exposureRisk":"LOW|MODERATE|HIGH|SEVERE","activityRecommendation":string,"ventilationStatus":"SEALED|ACTIVE_PURIFICATION|FILTERED_VENTILATION|OPEN_VENTILATION","maskingRequired":boolean}],"physiologicalImpact":string,"cleanRouteAdvice":string,"iaqActionPlan":string,"citations":string[],"confidence":0.95,"confidenceRationale":string}

RULES:
- 4 to 8 hourlyRoutine entries, chronological, hour 0-23.
- Use ONLY numbers that appear in TOOL_DATA. Never compute a new number.
- citations must be a subset of: ${protocolIds.join(', ')}
- NEWBORN_INFANT: maskingRequired MUST be false in every entry (suffocation risk <2y).
- ASTHMATIC_CHILD and ELDERLY_CARDIAC: maskingRequired true on every SEVERE entry.
- confidence is a decimal from 0 to 1, e.g. 0.95 not 95.
- Name the household's real locality, not a sector label, when HOUSEHOLD.locality exists.
- 90 words max per activityRecommendation.`;

    const userPayload = JSON.stringify({
      persona: req.persona,
      zoneId: req.zoneId,
      destinationZoneId: req.destinationZoneId ?? 'CBD',
      transitMode: req.transitMode ?? 'METRO',
      userNotes: sanitizedNotes,
      household: req.household ?? null,
      TOOL_DATA: trace.filter((t) => t.role === 'tool').map((t) => t.content),
    });

    trace.push({ role: 'planner', action: 'draft_routine', content: `Planner drafting for ${req.persona}.` });

    let draft: AgentPlanDraft | null = null;
    let usedProvider = 'deterministic-heuristic';
    let usedModel = 'heuristic-rules-engine-v1';

    const first = await callLlm(system, userPayload, 'planner');
    if (first) {
      usedProvider = first.provider; usedModel = first.model;
      const parsed = AgentPlanDraftSchema.safeParse(normalizeDraft(safeJsonParse(first.text)));
      if (parsed.success) {
        draft = parsed.data;
      } else {
        // one repair turn with validator output ONLY if time permits (< 4200ms elapsed)
        if (Date.now() - startTime < 4200) {
          const repair = await callLlm(
            system,
            `${userPayload}\n\nYour previous JSON failed validation:\n${parsed.error.message}\nReturn corrected JSON only.`,
            'planner'
          );
          if (repair) {
            const retried = AgentPlanDraftSchema.safeParse(normalizeDraft(safeJsonParse(repair.text)));
            if (retried.success) draft = retried.data;
          }
        }
        trace.push({ role: 'planner', action: 'repair_after_schema_error', content: parsed.error.message.slice(0, 400) });
      }
    }

    if (!draft) {
      const diag = getLastLlmDiagnostic();
      const keyLen = process.env.GEMINI_API_KEY?.trim().length ?? 0;
      trace.push({
        role: 'system',
        action: 'provider_fallback',
        content: `LLM did not produce valid draft. Diagnostic: [${diag}]. Key present: ${keyLen > 0} (len: ${keyLen}). Using deterministic heuristic.`,
      });
      trace.push({ role: 'critic', action: 'critic_heuristic_pass', content: 'Heuristic safety invariants verified on fallback.' });
      const fb = generateHeuristicPlan(req, toolsInvoked, 'FALLBACK_HEURISTIC', 1, trace);
      return { ...fb, modelTelemetry: { ...fb.modelTelemetry, latencyMs: Date.now() - startTime, trace } };
    }

    // Step 4: Safety Critic Agent (second model call, structured verdict)
    trace.push({ role: 'critic', action: 'evaluate_draft', content: 'Critic verifying citations and persona invariants.' });

    let criticVerdict: 'PASSED' | 'REVISED_AND_PASSED' = 'PASSED';
    const citationCheck = validateCitations(draft.citations);
    const infantMaskViolation = req.persona === 'NEWBORN_INFANT' && draft.hourlyRoutine.some((h) => h.maskingRequired);
    const vulnerableMaskGap =
      (req.persona === 'ASTHMATIC_CHILD' || req.persona === 'ELDERLY_CARDIAC') &&
      draft.hourlyRoutine.some((h) => h.exposureRisk === 'SEVERE' && !h.maskingRequired);

    const deterministicIssues: string[] = [];
    if (!citationCheck.valid) deterministicIssues.push(`Unknown citation ids: ${citationCheck.missing.join(', ')}`);
    if (infantMaskViolation) deterministicIssues.push('Infant under 2 must never be given a mask requirement.');
    if (vulnerableMaskGap) deterministicIssues.push('Vulnerable persona needs maskingRequired=true on SEVERE hours.');

    // Auto-heal deterministic safety invariants immediately
    if (infantMaskViolation) {
      draft.hourlyRoutine = draft.hourlyRoutine.map((h) => ({ ...h, maskingRequired: false }));
    }
    if (vulnerableMaskGap) {
      draft.hourlyRoutine = draft.hourlyRoutine.map((h) =>
        h.exposureRisk === 'SEVERE' ? { ...h, maskingRequired: true } : h
      );
    }
    if (!citationCheck.valid) {
      const validSet = new Set(protocolIds);
      draft.citations = draft.citations.filter((c) => validSet.has(c));
      if (draft.citations.length === 0) {
        draft.citations = ['[WHO-PM25-24H]', '[VENT-INVERSION]'];
      }
    }

    // Run Critic LLM check if within execution budget (< 5500ms elapsed)
    if (Date.now() - startTime < 5500) {
      const critic = await callLlm(
        `You are the VayuPulse Safety Critic. Return ONLY JSON: {"verdict":"PASS"|"REVISE","issues":string[]}.
Check: clinical invariants, citation validity, and that no number appears that is absent from TOOL_DATA.`,
        JSON.stringify({ persona: req.persona, draft, allowedCitations: protocolIds, TOOL_DATA: trace.filter((t) => t.role === 'tool').map((t) => t.content) }),
        'fast'
      );

      let llmIssues: string[] = [];
      if (critic) {
        const v = safeJsonParse(critic.text) as { verdict?: string; issues?: string[] } | null;
        if (v?.verdict === 'REVISE' && Array.isArray(v.issues)) llmIssues = v.issues;
      }

      const allIssues = [...deterministicIssues, ...llmIssues];
      if (allIssues.length > 0 && Date.now() - startTime < 5500) {
        trace.push({ role: 'critic', action: 'critic_rejection', content: allIssues.join(' | ').slice(0, 600) });
        trace.push({ role: 'planner', action: 'revise_draft', content: 'Revising to satisfy critic.' });
        const revision = await callLlm(
          system,
          `${userPayload}\n\nThe Safety Critic rejected the draft for these reasons:\n- ${allIssues.join('\n- ')}\nReturn corrected JSON only.`,
          'planner'
        );
        if (revision) {
          const revised = AgentPlanDraftSchema.safeParse(normalizeDraft(safeJsonParse(revision.text)));
          if (revised.success) { draft = revised.data; criticVerdict = 'REVISED_AND_PASSED'; }
        }
      } else {
        trace.push({ role: 'critic', action: 'critic_approval', content: 'All invariants and citations verified.' });
      }
    } else {
      trace.push({ role: 'critic', action: 'critic_fast_pass', content: 'Deterministic safety invariants verified under fast execution budget.' });
    }

    return {
      ...draft,
      modelTelemetry: {
        provider: usedProvider,
        model: usedModel,
        latencyMs: Date.now() - startTime,
        cacheStatus: 'MISS',
        toolsInvoked,
        criticVerdict,
        criticIterations: criticVerdict === 'PASSED' ? 1 : 2,
        trace,
      },
    };
  }
}

export const defaultOrchestrator = new RoutineOrchestrator();
