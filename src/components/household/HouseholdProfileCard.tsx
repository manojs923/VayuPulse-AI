import React, { useState } from 'react';
import {
  Users,
  Home,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  ShieldCheck,
  Flame,
  Wallet,
  Car,
} from 'lucide-react';
import {
  HouseholdProfile,
  AgeBand,
  CommuteMode,
  CookingFuel,
  saveHouseholdProfile,
  resetHouseholdProfile,
  getTotalOccupants,
} from '../../lib/household';

interface HouseholdProfileCardProps {
  profile: HouseholdProfile;
  onChange: (updated: HouseholdProfile) => void;
}

const AGE_BAND_LABELS: Record<AgeBand, string> = {
  infant: 'Infants (0-2)',
  child: 'Children (3-12)',
  teen: 'Teens (13-17)',
  adult: 'Adults (18-64)',
  senior: 'Seniors (65+)',
};

const COMMUTE_OPTIONS: { id: CommuteMode; label: string }[] = [
  { id: 'walk', label: 'Walk' },
  { id: 'cycle', label: 'Cycle' },
  { id: 'bus', label: 'Bus' },
  { id: 'metro', label: 'Metro' },
  { id: 'car', label: 'Car (ICE)' },
  { id: 'ev', label: 'EV' },
];

const FUEL_OPTIONS: { id: CookingFuel; label: string }[] = [
  { id: 'lpg', label: 'LPG Gas' },
  { id: 'induction', label: 'Electric / Induction' },
  { id: 'biomass', label: 'Biomass / Chulha' },
];

