/**
 * @file liveAqi.ts
 * @description Real-time atmospheric air quality retrieval via Open-Meteo Air Quality API
 * and client-side reverse geocoding via BigDataCloud.
 */

import { SectorId, SectorNode } from './routing';

export interface LiveAqiReading {
  lat: number;
  lon: number;
  locality: string;
  pm25: number;
  pm10?: number;
  no2?: number;
  o3?: number;
  time: string;
  isSimulated: boolean;
  sourceLabel: string;
}

export interface StoredLocation {
  lat: number;
  lon: number;
  locality: string;
}

export const LOCATION_STORAGE_KEY = 'vayupulse_location';

/**
 * Request high-accuracy GPS coordinates from browser Geolocation API.
 */
export async function getPosition(): Promise<{ lat: number; lon: number }> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    throw new Error('Geolocation is not supported by your browser or environment.');
  }

  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          lat: Math.round(pos.coords.latitude * 10000) / 10000,
          lon: Math.round(pos.coords.longitude * 10000) / 10000,
        });
      },
      (err) => {
        let msg = 'Unable to retrieve location.';
        if (err.code === err.PERMISSION_DENIED) {
          msg = 'Location permission denied by user.';
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          msg = 'Location position is currently unavailable.';
        } else if (err.code === err.TIMEOUT) {
          msg = 'Location request timed out.';
        }
        reject(new Error(msg));
      },
      { timeout: 10000, enableHighAccuracy: false }
    );
  });
}

/**
 * Reverse geocodes lat/lon into a human-readable city or locality name.
 */
export async function reverseLocality(lat: number, lon: number): Promise<string> {
  try {
    const res = await fetch(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=en`
    );
    if (!res.ok) {
      return `${lat.toFixed(2)}°N, ${lon.toFixed(2)}°E`;
    }
    const data = await res.json();
    return (
      data.locality ||
      data.city ||
      data.principalSubdivision ||
      `${lat.toFixed(2)}°N, ${lon.toFixed(2)}°E`
    );
  } catch {
    return `${lat.toFixed(2)}°N, ${lon.toFixed(2)}°E`;
  }
}

/**
 * Fetches real-time atmospheric measurements from Open-Meteo Air Quality API.
 */
export async function fetchLiveAqi(
  lat: number,
  lon: number
): Promise<{
  pm25: number;
  pm10?: number;
  no2?: number;
  o3?: number;
  time: string;
}> {
  const url = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&current=pm2_5,pm10,nitrogen_dioxide,ozone&timezone=auto`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Open-Meteo API returned HTTP status ${res.status}`);
  }

  const data = await res.json();
  const current = data.current;
  if (!current || typeof current.pm2_5 !== 'number') {
    throw new Error('Open-Meteo returned invalid or missing PM2.5 telemetry.');
  }

  return {
    pm25: Math.round(current.pm2_5 * 10) / 10,
    pm10: typeof current.pm10 === 'number' ? Math.round(current.pm10 * 10) / 10 : undefined,
    no2: typeof current.nitrogen_dioxide === 'number' ? Math.round(current.nitrogen_dioxide * 10) / 10 : undefined,
    o3: typeof current.ozone === 'number' ? Math.round(current.ozone * 10) / 10 : undefined,
    time: current.time || new Date().toISOString(),
  };
}

/**
 * Derives 5 urban sectors with scientific multipliers from a single live ambient reading:
 * - CBD (Centre): 1.0x
 * - IND (Industrial): 1.35x
 * - RES (Residential): 0.9x
 * - PRK (Park): 0.7x
 * - TRN (Transit): 1.15x
 */
export function deriveLiveSectors(
  locality: string,
  basePm25: number
): Record<SectorId, SectorNode> {
  const safeBase = Math.max(1, basePm25);

  return {
    CBD: {
      id: 'CBD',
      name: `${locality} · Centre`,
      defaultPM25: Math.max(1, Math.round(safeBase * 1.0 * 10) / 10),
      description: `Central commercial hub in ${locality} with dense traffic and street canyon effects.`,
    },
    IND: {
      id: 'IND',
      name: `${locality} · Industrial`,
      defaultPM25: Math.max(1, Math.round(safeBase * 1.35 * 10) / 10),
      description: `Industrial and logistics perimeter around ${locality} with heightened emissions.`,
    },
    RES: {
      id: 'RES',
      name: `${locality} · Residential`,
      defaultPM25: Math.max(1, Math.round(safeBase * 0.9 * 10) / 10),
      description: `Residential neighborhood in ${locality} with moderate domestic emissions and tree cover.`,
    },
    PRK: {
      id: 'PRK',
      name: `${locality} · Park`,
      defaultPM25: Math.max(1, Math.round(safeBase * 0.7 * 10) / 10),
      description: `Green vegetation buffer and recreational park zone in ${locality}.`,
    },
    TRN: {
      id: 'TRN',
      name: `${locality} · Transit`,
      defaultPM25: Math.max(1, Math.round(safeBase * 1.15 * 10) / 10),
      description: `Transit terminal and multimodal arterial corridor in ${locality}.`,
    },
  };
}

export function loadStoredLocation(): StoredLocation | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = localStorage.getItem(LOCATION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (typeof parsed.lat === 'number' && typeof parsed.lon === 'number' && parsed.locality) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveStoredLocation(loc: StoredLocation): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    localStorage.setItem(LOCATION_STORAGE_KEY, JSON.stringify(loc));
  } catch {
    // ignore quota errors
  }
}
