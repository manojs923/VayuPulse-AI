import React, { useState, useMemo } from 'react';
import {
  ShieldAlert,
  Cigarette,
  Zap,
  Leaf,
  Info,
  Settings2,
} from 'lucide-react';
import { computeImpact, ImpactResult } from '../../lib/impactLedger';
import { HouseholdProfile, getTotalOccupants } from '../../lib/household';

export interface ImpactLedgerProps {
  outdoorPm25: number;
  householdProfile: HouseholdProfile;
}

export const ImpactLedger: React.FC<ImpactLedgerProps> = ({
  outdoorPm25,
  householdProfile,
}) => {
  const [useCrBox, setUseCrBox] = useState<boolean>(true);
  const [hoursOccupied] = useState<number>(10);

  const occupants = getTotalOccupants(householdProfile);
  // Estimate room volume from home size (assuming primary living area is ~50% of home size, ceiling height 2.8m)
  const roomM3 = Math.max(15, Math.round(householdProfile.homeSizeM2 * 0.5 * 2.8));

  const impact: ImpactResult = useMemo(() => {
    return computeImpact({
      outdoorPm25,
      roomM3,
      hoursOccupied,
      useCrBox,
      occupants,
    });
  }, [outdoorPm25, roomM3, hoursOccupied, useCrBox, occupants]);

  return (
    <div className="p-5 rounded-2xl atmospheric-card border border-cyan-800/40 space-y-4">
      {/* Header and Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-cyan-400" aria-hidden="true" />
            Deterministic Clean-Air Health & Energy Ledger
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Physical mass-balance reduction across {occupants} occupant{occupants > 1 ? 's' : ''} in a {roomM3} m³ zone ({householdProfile.homeSizeM2} m² flat).
          </p>
        </div>

        <div className="flex items-center gap-2">
          {/* Air Cleaner Selector */}
          <div className="inline-flex rounded-lg p-0.5 bg-slate-900 border border-slate-800 text-xs">
            <button
              type="button"
              onClick={() => setUseCrBox(true)}
              className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                useCrBox
                  ? 'bg-cyan-500 text-slate-950 font-semibold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              CR Box (420 m³/h)
            </button>
            <button
              type="button"
              onClick={() => setUseCrBox(false)}
              className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                !useCrBox
                  ? 'bg-cyan-500 text-slate-950 font-semibold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              HEPA (240 m³/h)
            </button>
          </div>

          {/* Hours Occupied Selector */}
          <div className="flex items-center gap-1.5 text-xs text-slate-400 font-mono bg-slate-900 px-2.5 py-1 rounded-lg border border-slate-800">
            <Settings2 className="w-3.5 h-3.5 text-cyan-400" />
            <span>{hoursOccupied}h / day</span>
          </div>
        </div>
      </div>

      {/* 3-Column Deterministic Impact Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Metric 1: PM2.5 Mass Avoided */}
        <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800/80 space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-300">
            <span>PM2.5 Avoided Today</span>
            <span className="text-[10px] font-mono text-cyan-400 bg-cyan-950/60 px-2 py-0.5 rounded border border-cyan-800/40">
              Mass Balance
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-black font-mono text-cyan-300">
              {impact.pm25AvoidedInhaledPerPersonUg}
            </span>
            <span className="text-xs text-slate-400 font-mono">µg inhaled / person</span>
          </div>
          <p className="text-[11px] text-slate-400 leading-relaxed">
            Indoor concentration dropped from{' '}
            <strong className="text-slate-200">{impact.unfilteredIndoorPm25}</strong> to{' '}
            <strong className="text-emerald-400">{impact.filteredIndoorPm25} µg/m³</strong> (Δ {impact.pm25DeltaUgM3} µg/m³).
            Total household dose avoided: <strong className="text-cyan-300">{impact.totalPm25AvoidedInhaledUg} µg</strong>.
          </p>
        </div>

        {/* Metric 2: Berkeley Earth Cigarettes Avoided */}
        <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800/80 space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-300">
            <span className="flex items-center gap-1">
              <Cigarette className="w-3.5 h-3.5 text-amber-400" />
              Equivalence Metric
            </span>
            <span className="text-[10px] font-mono text-amber-400 bg-amber-950/60 px-2 py-0.5 rounded border border-amber-800/40">
              Berkeley Earth
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-black font-mono text-amber-300">
              {impact.cigarettesAvoidedPerPerson}
            </span>
            <span className="text-xs text-slate-400 font-mono">cigs / person avoided</span>
          </div>
          <p className="text-[11px] text-slate-400 leading-relaxed">
            Based on 1 cigarette ≈ 240 µg inhaled PM2.5. Across {occupants} occupants, your household prevents the physiological equivalent of{' '}
            <strong className="text-amber-200">{impact.totalCigarettesAvoided} cigarettes</strong> daily.
          </p>
        </div>

        {/* Metric 3: Economics & Energy (INR & CO2) */}
        <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800/80 space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-300">
            <span className="flex items-center gap-1">
              <Zap className="w-3.5 h-3.5 text-emerald-400" />
              Monthly Operational Cost
            </span>
            <span className="text-[10px] font-mono text-emerald-400 bg-emerald-950/60 px-2 py-0.5 rounded border border-emerald-800/40">
              Grid & CEA
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-black font-mono text-emerald-300">
              ₹{impact.monthlyCostInr}
            </span>
            <span className="text-xs text-slate-400 font-mono">/ month</span>
          </div>
          <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1 border-t border-slate-800/60">
            <span className="flex items-center gap-1">
              <Leaf className="w-3 h-3 text-emerald-400" />
              Grid CO2 Footprint:
            </span>
            <span className="font-mono text-slate-200 font-medium">
              {impact.monthlyCo2Kg} kg CO2 / mo
            </span>
          </div>
          <span className="text-[10px] text-slate-500 block font-mono">
            {impact.monthlyKwh} kWh/mo @ ₹8.0/kWh · {impact.powerKw * 1000}W power
          </span>
        </div>
      </div>

      {/* Transparent Disclaimer */}
      <div className="flex items-start gap-2 p-2.5 rounded-lg bg-slate-900/60 text-[11px] text-slate-400">
        <Info className="w-3.5 h-3.5 text-cyan-400 shrink-0 mt-0.5" />
        <span>
          Calculated strictly using steady-state mass balance: \(C_{'{filtered}'} = C_{'{unfiltered}'} \times \frac{'{ACH_{nat}}'}{'{ACH_{nat} + CADR/V}'}\). No model hallucination or stochastic generation involved.
        </span>
      </div>
    </div>
  );
};