export const HouseholdProfileCard: React.FC<HouseholdProfileCardProps> = ({
  profile,
  onChange,
}) => {
  const [isOpen, setIsOpen] = useState(false);

  const totalMembers = getTotalOccupants(profile);

  const handleMemberCountChange = (band: AgeBand, delta: number) => {
    const updatedMembers = profile.members.map((m) => {
      if (m.ageBand === band) {
        const next = Math.max(0, Math.min(9, m.count + delta));
        return { ...m, count: next };
      }
      return m;
    });
    const nextProfile = { ...profile, members: updatedMembers };
    saveHouseholdProfile(nextProfile);
    onChange(nextProfile);
  };

  const handleFieldChange = <K extends keyof HouseholdProfile>(
    key: K,
    val: HouseholdProfile[K]
  ) => {
    const nextProfile = { ...profile, [key]: val };
    saveHouseholdProfile(nextProfile);
    onChange(nextProfile);
  };

  const handleReset = () => {
    const defaults = resetHouseholdProfile();
    onChange(defaults);
  };

  // Generate clean collapsed summary string
  const activeBands = profile.members
    .filter((m) => m.count > 0)
    .map((m) => `${m.count} ${m.ageBand}${m.count > 1 ? 's' : ''}`)
    .join(', ');

  const summaryText = `${totalMembers} member${totalMembers === 1 ? '' : 's'}${
    activeBands ? ` (${activeBands})` : ''
  } · ${profile.homeSizeM2} m² · ${profile.commuteMode.toUpperCase()} (${profile.commuteKm} km) · ${profile.cookingFuel.toUpperCase()} · ₹${profile.monthlyBudgetInr}/mo`;

  return (
    <div className="rounded-2xl atmospheric-card border border-slate-800 overflow-hidden transition-all">
      {/* Header / Toggle Button */}
      <div className="p-4 flex flex-wrap items-center justify-between gap-3 bg-slate-900/50">
        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          className="flex items-center gap-3 text-left flex-1 min-w-[260px] focus:outline-none"
          aria-expanded={isOpen}
          aria-controls="household-profile-details"
        >
          <div className="p-2 rounded-xl bg-cyan-950/70 border border-cyan-800/40 text-cyan-400 shrink-0">
            <Users className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-slate-100">Household & Dwelling Profile</h3>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-cyan-950/80 text-cyan-300 border border-cyan-800/40">
                Personalized IAQ
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5 truncate max-w-xl" title={summaryText}>
              {summaryText}
            </p>
          </div>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleReset}
            className="px-2.5 py-1 rounded-lg text-xs font-mono text-slate-400 hover:text-slate-200 hover:bg-slate-800 border border-slate-800 transition-colors inline-flex items-center gap-1.5"
            title="Reset profile to baseline defaults"
          >
            <RotateCcw className="w-3 h-3" />
            Reset
          </button>
          <button
            type="button"
            onClick={() => setIsOpen(!isOpen)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors"
            aria-label={isOpen ? 'Collapse household profile' : 'Expand household profile'}
          >
            {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Expandable Form Body */}
      {isOpen && (
        <div id="household-profile-details" className="p-5 border-t border-slate-800 space-y-6">
          {/* Members Age Bands Grid */}
          <div>
            <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider block mb-3">
              Household Occupants by Vulnerability & Age Band
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              {profile.members.map((m) => (
                <div
                  key={m.ageBand}
                  className="p-3 rounded-xl bg-slate-950/70 border border-slate-800/80 flex items-center justify-between"
                >
                  <div>
                    <span className="text-xs font-medium text-slate-200 block">
                      {AGE_BAND_LABELS[m.ageBand]}
                    </span>
                    <span className="text-[10px] text-slate-500 font-mono">Count: {m.count}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleMemberCountChange(m.ageBand, -1)}
                      disabled={m.count <= 0}
                      className="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-slate-200 flex items-center justify-center font-bold text-sm transition-colors"
                      aria-label={`Decrease ${m.ageBand}`}
                    >
                      -
                    </button>
                    <span className="w-6 text-center font-mono font-bold text-sm text-cyan-300">
                      {m.count}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleMemberCountChange(m.ageBand, 1)}
                      disabled={m.count >= 9}
                      className="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-slate-200 flex items-center justify-center font-bold text-sm transition-colors"
                      aria-label={`Increase ${m.ageBand}`}
                    >
                      +
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Dwelling, Commute, Fuel, and Budget Parameters */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Home Size */}
            <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800/60 space-y-2">
              <label className="text-xs font-medium text-slate-300 flex items-center gap-1.5">
                <Home className="w-3.5 h-3.5 text-cyan-400" />
                Home Floor Area (m²)
              </label>
              <input
                type="number"
                min="10"
                max="500"
                value={profile.homeSizeM2}
                onChange={(e) =>
                  handleFieldChange('homeSizeM2', Math.max(10, parseInt(e.target.value) || 10))
                }
                className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-100 text-sm font-mono focus:outline-none focus:border-cyan-400"
              />
              <span className="text-[10px] text-slate-500 block">
                Determines primary living zone volume (~{(profile.homeSizeM2 * 2.8).toFixed(0)} m³).
              </span>
            </div>

            {/* Commute Distance & Mode */}
            <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800/60 space-y-2">
              <label className="text-xs font-medium text-slate-300 flex items-center gap-1.5">
                <Car className="w-3.5 h-3.5 text-cyan-400" />
                Commute Mode & Round-Trip (km)
              </label>
              <div className="flex gap-2">
                <select
                  value={profile.commuteMode}
                  onChange={(e) => handleFieldChange('commuteMode', e.target.value as CommuteMode)}
                  className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-100 text-xs focus:outline-none focus:border-cyan-400"
                >
                  {COMMUTE_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min="0"
                  max="100"
                  value={profile.commuteKm}
                  onChange={(e) =>
                    handleFieldChange('commuteKm', Math.max(0, parseInt(e.target.value) || 0))
                  }
                  className="w-16 px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-100 text-xs font-mono text-center focus:outline-none focus:border-cyan-400"
                  aria-label="Commute distance in kilometers"
                />
              </div>
              <span className="text-[10px] text-slate-500 block">
                Calculates transit inhaled dose per commuter.
              </span>
            </div>

            {/* Cooking Fuel */}
            <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800/60 space-y-2">
              <label className="text-xs font-medium text-slate-300 flex items-center gap-1.5">
                <Flame className="w-3.5 h-3.5 text-cyan-400" />
                Primary Kitchen Fuel
              </label>
              <select
                value={profile.cookingFuel}
                onChange={(e) => handleFieldChange('cookingFuel', e.target.value as CookingFuel)}
                className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-100 text-xs focus:outline-none focus:border-cyan-400"
              >
                {FUEL_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <span className="text-[10px] text-slate-500 block">
                Informs kitchen cross-ventilation & range hood rules.
              </span>
            </div>

            {/* Monthly Budget */}
            <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800/60 space-y-2">
              <label className="text-xs font-medium text-slate-300 flex items-center gap-1.5">
                <Wallet className="w-3.5 h-3.5 text-cyan-400" />
                Monthly Clean-Air Budget (₹)
              </label>
              <input
                type="number"
                min="0"
                step="500"
                max="50000"
                value={profile.monthlyBudgetInr}
                onChange={(e) =>
                  handleFieldChange('monthlyBudgetInr', Math.max(0, parseInt(e.target.value) || 0))
                }
                className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-100 text-sm font-mono focus:outline-none focus:border-cyan-400"
              />
              <span className="text-[10px] text-slate-500 block">
                Electricity, filter replacements, and N95 masks.
              </span>
            </div>
          </div>

          {/* Privacy Note */}
          <div className="flex items-center gap-2 text-xs text-slate-400 pt-2 border-t border-slate-800/60">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>
              <strong>Privacy guarantee:</strong> Stored on this device only. Never shared with third parties or advertising brokers.
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
