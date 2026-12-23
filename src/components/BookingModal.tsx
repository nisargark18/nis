import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { X, AlertCircle, CheckCircle2, Copy, Check } from 'lucide-react';
import type { BookingRecord, HospitalRecord, RequestBedCategory } from '../types';

interface BookingModalProps {
  open: boolean;
  hospitals: HospitalRecord[];
  initialHospital: HospitalRecord | null;
  authToken: string;
  defaultUser?: { fullName: string; phone: string } | null;
  onClose: () => void;
  onBookingCreated: (booking: BookingRecord) => void;
}

export function BookingModal({
  open,
  hospitals,
  initialHospital,
  authToken,
  defaultUser,
  onClose,
  onBookingCreated,
}: BookingModalProps) {
  const [hospitalId, setHospitalId] = useState('');
  const [patientName, setPatientName] = useState('');
  const [age, setAge] = useState('35');
  const [contactNumber, setContactNumber] = useState('');
  const [bedCategory, setBedCategory] = useState<RequestBedCategory>('general');
  const [bedsRequested, setBedsRequested] = useState('1');
  const [notes, setNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<BookingRecord | null>(null);
  const [copiedId, setCopiedId] = useState(false);

  useEffect(() => {
    if (open) {
      const target = initialHospital || hospitals[0] || null;
      setHospitalId(target?.id ?? '');
      if (defaultUser) {
        setPatientName((prev) => prev || defaultUser.fullName);
        setContactNumber((prev) => prev || defaultUser.phone);
      }
      setBedCategory('general');
      setBedsRequested('1');
      setErrorMsg(null);
      setConfirmation(null);
      setCopiedId(false);
    }
  }, [open, initialHospital, hospitals, defaultUser]);

  if (!open) return null;

  const selectedHospital = hospitals.find((h) => h.id === hospitalId) ?? null;
  const availableInCategory = selectedHospital
    ? selectedHospital.beds[bedCategory].available
    : 0;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!hospitalId) {
      setErrorMsg('Please select a hospital.');
      return;
    }
    if (patientName.trim().length < 2) {
      setErrorMsg('Please enter the patient name (at least 2 characters).');
      return;
    }
    const parsedAge = Number(age);
    if (!Number.isInteger(parsedAge) || parsedAge < 0 || parsedAge > 125) {
      setErrorMsg('Please enter a valid age between 0 and 125.');
      return;
    }
    if (contactNumber.replace(/\D/g, '').length < 8) {
      setErrorMsg('Please enter a valid contact phone number.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/bookings', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({
          hospitalId,
          patientName: patientName.trim(),
          age: parsedAge,
          contactNumber: contactNumber.trim(),
          bedCategory,
          bedsRequested: Number(bedsRequested),
          notes: notes.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.message || 'Could not submit booking request.');
        return;
      }
      setConfirmation(data.booking as BookingRecord);
      onBookingCreated(data.booking as BookingRecord);
      setPatientName('');
      setContactNumber('');
      setNotes('');
    } catch {
      setErrorMsg('Network error while submitting request.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyId = async () => {
    if (!confirmation) return;
    try {
      await navigator.clipboard.writeText(confirmation.requestId);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 1800);
    } catch {
      // Ignore clipboard restriction
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="booking-modal-title"
    >
      <div className="w-full max-w-xl bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <h2 id="booking-modal-title" className="font-display text-xl font-bold text-slate-900">
            {confirmation ? 'Bed Request Submitted' : 'Request a Hospital Bed'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close booking form"
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto">
          {confirmation ? (
            <div className="space-y-5">
              <div className="flex items-start gap-3 p-4 rounded-xl bg-emerald-50 border border-emerald-200">
                <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <p className="font-semibold text-emerald-950">
                    Your request has been saved with status: {confirmation.status}
                  </p>
                  <p className="mt-1 text-sm text-emerald-900">
                    Important: This is <strong>not</strong> a confirmed hospital reservation. An authorised hospital administrator must verify actual bed availability before approving your request.
                  </p>
                </div>
              </div>

              <div className="border border-slate-200 rounded-xl p-4 flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs text-slate-500">Unique Request ID</div>
                  <div className="font-mono text-2xl font-bold text-blue-700 tracking-wide">
                    {confirmation.requestId}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleCopyId}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
                >
                  {copiedId ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                  {copiedId ? 'Copied' : 'Copy ID'}
                </button>
              </div>

              <dl className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <dt className="text-xs text-slate-500">Hospital</dt>
                  <dd className="font-medium text-slate-900">{confirmation.hospitalName}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">City</dt>
                  <dd className="font-medium text-slate-900">{confirmation.city}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Patient</dt>
                  <dd className="font-medium text-slate-900">{confirmation.patientName} ({confirmation.age} yrs)</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Bed Request</dt>
                  <dd className="font-medium text-slate-900 capitalize">
                    {confirmation.bedsRequested} {confirmation.bedCategory} bed(s)
                  </dd>
                </div>
              </dl>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="h-10 px-5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="bk-hospital" className="block text-xs font-semibold text-slate-700 mb-1">
                  Hospital &amp; City
                </label>
                <select
                  id="bk-hospital"
                  value={hospitalId}
                  onChange={(e) => setHospitalId(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  {hospitals.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name} — {h.city} ({h.totalAvailable} open)
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label htmlFor="bk-name" className="block text-xs font-semibold text-slate-700 mb-1">
                    Patient Name
                  </label>
                  <input
                    id="bk-name"
                    type="text"
                    value={patientName}
                    onChange={(e) => setPatientName(e.target.value)}
                    placeholder="Full name"
                    required
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label htmlFor="bk-age" className="block text-xs font-semibold text-slate-700 mb-1">
                    Age
                  </label>
                  <input
                    id="bk-age"
                    type="number"
                    min={0}
                    max={125}
                    value={age}
                    onChange={(e) => setAge(e.target.value)}
                    required
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="bk-phone" className="block text-xs font-semibold text-slate-700 mb-1">
                    Contact Number
                  </label>
                  <input
                    id="bk-phone"
                    type="tel"
                    value={contactNumber}
                    onChange={(e) => setContactNumber(e.target.value)}
                    placeholder="e.g. 9876543210"
                    required
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label htmlFor="bk-city" className="block text-xs font-semibold text-slate-700 mb-1">
                    City
                  </label>
                  <input
                    id="bk-city"
                    type="text"
                    value={selectedHospital?.city ?? ''}
                    readOnly
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-slate-50 text-slate-600 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="bk-category" className="block text-xs font-semibold text-slate-700 mb-1">
                    Bed Category
                  </label>
                  <select
                    id="bk-category"
                    value={bedCategory}
                    onChange={(e) => setBedCategory(e.target.value as RequestBedCategory)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    <option value="general">
                      General ({selectedHospital?.beds.general.available ?? 0} open)
                    </option>
                    <option value="icu">
                      ICU ({selectedHospital?.beds.icu.available ?? 0} open)
                    </option>
                    <option value="emergency">
                      Emergency ({selectedHospital?.beds.emergency.available ?? 0} open)
                    </option>
                  </select>
                </div>
                <div>
                  <label htmlFor="bk-count" className="block text-xs font-semibold text-slate-700 mb-1">
                    Number of Beds (1–5)
                  </label>
                  <input
                    id="bk-count"
                    type="number"
                    min={1}
                    max={Math.max(1, Math.min(5, availableInCategory || 1))}
                    value={bedsRequested}
                    onChange={(e) => setBedsRequested(e.target.value)}
                    required
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="bk-notes" className="block text-xs font-semibold text-slate-700 mb-1">
                  Additional Information (optional)
                </label>
                <textarea
                  id="bk-notes"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional symptom summary or arrival note"
                  className="w-full p-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <p className="text-xs text-slate-600 bg-blue-50 border border-blue-200 rounded-lg p-3">
                Submitting creates a <strong>Pending</strong> request only. An authorised hospital administrator must verify live capacity before confirming any reservation.
              </p>

              {errorMsg && (
                <p role="alert" className="flex items-center gap-2 text-sm text-red-700">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMsg}</span>
                </p>
              )}

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="h-10 px-4 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting || availableInCategory === 0}
                  className="h-10 px-5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white text-sm font-semibold cursor-pointer"
                >
                  {submitting ? 'Submitting...' : 'Submit Request'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
