import { describe, it, expect } from 'vitest';
import {
  computeImpact,
  CIGARETTE_EQUIVALENT_UG,
  GRID_CO2_KG_PER_KWH,
  INR_PER_KWH,
  CR_BOX_KWH,
  HEPA_KWH,
} from '../lib/impactLedger';

describe('impactLedger deterministic calculation engine', () => {
  it('handles zero outdoor PM2.5 with zero avoided particulate and positive energy cost', () => {
    const result = computeImpact({
      outdoorPm25: 0,
      roomM3: 50,
      hoursOccupied: 10,
      useCrBox: true,
      occupants: 2,
    });

    expect(result.outdoorPm25).toBe(0);
    expect(result.pm25DeltaUgM3).toBe(0);
    expect(result.pm25AvoidedInhaledPerPersonUg).toBe(0);
    expect(result.totalPm25AvoidedInhaledUg).toBe(0);
    expect(result.cigarettesAvoidedPerPerson).toBe(0);
    expect(result.totalCigarettesAvoided).toBe(0);
    // 0.060 kW * 10h = 0.6 kWh daily -> 18 kWh monthly
    expect(result.dailyKwh).toBe(0.6);
    expect(result.monthlyKwh).toBe(18);
    expect(result.monthlyCostInr).toBe(18 * INR_PER_KWH);
    expect(result.monthlyCo2Kg).toBe(Math.round(18 * GRID_CO2_KG_PER_KWH * 10) / 10);
  });

  it('demonstrates higher concentration reduction in 20 m³ room compared to 120 m³ room', () => {
    const smallRoom = computeImpact({
      outdoorPm25: 100,
      roomM3: 20,
      hoursOccupied: 8,
      useCrBox: false,
    });

    const largeRoom = computeImpact({
      outdoorPm25: 100,
      roomM3: 120,
      hoursOccupied: 8,
      useCrBox: false,
    });

    // In a smaller room with identical CADR, air changes per hour are higher
    // resulting in lower filtered indoor PM2.5 and larger delta avoided.
    expect(smallRoom.filteredIndoorPm25).toBeLessThan(largeRoom.filteredIndoorPm25);
    expect(smallRoom.pm25DeltaUgM3).toBeGreaterThan(largeRoom.pm25DeltaUgM3);
    expect(smallRoom.cigarettesAvoidedPerPerson).toBeGreaterThan(largeRoom.cigarettesAvoidedPerPerson);
  });

  it('accurately captures CR Box vs HEPA power consumption and CADR differences', () => {
    const crBox = computeImpact({
      outdoorPm25: 80,
      roomM3: 60,
      hoursOccupied: 12,
      useCrBox: true,
    });

    const hepa = computeImpact({
      outdoorPm25: 80,
      roomM3: 60,
      hoursOccupied: 12,
      useCrBox: false,
    });

    // CR box has 420 m³/h CADR vs 240 m³/h HEPA -> higher PM2.5 avoided
    expect(crBox.cadrUsedM3H).toBe(420);
    expect(hepa.cadrUsedM3H).toBe(240);
    expect(crBox.pm25AvoidedInhaledPerPersonUg).toBeGreaterThan(hepa.pm25AvoidedInhaledPerPersonUg);

    // CR box consumes 60W vs HEPA 45W
    expect(crBox.powerKw).toBe(CR_BOX_KWH);
    expect(hepa.powerKw).toBe(HEPA_KWH);
    expect(crBox.monthlyCostInr).toBeGreaterThan(hepa.monthlyCostInr);
  });

  it('scales total inhaled PM2.5 avoided proportionally with occupant count', () => {
    const single = computeImpact({
      outdoorPm25: 120,
      roomM3: 45,
      hoursOccupied: 10,
      occupants: 1,
    });

    const family = computeImpact({
      outdoorPm25: 120,
      roomM3: 45,
      hoursOccupied: 10,
      occupants: 4,
    });

    expect(family.pm25AvoidedInhaledPerPersonUg).toBe(single.pm25AvoidedInhaledPerPersonUg);
    expect(family.totalPm25AvoidedInhaledUg).toBeCloseTo(single.totalPm25AvoidedInhaledUg * 4, 0);
    expect(family.totalCigarettesAvoided).toBeCloseTo(single.cigarettesAvoidedPerPerson * 4, 0);
  });

  it('verifies Berkeley Earth cigarette equivalence math at 240 ug threshold', () => {
    // If delta concentration = 100 µg/m³, breathing rate = 0.45 m³/h
    // Inhaled dose per hour = 45 µg.
    // Over 5.333 hours -> 240 µg avoided -> 1 cigarette avoided
    const targetHours = CIGARETTE_EQUIVALENT_UG / (100 * 0.45);
    const result = computeImpact({
      outdoorPm25: 100 / 0.75, // unfiltered = 100
      roomM3: 5,               // very small room -> filtered close to 0
      hoursOccupied: targetHours,
      useCrBox: true,
    });

    expect(result.cigarettesAvoidedPerPerson).toBeCloseTo(1.0, 1);
  });

  it('gracefully handles negative or malformed inputs with floor guardrails', () => {
    const guarded = computeImpact({
      outdoorPm25: -50,
      roomM3: -10,
      hoursOccupied: -5,
      occupants: -2,
    });

    expect(guarded.outdoorPm25).toBe(0);
    expect(guarded.roomM3).toBe(5);          // Guarded floor
    expect(guarded.hoursOccupied).toBe(1);   // Guarded floor
    expect(guarded.pm25DeltaUgM3).toBe(0);
    expect(guarded.dailyKwh).toBeGreaterThan(0);
  });
});
