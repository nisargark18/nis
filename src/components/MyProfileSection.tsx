import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import {
  AlertCircle,
  BedDouble,
  Check,
  CheckCircle2,
  ClipboardCopy,
  LogOut,
  MapPin,
  Navigation,
  RefreshCw,
  Save,
  Trash2,
  UserCircle2,
} from 'lucide-react';
import type { LiveGpsFix } from './LiveGpsTracker';
import type { BookingRecord, PatientProfileData, ProfileResponse } from '../types';

interface MyProfileSectionProps {
  authToken: string;
  latestGpsFix: LiveGpsFix | null;
  ordersRefreshNonce: number;
  onProfileUpdated: (name: string) => void;
  onJumpToGps: () => void;
  onRequestBed: () => void;
  onSignOut: () => void;
}

const BLOOD_GROUPS = ['', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString([], {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getStatusClasses(status: BookingRecord['status']): string {
  if (status === 'Approved') return 'bg-emerald-50 text-emerald-800 border-emerald-200';
  if (status === 'Rejected') return 'bg-red-50 text-red-800 border-red-200';
  return 'bg-amber-50 text-amber-900 border-amber-200';
}

export function MyProfileSection({
  authToken,
  latestGpsFix,
  ordersRefreshNonce,
  onProfileUpdated,
  onJumpToGps,
  onRequestBed,
  onSignOut,
}: MyProfileSectionProps) {
  const [profile, setProfile] = useState<PatientProfileData | null>(null);
  const [orders, setOrders] = useState<BookingRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  // Editable patient form
  const [fullName, setFullName] = useState('');
  const [age, setAge] = useState('');
  const [bloodGroup, setBloodGroup] = useState('');
  const [city, setCity] = useState('');
  const [emergencyContact, setEmergencyContact] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  // GPS saving state
  const [savingGps, setSavingGps] = useState(false);
  const [copiedCoords, setCopiedCoords] = useState(false);

  const loadProfile = useCallback(async () => {
    if (!authToken) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/profile', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.message || 'Unable to load your profile.');
        return;
      }
      const payload = data as ProfileResponse;
      setProfile(payload.profile);
      setOrders(payload.orders);
      setFullName(payload.profile.fullName);
      setAge(payload.profile.age != null ? String(payload.profile.age) : '');
      setBloodGroup(payload.profile.bloodGroup || '');
      setCity(payload.profile.city || '');
      setEmergencyContact(payload.profile.emergencyContact || '');
    } catch {
      setError('Could not reach the server to load your profile.');
    } finally {
      setLoading(false);
    }
  }, [authToken]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile, ordersRefreshNonce]);

  const handleSaveProfile = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setMessage(null);

    const cleanedName = fullName.trim().replace(/\s+/g, ' ');
    if (cleanedName.length < 2) {
      setError('Please enter your full name (at least 2 letters).');
      return;
    }

    setSavingProfile(true);
    try {
      const res = await fetch('/api/profile', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          fullName: cleanedName,
          age: age.trim() === '' ? null : Number(age),
          bloodGroup,
          city: city.trim(),
          emergencyContact: emergencyContact.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.message || 'Could not save patient details.');
        return;
      }
      const updated = data.profile as PatientProfileData;
      setProfile(updated);
      onProfileUpdated(updated.fullName);
      setMessage('Patient profile saved.');
    } catch {
      setError('Network error while saving your profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSaveGps = async () => {
    if (!latestGpsFix) return;
    setError(null);
    setMessage(null);
    setSavingGps(true);
    try {
      const res = await fetch('/api/profile/gps', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          lat: latestGpsFix.lat,
          lng: latestGpsFix.lng,
          accuracy: latestGpsFix.accuracy,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.message || 'Could not save GPS location.');
        return;
      }
      setProfile(data.profile as PatientProfileData);
      setMessage('Current GPS location saved to your profile.');
    } catch {
      setError('Network error while saving GPS location.');
    } finally {
      setSavingGps(false);
    }
  };

  const handleClearSavedGps = async () => {
    setError(null);
    setMessage(null);
    setSavingGps(true);
    try {
      const res = await fetch('/api/profile/gps', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ clear: true }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.message || 'Could not clear saved GPS location.');
        return;
      }
      setProfile(data.profile as PatientProfileData);
      setMessage('Saved GPS location cleared.');
    } catch {
      setError('Network error while clearing saved GPS location.');
    } finally {
      setSavingGps(false);
    }
  };

  const displayedGps = latestGpsFix
    ? {
        lat: latestGpsFix.lat,
        lng: latestGpsFix.lng,
        accuracy: latestGpsFix.accuracy,
        label: latestGpsFix.source === 'gps' ? 'Live GPS Fix (active session)' : 'Manual Starting Point',
        timeLabel: new Date(latestGpsFix.timestamp).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
      }
    : profile?.savedLocation
      ? {
          lat: profile.savedLocation.lat,
          lng: profile.savedLocation.lng,
          accuracy: profile.savedLocation.accuracy,
          label: 'Saved GPS Location',
          timeLabel: formatDateTime(profile.savedLocation.updatedAt),
        }
      : null;

  const handleCopyCoords = async () => {
    if (!displayedGps) return;
    try {
      await navigator.clipboard.writeText(
        `${displayedGps.lat.toFixed(6)}, ${displayedGps.lng.toFixed(6)}`
      );
      setCopiedCoords(true);
      setTimeout(() => setCopiedCoords(false), 1800);
    } catch {
      // Clipboard may be restricted in iframe
    }
  };

  const pendingCount = orders.filter((o) => o.status === 'Pending').length;
  const approvedCount = orders.filter((o) => o.status === 'Approved').length;
  const rejectedCount = orders.filter((o) => o.status === 'Rejected').length;

  const step1Done = Boolean(profile?.fullName && profile?.phone && profile?.city);
  const step2Done = Boolean(displayedGps);
  const step3Done = orders.length > 0;
  const step4Done = approvedCount > 0 || rejectedCount > 0;

  return (
    <section
      id="my-profile"
      className="max-w-6xl mx-auto px-4 sm:px-6 py-12 border-t border-slate-200"
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="max-w-2xl">
          <p className="text-sm font-semibold text-blue-700">Patient Account</p>
          <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            My Profile, Bed Orders &amp; GPS
          </h2>
          <p className="mt-2 text-sm text-slate-600 leading-relaxed">
            Manage your patient details, review your saved GPS location, and track every bed order you submitted in one place.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={loadProfile}
            disabled={loading}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            Refresh
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            Sign Out
          </button>
        </div>
      </div>

      {/* 4-Step Patient Journey */}
      <div className="mt-6 grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          {
            step: 'Step 1',
            title: 'Patient Details',
            desc: step1Done ? 'Profile saved' : 'Add age, city & contact',
            done: step1Done,
          },
          {
            step: 'Step 2',
            title: 'GPS Location',
            desc: step2Done ? 'Location ready' : 'Start Live GPS above',
            done: step2Done,
          },
          {
            step: 'Step 3',
            title: 'Bed Orders',
            desc: step3Done ? `${orders.length} order(s) submitted` : 'No orders yet',
            done: step3Done,
          },
          {
            step: 'Step 4',
            title: 'Status Review',
            desc: step4Done
              ? `${approvedCount} approved · ${rejectedCount} rejected`
              : pendingCount > 0
                ? `${pendingCount} awaiting review`
                : 'Waiting for orders',
            done: step4Done,
          },
        ].map((item) => (
          <div
            key={item.step}
            className={`rounded-xl border p-4 ${
              item.done ? 'bg-blue-50/60 border-blue-200' : 'bg-white border-slate-200'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-blue-700">
                {item.step}
              </span>
              <CheckCircle2
                className={`w-4 h-4 shrink-0 ${item.done ? 'text-emerald-600' : 'text-slate-300'}`}
                aria-hidden="true"
              />
            </div>
            <div className="mt-1 font-display text-sm font-semibold text-slate-900">
              {item.title}
            </div>
            <div className="mt-0.5 text-xs text-slate-600">{item.desc}</div>
          </div>
        ))}
      </div>

      {error && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {message && (
        <div
          role="status"
          className="mt-4 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" aria-hidden="true" />
          <span>{message}</span>
        </div>
      )}

      <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Step 1: Patient Profile Form */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6">
          <div className="flex items-center gap-2.5 pb-4 border-b border-slate-100">
            <UserCircle2 className="w-5 h-5 text-blue-700" aria-hidden="true" />
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900">
                Patient Information
              </h3>
              <p className="text-xs text-slate-500">
                Signed in with phone{' '}
                <span className="font-mono tabular-nums text-slate-700">
                  {profile?.phone || '—'}
                </span>
              </p>
            </div>
          </div>

          <form onSubmit={handleSaveProfile} className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="profile-fullname" className="block text-xs font-semibold text-slate-700 mb-1">
                Full Name
              </label>
              <input
                id="profile-fullname"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Patient full name"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label htmlFor="profile-age" className="block text-xs font-semibold text-slate-700 mb-1">
                Age
              </label>
              <input
                id="profile-age"
                type="number"
                min={0}
                max={125}
                value={age}
                onChange={(e) => setAge(e.target.value)}
                placeholder="Years"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label htmlFor="profile-blood" className="block text-xs font-semibold text-slate-700 mb-1">
                Blood Group
              </label>
              <select
                id="profile-blood"
                value={bloodGroup}
                onChange={(e) => setBloodGroup(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="">Select blood group</option>
                {BLOOD_GROUPS.filter(Boolean).map((bg) => (
                  <option key={bg} value={bg}>
                    {bg}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="profile-city" className="block text-xs font-semibold text-slate-700 mb-1">
                Preferred City
              </label>
              <input
                id="profile-city"
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="e.g. Bengaluru"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label htmlFor="profile-emergency" className="block text-xs font-semibold text-slate-700 mb-1">
                Emergency Contact Phone
              </label>
              <input
                id="profile-emergency"
                type="tel"
                value={emergencyContact}
                onChange={(e) => setEmergencyContact(e.target.value)}
                placeholder="Family or caretaker number"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div className="sm:col-span-2 pt-1 flex items-center justify-end">
              <button
                type="submit"
                disabled={savingProfile || loading}
                className="inline-flex items-center gap-1.5 h-10 px-5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white text-sm font-semibold cursor-pointer transition-colors"
              >
                <Save className="w-4 h-4" aria-hidden="true" />
                {savingProfile ? 'Saving...' : 'Save Patient Details'}
              </button>
            </div>
          </form>
        </div>

        {/* Step 2: GPS Summary Card */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5 pb-4 border-b border-slate-100">
              <MapPin className="w-5 h-5 text-blue-700" aria-hidden="true" />
              <div>
                <h3 className="font-display text-base font-semibold text-slate-900">
                  Patient GPS Location
                </h3>
                <p className="text-xs text-slate-500">
                  Save your location only when you choose to
                </p>
              </div>
            </div>

            {displayedGps ? (
              <div className="mt-4 space-y-3">
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
                  <div className="text-xs font-medium text-blue-700">{displayedGps.label}</div>
                  <div className="mt-1 font-mono text-base font-semibold tabular-nums text-slate-900">
                    {displayedGps.lat.toFixed(5)}, {displayedGps.lng.toFixed(5)}
                  </div>
                  <div className="mt-1.5 text-xs text-slate-500 tabular-nums">
                    {displayedGps.accuracy > 0
                      ? `Accuracy ±${Math.round(displayedGps.accuracy)} m · `
                      : ''}
                    Updated {displayedGps.timeLabel}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleCopyCoords}
                    className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
                  >
                    {copiedCoords ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                        Copied
                      </>
                    ) : (
                      <>
                        <ClipboardCopy className="w-3.5 h-3.5" aria-hidden="true" />
                        Copy Coordinates
                      </>
                    )}
                  </button>

                  {latestGpsFix && (
                    <button
                      type="button"
                      onClick={handleSaveGps}
                      disabled={savingGps}
                      className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white text-xs font-semibold cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" aria-hidden="true" />
                      {savingGps ? 'Saving...' : 'Save to Profile'}
                    </button>
                  )}

                  {profile?.savedLocation && (
                    <button
                      type="button"
                      onClick={handleClearSavedGps}
                      disabled={savingGps}
                      className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-medium cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      Clear Saved
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="mt-4 rounded-xl bg-slate-50 border border-dashed border-slate-300 p-5 text-center">
                <Navigation className="w-6 h-6 text-slate-400 mx-auto" aria-hidden="true" />
                <p className="mt-2 text-xs text-slate-600 leading-relaxed">
                  No GPS location recorded yet. Open Live GPS to capture your current position or pick a starting point on the map.
                </p>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onJumpToGps}
            className="w-full h-10 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-800 text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <Navigation className="w-4 h-4" aria-hidden="true" />
            Open Live GPS Tracker
          </button>
        </div>
      </div>

      {/* Step 3: Patient's Bed Orders */}
      <div className="mt-6 bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <BedDouble className="w-5 h-5 text-blue-700" aria-hidden="true" />
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900">
                My Bed Orders ({orders.length})
              </h3>
              <p className="text-xs text-slate-500">
                Requests submitted under your signed-in account
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onRequestBed}
            className="h-9 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold cursor-pointer transition-colors"
          >
            New Bed Request
          </button>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading your orders...</div>
        ) : orders.length === 0 ? (
          <div className="p-10 text-center">
            <BedDouble className="w-9 h-9 text-slate-300 mx-auto" aria-hidden="true" />
            <p className="mt-2.5 text-sm font-medium text-slate-800">No bed orders yet</p>
            <p className="mt-1 text-xs text-slate-500">
              When you submit a bed request, it will appear here with live Pending, Approved, or Rejected status.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Request ID</th>
                  <th className="py-3 px-4">Patient</th>
                  <th className="py-3 px-4">Hospital</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4 text-right">Beds</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Submitted</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {orders.map((order) => (
                  <tr key={order.id} className="hover:bg-slate-50/80">
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-blue-700 whitespace-nowrap">
                      {order.requestId}
                    </td>
                    <td className="py-3 px-4 text-slate-900">
                      {order.patientName}
                      <span className="block text-xs text-slate-500">Age {order.age}</span>
                    </td>
                    <td className="py-3 px-4 text-slate-800">
                      {order.hospitalName}
                      <span className="block text-xs text-slate-500">{order.city}</span>
                    </td>
                    <td className="py-3 px-4 uppercase text-xs font-medium text-slate-700">
                      {order.bedCategory}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">
                      {order.bedsRequested}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-md border text-xs font-semibold ${getStatusClasses(order.status)}`}
                      >
                        {order.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-500 whitespace-nowrap tabular-nums">
                      {formatDateTime(order.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
