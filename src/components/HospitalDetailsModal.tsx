import { X, MapPin, Phone, Mail, CheckCircle2, Route } from 'lucide-react';
import type { HospitalRecord } from '../types';

interface HospitalDetailsModalProps {
  hospital: HospitalRecord | null;
  onClose: () => void;
  onRequestBed: (hospital: HospitalRecord) => void;
  onRouteOnMap?: (hospital: HospitalRecord) => void;
}

export function HospitalDetailsModal({
  hospital,
  onClose,
  onRequestBed,
  onRouteOnMap,
}: HospitalDetailsModalProps) {
  if (!hospital) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="details-modal-title"
    >
      <div className="w-full max-w-2xl bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden max-h-[90vh] flex flex-col">
        <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4">
          <div>
            <p className="text-xs text-slate-500">
              {hospital.hospitalType} · {hospital.area}, {hospital.city}
            </p>
            <h2
              id="details-modal-title"
              className="mt-0.5 font-display text-xl font-bold text-slate-900"
            >
              {hospital.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close details"
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-6">
          <div className="space-y-2.5 text-sm text-slate-700">
            <div className="flex items-start gap-2.5">
              <MapPin className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{hospital.address}</span>
            </div>
            <div className="flex items-center gap-2.5">
              <Phone className="w-4 h-4 text-blue-600 shrink-0" aria-hidden="true" />
              <span className="font-mono tabular-nums">{hospital.phone}</span>
              <span className="text-xs text-slate-400">(demonstration contact)</span>
            </div>
            <div className="flex items-center gap-2.5">
              <Mail className="w-4 h-4 text-blue-600 shrink-0" aria-hidden="true" />
              <span>{hospital.email}</span>
            </div>
          </div>

          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900 mb-3">
              Bed Availability by Category (Demonstration Data)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                { label: 'General Beds', data: hospital.beds.general, desc: 'Standard inpatient ward' },
                { label: 'ICU Beds', data: hospital.beds.icu, desc: 'Intensive critical care' },
                { label: 'Emergency Beds', data: hospital.beds.emergency, desc: 'Urgent triage & trauma' },
              ].map((item) => (
                <div key={item.label} className="border border-slate-200 rounded-xl p-4 bg-slate-50/70">
                  <div className="text-xs font-medium text-slate-600">{item.label}</div>
                  <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900">
                    {item.data.available}
                    <span className="text-sm font-normal text-slate-400">/{item.data.total}</span>
                  </div>
                  <div className="mt-1 text-xs text-slate-500">{item.desc}</div>
                </div>
              ))}
            </div>
          </div>

          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900 mb-3">
              Hospital Facilities
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {hospital.facilities.map((fac) => (
                <div key={fac} className="flex items-center gap-2 text-sm text-slate-700">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                  <span>{fac}</span>
                </div>
              ))}
            </div>
          </div>

          <p className="text-xs text-slate-500 bg-blue-50 border border-blue-200 rounded-lg p-3">
            Bed counts shown above are sample demonstration data and do not confirm live hospital capacity. Submitting a request creates a <strong>Pending</strong> request for administrator review.
          </p>
        </div>

        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-end gap-2.5">
          {onRouteOnMap && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onRouteOnMap(hospital);
              }}
              className="mr-auto inline-flex items-center gap-1.5 h-10 px-4 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-800 text-sm font-medium cursor-pointer"
            >
              <Route className="w-4 h-4" aria-hidden="true" />
              Route on Map
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-4 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-sm font-medium cursor-pointer"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onRequestBed(hospital);
            }}
            disabled={hospital.totalAvailable === 0}
            className="h-10 px-5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white text-sm font-semibold cursor-pointer"
          >
            Request Bed
          </button>
        </div>
      </div>
    </div>
  );
}
