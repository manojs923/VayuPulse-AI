/**
 * @file household.ts
 * @description Household demographic, dwelling, and commute profile definitions and persistence.
 */

export type AgeBand = 'infant' | 'child' | 'teen' | 'adult' | 'senior';
export type CommuteMode = 'walk' | 'cycle' | 'bus' | 'metro' | 'car' | 'ev';
export type CookingFuel = 'lpg' | 'induction' | 'biomass';

export interface HouseholdMemberCount {
  ageBand: AgeBand;
  count: number;
}

export interface HouseholdProfile {
  members: HouseholdMemberCount[];
  homeSizeM2: number;
  commuteKm: number;
  commuteMode: CommuteMode;
  cookingFuel: CookingFuel;
  monthlyBudgetInr: number;
  lat?: number;
  lon?: number;
  locality?: string;
}

export const HOUSEHOLD_STORAGE_KEY = 'vayupulse_household';

export const DEFAULT_HOUSEHOLD: HouseholdProfile = {
  members: [
    { ageBand: 'infant', count: 0 },
    { ageBand: 'child', count: 1 },
    { ageBand: 'teen', count: 0 },
    { ageBand: 'adult', count: 2 },
    { ageBand: 'senior', count: 1 },
  ],
  homeSizeM2: 65,
  commuteKm: 8,
  commuteMode: 'metro',
  cookingFuel: 'lpg',
  monthlyBudgetInr: 3000,
};

export function loadHouseholdProfile(): HouseholdProfile {
  if (typeof window === 'undefined' || !window.localStorage) {
    return DEFAULT_HOUSEHOLD;
  }
  try {
    const raw = localStorage.getItem(HOUSEHOLD_STORAGE_KEY);
    if (!raw) return DEFAULT_HOUSEHOLD;
    const parsed = JSON.parse(raw);
    if (parsed && Array.isArray(parsed.members) && typeof parsed.homeSizeM2 === 'number') {
      return {
        ...DEFAULT_HOUSEHOLD,
        ...parsed,
      };
    }
    return DEFAULT_HOUSEHOLD;
  } catch {
    return DEFAULT_HOUSEHOLD;
  }
}

export function saveHouseholdProfile(profile: HouseholdProfile): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    localStorage.setItem(HOUSEHOLD_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // ignore quota errors
  }
}

export function resetHouseholdProfile(): HouseholdProfile {
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      localStorage.removeItem(HOUSEHOLD_STORAGE_KEY);
    } catch {
      // ignore
    }
  }
  return DEFAULT_HOUSEHOLD;
}

export function getTotalOccupants(profile: HouseholdProfile): number {
  return profile.members.reduce((acc, m) => acc + m.count, 0) || 1;
}
