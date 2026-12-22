import { useState } from 'react';
import type { FormEvent } from 'react';
import { Search, AlertCircle, Clock, CheckCircle2, XCircle } from 'lucide-react';
import type { BookingRecord } from '../types';

interface MyRequestsSectionProps {
  recentRequestIds: string[];
}

function statusMeta(status: BookingRecord['status']) {
  if (status === 'Approved') {
    return {
      icon: CheckCircle2,
      textClass: 'text-emerald-700',
      label: 'Approved',
    };
  }
  if (status === 'Rejected') {
    return {
      icon: XCircle,
      textClass: 'text-red-700',
      label: 'Rejected',
    };
  }
  return {
    icon: Clock,
    textClass: 'text-amber-700',
    label: 'Pending Review',
  };
}

export function MyRequestsSection({ recentRequestIds }: MyRequestsSectionProps) {
  const [requestIdInput, setRequestIdInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [booking, setBooking] = useState<BookingRecord | null>(null);

  const lookupRequest = async (rawId: string) => {
    const cleaned = rawId.trim().toUpperCase();
    if (!cleaned) {
      setErrorMsg('Please enter your Request ID (for example, BF-2026-A1B2C3).');
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    setBooking(null);
    try {
      const res = await fetch(`/api/bookings/${encodeURIComponent(cleaned)}`);
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.message || 'Request ID not found.');
        return;
      }
      setBooking(data.booking as BookingRecord);
    } catch {
      setErrorMsg('Unable to check booking status right now.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    lookupRequest(requestIdInput);
  };

  return (
    <section id="my-requests" className="max-w-6xl mx-auto px-4 sm:px-6 py-12 border-t border-slate-200">
      <div className="max-w-2xl">
        <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
          My Bed Requests
        </h2>
        <p className="mt-2 text-slate-600">
          Enter your unique Request ID to check whether an administrator has approved or rejected your bed request. Contact numbers are masked here for patient privacy.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="mt-6 flex flex-col sm:flex-row gap-2.5 max-w-xl">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
          <label htmlFor="track-request-input" className="sr-only">
            Request ID
          </label>
          <input
            id="track-request-input"
            type="text"
            value={requestIdInput}
            onChange={(e) => setRequestIdInput(e.target.value)}
            placeholder="e.g. BF-2026-A1B2C3"
            className="w-full h-11 pl-10 pr-3 rounded-lg border border-slate-300 bg-white font-mono text-sm uppercase focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="h-11 px-6 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-semibold whitespace-nowrap cursor-pointer"
        >
          {loading ? 'Checking...' : 'Check Status'}
        </button>
      </form>

      {recentRequestIds.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
          <span className="text-slate-500">Submitted this session:</span>
          {recentRequestIds.map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setRequestIdInput(id);
                lookupRequest(id);
              }}
              className="px-2.5 py-1 rounded-md border border-slate-200 bg-white hover:bg-blue-50 text-blue-700 font-mono font-medium cursor-pointer"
            >
              {id}
            </button>
          ))}
        </div>
      )}

      {errorMsg && (
        <p role="alert" className="mt-4 flex items-center gap-2 text-sm text-red-700">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </p>
      )}

      {booking && (() => {
        const meta = statusMeta(booking.status);
        const StatusIcon = meta.icon;
        return (
          <div className="mt-6 bg-white border border-slate-200 rounded-xl p-6 max-w-2xl">
            <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-100">
              <div>
                <div className="text-xs text-slate-500">Request ID</div>
                <div className="font-mono text-xl font-bold text-slate-900">{booking.requestId}</div>
              </div>
              <div className={`inline-flex items-center gap-1.5 text-sm font-semibold ${meta.textClass}`}>
                <StatusIcon className="w-4 h-4" aria-hidden="true" />
                <span>{meta.label}</span>
              </div>
            </div>

            <dl className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div>
                <dt className="text-xs text-slate-500">Hospital</dt>
                <dd className="font-semibold text-slate-900">{booking.hospitalName}</dd>
                <dd className="text-xs text-slate-500">{booking.city}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Patient</dt>
                <dd className="font-medium text-slate-900">{booking.patientName} · {booking.age} yrs</dd>
                <dd className="text-xs font-mono text-slate-500">Phone: {booking.contactNumber}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Bed Request</dt>
                <dd className="font-medium text-slate-900 capitalize">
                  {booking.bedsRequested} {booking.bedCategory} bed(s)
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Last Updated</dt>
                <dd className="font-mono text-xs text-slate-700">
                  {new Date(booking.updatedAt).toLocaleString()}
                </dd>
              </div>
            </dl>

            <p className="mt-4 text-xs text-slate-500">
              Note: A Pending request is not a confirmed hospital reservation. Contact the hospital directly after approval.
            </p>
          </div>
        );
      })()}
    </section>
  );
}
