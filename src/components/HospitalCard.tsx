import { useState } from 'react';
import { MapPin, Phone, Check, Copy, Route } from 'lucide-react';
import type { BedCategoryKey, HospitalRecord } from '../types';

interface HospitalCardProps {
  hospital: HospitalRecord;
  activeCategory: BedCategoryKey;
  onViewDetails: (hospital: HospitalRecord) => void;
  onRequestBed: (hospital: HospitalRecord) => void;
  onRouteOnMap?: (hospital: HospitalRecord) => void;
}

function getBedStatus(available: number, total: number): {
  label: 'Available' | 'Limited' | 'Full';
  textClass: string;
  barClass: string;
} {
  if (available <= 0) {
    return { label: 'Full', textClass: 'text-red-700', barClass: 'bg-red-600' };
  }
  const ratio = total > 0 ? available / total : 0;
  if (ratio <= 0.25 || available <= 2) {
    return { label: 'Limited', textClass: 'text-amber-700', barClass: 'bg-amber-500' };
  }
  return { label: 'Available', textClass: 'text-emerald-700', barClass: 'bg-emerald-600' };
}

export function HospitalCard({
  hospital,
  activeCategory,
  onViewDetails,
  onRequestBed,
  onRouteOnMap,
}: HospitalCardProps) {
  const [copiedPhone, setCopiedPhone] = useState(false);

  const handleCopyPhone = async () => {
    try {
      await navigator.clipboard.writeText(hospital.phone);
      setCopiedPhone(true);
      setTimeout(() => setCopiedPhone(false), 1800);
    } catch {
      // Clipboard may be restricted in iframe
    }
  };

  const overallStatus = getBedStatus(hospital.totalAvailable, hospital.totalCapacity);
  const categories: Array<{
    key: Exclude<BedCategoryKey, 'all'>;
    label: string;
    available: number;
    total: number;
  }> = [
    { key: 'general', label: 'General', available: hospital.beds.general.available, total: hospital.beds.general.total },
    { key: 'icu', label: 'ICU', available: hospital.beds.icu.available, total: hospital.beds.icu.total },
    { key: 'emergency', label: 'Emergency', available: hospital.beds.emergency.available, total: hospital.beds.emergency.total },
  ];

  return (
    <article className="flex flex-col bg-white border border-slate-200 rounded-xl p-5 transition-colors hover:border-blue-300">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
            <span>{hospital.hospitalType}</span>
            <span aria-hidden="true">·</span>
            <span>{hospital.area}, {hospital.city}</span>
          </div>
          <h3 className="mt-1 font-display text-lg font-semibold text-slate-900 leading-snug">
            {hospital.name}
          </h3>
        </div>

        <div className="text-right shrink-0">
          <div className={`font-mono text-xl font-semibold tabular-nums ${overallStatus.textClass}`}>
            {hospital.totalAvailable}
          </div>
          <div className="text-xs text-slate-500 whitespace-nowrap">
            open · {overallStatus.label}
          </div>
        </div>
      </div>

      <div className="mt-3.5 space-y-1.5 text-sm text-slate-600">
        <div className="flex items-start gap-2">
          <MapPin className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{hospital.address}</span>
        </div>
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Phone className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
            <span className="font-mono text-xs sm:text-sm tabular-nums text-slate-700">
              {hospital.phone}
            </span>
            <span className="text-xs text-slate-400">(demo)</span>
          </div>
          <button
            type="button"
            onClick={handleCopyPhone}
            className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copiedPhone ? (
              <>
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                Copied
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                Copy
              </>
            )}
          </button>
        </div>
      </div>

      <div className="mt-4 pt-4 border-t border-slate-100 grid grid-cols-3 gap-4">
        {categories.map((cat) => {
          const status = getBedStatus(cat.available, cat.total);
          const pct = cat.total > 0 ? Math.round((cat.available / cat.total) * 100) : 0;
          const isHighlighted = activeCategory === cat.key;
          return (
            <div
              key={cat.key}
              className={`min-w-0 ${activeCategory === 'all' || isHighlighted ? 'opacity-100' : 'opacity-55'}`}
            >
              <div className="flex items-baseline justify-between gap-1">
                <span className={`text-xs font-medium ${isHighlighted ? 'text-blue-700' : 'text-slate-600'}`}>
                  {cat.label}
                </span>
                <span className={`text-[11px] font-medium ${status.textClass}`}>
                  {status.label}
                </span>
              </div>
              <div className="mt-1 font-mono text-base font-semibold tabular-nums text-slate-900">
                {cat.available}
                <span className="text-xs font-normal text-slate-400">/{cat.total}</span>
              </div>
              <div className="mt-1.5 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${status.barClass}`}
                  style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-5 pt-4 border-t border-slate-100 flex items-center gap-2">
        <button
          type="button"
          onClick={() => onViewDetails(hospital)}
          className="flex-1 h-10 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-medium whitespace-nowrap cursor-pointer transition-colors"
        >
          View Details
        </button>
        {onRouteOnMap && (
          <button
            type="button"
            onClick={() => onRouteOnMap(hospital)}
            title="Show driving route on Live GPS map"
            aria-label={`Route to ${hospital.name} on map`}
            className="h-10 px-3 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-800 text-sm font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <Route className="w-4 h-4" aria-hidden="true" />
            <span>Route</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => onRequestBed(hospital)}
          disabled={hospital.totalAvailable === 0}
          className="flex-1 h-10 px-3 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white text-sm font-semibold whitespace-nowrap cursor-pointer disabled:cursor-not-allowed transition-colors"
        >
          Request Bed
        </button>
      </div>
    </article>
  );
}
