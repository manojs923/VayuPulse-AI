import React, { useState, useEffect } from 'react';
import {
  MapPin,
  RefreshCw,
  Navigation,
  AlertCircle,
  X,
  Radio,
} from 'lucide-react';
import {
  getPosition,
  reverseLocality,
  fetchLiveAqi,
  loadStoredLocation,
  saveStoredLocation,
  LiveAqiReading,
} from '../../lib/liveAqi';

interface LocationBarProps {
  currentReading: LiveAqiReading | null;
  onReadingChange: (reading: LiveAqiReading | null) => void;
}

export const LocationBar: React.FC<LocationBarProps> = ({
  currentReading,
  onReadingChange,
}) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchForCoords = async (lat: number, lon: number, cachedLocality?: string) => {
    setLoading(true);
    setError(null);
    try {
      const [locality, aqi] = await Promise.all([
        cachedLocality ? Promise.resolve(cachedLocality) : reverseLocality(lat, lon),
        fetchLiveAqi(lat, lon),
      ]);

      saveStoredLocation({ lat, lon, locality });

      const reading: LiveAqiReading = {
        lat,
        lon,
        locality,
        pm25: aqi.pm25,
        pm10: aqi.pm10,
        no2: aqi.no2,
        o3: aqi.o3,
        time: aqi.time,
        isSimulated: false,
        sourceLabel: 'Open-Meteo CAMS (Centre live; 4 sectors derived)',
      };

      onReadingChange(reading);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to fetch live atmospheric data';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleUseMyLocation = async () => {
    setLoading(true);
    setError(null);
    try {
      const coords = await getPosition();
      await fetchForCoords(coords.lat, coords.lon);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not obtain location.';
      setError(msg);
      setLoading(false);
    }
  };

  const handleRecheck = () => {
    if (currentReading) {
      fetchForCoords(currentReading.lat, currentReading.lon, currentReading.locality);
    } else {
      const stored = loadStoredLocation();
      if (stored) {
        fetchForCoords(stored.lat, stored.lon, stored.locality);
      }
    }
  };

  const handleClear = () => {
    onReadingChange(null);
    setError(null);
  };

  // Attempt to restore last known location on mount if user previously granted it
  useEffect(() => {
    const stored = loadStoredLocation();
    if (stored && !currentReading) {
      fetchForCoords(stored.lat, stored.lon, stored.locality);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="p-3.5 rounded-xl atmospheric-card flex flex-wrap items-center justify-between gap-3 border border-slate-800">
      <div className="flex items-center gap-2.5 flex-1 min-w-[280px]">
        <div className="p-2 rounded-lg bg-cyan-950/70 border border-cyan-800/40 text-cyan-400">
          <MapPin className="w-4 h-4" aria-hidden="true" />
        </div>
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-200">
              {currentReading ? 'Live Atmospheric Sensor Feed' : 'Local Sensor Anchor'}
            </span>
            {currentReading && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-950/80 text-emerald-400 border border-emerald-800/50">
                <Radio className="w-2.5 h-2.5 animate-pulse" />
                Live: Open-Meteo CAMS
              </span>
            )}
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            {currentReading ? (
              <span>
                Live anchor: <strong className="text-slate-200">{currentReading.locality}</strong> — PM2.5{' '}
                <strong className="text-cyan-300">{currentReading.pm25} µg/m³</strong>{' '}
                <span className="text-slate-500">
                  ({new Date(currentReading.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})
                </span>
                <span className="text-slate-400 block text-[11px] mt-0.5">
                  Centre sector measured live; 4 surrounding sectors derived via boundary-layer emission multipliers (Industrial 1.35x, Transit 1.15x, Residential 0.9x, Park 0.7x).
                </span>
              </span>
            ) : (
              'Connect your browser location to seed the 5-sector model with real Copernicus/CAMS readings.'
            )}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2">
        {error && (
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-950/70 text-rose-300 border border-rose-800/40 text-xs">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate max-w-[200px]" title={error}>
              {error}
            </span>
          </div>
        )}

        {currentReading ? (
          <>
            <button
              type="button"
              onClick={handleRecheck}
              disabled={loading}
              className="px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
              title="Re-check live satellite and CAMS forecast"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Re-check
            </button>
            <button
              type="button"
              onClick={handleClear}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors"
              title="Revert to baseline synthetic sectors"
              aria-label="Revert to synthetic sectors"
            >
              <X className="w-4 h-4" />
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={handleUseMyLocation}
            disabled={loading}
            className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 inline-flex items-center gap-1.5 shadow-sm transition-all disabled:opacity-50"
          >
            {loading ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Navigation className="w-3.5 h-3.5" />
            )}
            {loading ? 'Locating...' : 'Use my location'}
          </button>
        )}
      </div>
    </div>
  );
};
