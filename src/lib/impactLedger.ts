/**
 * @file impactLedger.ts
 * @description Deterministic personal and household clean-air impact computation engine.
 * Computes:
 * 1. PM2.5 mass avoided today (inhaled µg and room particulate mass).
 * 2. Cigarette inhalation equivalence (Berkeley Earth standard: 1 cigarette ≈ 240 µg PM2.5 inhaled).
 * 3. Monthly energy consumption, operational cost in INR, and grid CO2 emissions.
 */

export const CIGARETTE_EQUIVALENT_UG = 240; // 1 cigarette inhaled dose ≈ 240 µg
export const GRID_CO2_KG_PER_KWH = 0.71;    // India CEA national grid baseline (kg CO2e / kWh)
export const INR_PER_KWH = 8.0;             // Average residential electricity tariff (₹ / kWh)
export const CR_BOX_KWH = 0.060;            // Corsi-Rosenthal Box active power (60W)
export const HEPA_KWH = 0.045;              // Commercial HEPA cleaner average power (45W)
export const INFILTRATION_ACH = 0.5;        // Natural infiltration air changes per hour
export const MINUTE_VENT_M3H = 0.45;        // Resting human inhalation rate (0.45 m³/h ≈ 7.5 L/min)

// Clean Air Delivery Rate (CADR) in m³/h
export const CADR_CR_BOX_M3H = 420;
export const CADR_HEPA_M3H = 240;

export interface ImpactOptions {
  outdoorPm25: number;      // Ambient outdoor PM2.5 (µg/m³)
  roomM3: number;           // Volume of primary living space (m³)
  hoursOccupied?: number;   // Daily hours occupied with filtration (default 10h)
  useCrBox?: boolean;       // true = Corsi-Rosenthal box, false = commercial HEPA
  occupants?: number;       // Number of persons in the room (default 1)
}

export interface ImpactResult {
  outdoorPm25: number;
  roomM3: number;
  hoursOccupied: number;
  unfilteredIndoorPm25: number;
  filteredIndoorPm25: number;
  pm25DeltaUgM3: number;
  pm25AvoidedInhaledPerPersonUg: number;
  totalPm25AvoidedInhaledUg: number;
  cigarettesAvoidedPerPerson: number;
  totalCigarettesAvoided: number;
  dailyKwh: number;
  monthlyKwh: number;
  monthlyCostInr: number;
  monthlyCo2Kg: number;
  cadrUsedM3H: number;
  powerKw: number;
}

/**
 * Computes deterministic clean-air health impact and operational economics.
 */
export function computeImpact(opts: ImpactOptions): ImpactResult {
  const outdoorPm25 = Math.max(0, opts.outdoorPm25 || 0);
  const roomM3 = Math.max(5, opts.roomM3 || 45); // Guard against zero/negative room volume
  const hoursOccupied = Math.min(24, Math.max(1, opts.hoursOccupied ?? 10));
  const occupants = Math.max(1, opts.occupants ?? 1);
  const useCrBox = Boolean(opts.useCrBox);

  const cadr = useCrBox ? CADR_CR_BOX_M3H : CADR_HEPA_M3H;
  const powerKw = useCrBox ? CR_BOX_KWH : HEPA_KWH;

  // Natural penetration without active filtration (assumed 75% infiltration factor)
  const unfilteredIndoorPm25 = outdoorPm25 * 0.75;

  if (outdoorPm25 === 0) {
    const dailyKwh = powerKw * hoursOccupied;
    const monthlyKwh = dailyKwh * 30;
    return {
      outdoorPm25: 0,
      roomM3,
      hoursOccupied,
      unfilteredIndoorPm25: 0,
      filteredIndoorPm25: 0,
      pm25DeltaUgM3: 0,
      pm25AvoidedInhaledPerPersonUg: 0,
      totalPm25AvoidedInhaledUg: 0,
      cigarettesAvoidedPerPerson: 0,
      totalCigarettesAvoided: 0,
      dailyKwh: Math.round(dailyKwh * 1000) / 1000,
      monthlyKwh: Math.round(monthlyKwh * 10) / 10,
      monthlyCostInr: Math.round(monthlyKwh * INR_PER_KWH * 10) / 10,
      monthlyCo2Kg: Math.round(monthlyKwh * GRID_CO2_KG_PER_KWH * 10) / 10,
      cadrUsedM3H: cadr,
      powerKw,
    };
  }

  // Active mechanical filtration equilibrium model:
  // ACH_clean = CADR / Volume
  // C_filtered = C_unfiltered * (ACH_natural / (ACH_natural + ACH_clean))
  const cleanAch = cadr / roomM3;
  const filteredIndoorPm25 =
    unfilteredIndoorPm25 * (INFILTRATION_ACH / (INFILTRATION_ACH + cleanAch));

  const pm25DeltaUgM3 = Math.max(0, unfilteredIndoorPm25 - filteredIndoorPm25);

  // Inhaled dose avoided per person = delta concentration * breathing rate * hours
  const pm25AvoidedInhaledPerPersonUg =
    pm25DeltaUgM3 * MINUTE_VENT_M3H * hoursOccupied;

  // Cigarettes avoided (Berkeley Earth formula)
  const cigarettesAvoidedPerPerson =
    pm25AvoidedInhaledPerPersonUg / CIGARETTE_EQUIVALENT_UG;

  // Energy & Carbon Accounting
  const dailyKwh = powerKw * hoursOccupied;
  const monthlyKwh = dailyKwh * 30;
  const monthlyCostInr = monthlyKwh * INR_PER_KWH;
  const monthlyCo2Kg = monthlyKwh * GRID_CO2_KG_PER_KWH;

  const roundedPersonUg = Math.round(pm25AvoidedInhaledPerPersonUg * 10) / 10;
  const roundedCigsPerson = Math.round(cigarettesAvoidedPerPerson * 100) / 100;

  return {
    outdoorPm25: Math.round(outdoorPm25 * 10) / 10,
    roomM3: Math.round(roomM3 * 10) / 10,
    hoursOccupied,
    unfilteredIndoorPm25: Math.round(unfilteredIndoorPm25 * 10) / 10,
    filteredIndoorPm25: Math.round(filteredIndoorPm25 * 10) / 10,
    pm25DeltaUgM3: Math.round(pm25DeltaUgM3 * 10) / 10,
    pm25AvoidedInhaledPerPersonUg: roundedPersonUg,
    totalPm25AvoidedInhaledUg: Math.round(roundedPersonUg * occupants * 10) / 10,
    cigarettesAvoidedPerPerson: roundedCigsPerson,
    totalCigarettesAvoided: Math.round(roundedCigsPerson * occupants * 100) / 100,
    dailyKwh: Math.round(dailyKwh * 1000) / 1000,
    monthlyKwh: Math.round(monthlyKwh * 10) / 10,
    monthlyCostInr: Math.round(monthlyCostInr * 10) / 10,
    monthlyCo2Kg: Math.round(monthlyCo2Kg * 10) / 10,
    cadrUsedM3H: cadr,
    powerKw,
  };
}
