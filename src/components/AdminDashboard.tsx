import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import {
  ShieldCheck,
  LogOut,
  Plus,
  Trash2,
  Check,
  X,
  AlertCircle,
  Save,
} from 'lucide-react';
import type { AdminStatusResponse, BookingRecord, HospitalRecord } from '../types';

interface AdminDashboardProps {
  hospitals: HospitalRecord[];
  onDataChanged: () => void;
}

export function AdminDashboard({ hospitals, onDataChanged }: AdminDashboardProps) {
  const [status, setStatus] = useState<AdminStatusResponse | null>(null);
  // Session token kept strictly in JS/React memory (never localStorage or sessionStorage)
  const [token, setToken] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'requests' | 'hospitals'>('requests');

  // Auth forms
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  // Admin data
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [adminMessage, setAdminMessage] = useState<string | null>(null);
  const [adminError, setAdminError] = useState<string | null>(null);

  // New hospital form
  const [newName, setNewName] = useState('');
  const [newCity, setNewCity] = useState('Bengaluru');
  const [newArea, setNewArea] = useState('');
  const [newAddress, setNewAddress] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newType, setNewType] = useState<'Government' | 'Multi-Specialty' | 'Teaching Hospital' | 'Emergency Centre'>('Multi-Specialty');
  const [newGenAvail, setNewGenAvail] = useState('15');
  const [newGenTotal, setNewGenTotal] = useState('50');
  const [newIcuAvail, setNewIcuAvail] = useState('3');
  const [newIcuTotal, setNewIcuTotal] = useState('10');
  const [newEmAvail, setNewEmAvail] = useState('4');
  const [newEmTotal, setNewEmTotal] = useState('10');

  // Inline bed edit state
  const [editingBedsId, setEditingBedsId] = useState<string | null>(null);
  const [editBeds, setEditBeds] = useState({
    generalAvailable: 0,
    generalTotal: 0,
    icuAvailable: 0,
    icuTotal: 0,
    emergencyAvailable: 0,
    emergencyTotal: 0,
  });

  const loadStatus = useCallback(async (bearer: string) => {
    try {
      const headers: Record<string, string> = {};
      if (bearer) headers.Authorization = `Bearer ${bearer}`;
      const res = await fetch('/api/admin/status', { headers });
      if (!res.ok) return;
      const data: AdminStatusResponse = await res.json();
      setStatus(data);
    } catch {
      // Ignore transient error
    }
  }, []);

  const loadBookings = useCallback(async (bearer: string) => {
    if (!bearer) return;
    try {
      const res = await fetch('/api/admin/bookings', {
        headers: { Authorization: `Bearer ${bearer}` },
      });
      if (!res.ok) return;
      const data = await res.json();
      setBookings(data.bookings as BookingRecord[]);
    } catch {
      // Handled via UI notice
    }
  }, []);

  useEffect(() => {
    loadStatus(token);
  }, [loadStatus, token]);

  useEffect(() => {
    if (token && status?.authenticated) {
      loadBookings(token);
    }
  }, [token, status?.authenticated, loadBookings]);

  const handleSetup = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthBusy(true);
    try {
      const res = await fetch('/api/admin/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.message || 'Could not complete admin setup.');
        return;
      }
      setToken(data.token);
      setPassword('');
      await loadStatus(data.token);
      await loadBookings(data.token);
    } catch {
      setAuthError('Network error during setup.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthBusy(true);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.message || 'Invalid credentials.');
        return;
      }
      setToken(data.token);
      setPassword('');
      await loadStatus(data.token);
      await loadBookings(data.token);
    } catch {
      setAuthError('Network error during sign-in.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogout = async () => {
    try {
      await fetch('/api/admin/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
    } catch {
      // Ignore
    }
    setToken('');
    setBookings([]);
    await loadStatus('');
  };

  const handleBookingDecision = async (bookingId: number, newStatus: 'Approved' | 'Rejected') => {
    setAdminError(null);
    setAdminMessage(null);
    try {
      const res = await fetch(`/api/admin/bookings/${bookingId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status: newStatus }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAdminError(data.message || 'Could not update booking.');
        return;
      }
      setAdminMessage(data.message);
      await loadBookings(token);
      onDataChanged();
    } catch {
      setAdminError('Network error updating booking.');
    }
  };

  const handleAddHospital = async (e: FormEvent) => {
    e.preventDefault();
    setAdminError(null);
    setAdminMessage(null);
    try {
      const res = await fetch('/api/admin/hospitals', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: newName,
          city: newCity,
          area: newArea || newCity,
          address: newAddress,
          phone: newPhone,
          hospitalType: newType,
          generalAvailable: Number(newGenAvail),
          generalTotal: Number(newGenTotal),
          icuAvailable: Number(newIcuAvail),
          icuTotal: Number(newIcuTotal),
          emergencyAvailable: Number(newEmAvail),
          emergencyTotal: Number(newEmTotal),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAdminError(data.message || 'Failed to add hospital.');
        return;
      }
      setAdminMessage(data.message);
      setNewName('');
      setNewArea('');
      setNewAddress('');
      setNewPhone('');
      onDataChanged();
    } catch {
      setAdminError('Network error adding hospital.');
    }
  };

  const startEditBeds = (h: HospitalRecord) => {
    setEditingBedsId(h.id);
    setEditBeds({
      generalAvailable: h.beds.general.available,
      generalTotal: h.beds.general.total,
      icuAvailable: h.beds.icu.available,
      icuTotal: h.beds.icu.total,
      emergencyAvailable: h.beds.emergency.available,
      emergencyTotal: h.beds.emergency.total,
    });
  };

  const saveEditBeds = async (hospitalId: string) => {
    setAdminError(null);
    setAdminMessage(null);
    try {
      const res = await fetch(`/api/admin/hospitals/${hospitalId}/beds`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(editBeds),
      });
      const data = await res.json();
      if (!res.ok) {
        setAdminError(data.message || 'Could not update beds.');
        return;
      }
      setAdminMessage(data.message);
      setEditingBedsId(null);
      onDataChanged();
    } catch {
      setAdminError('Network error saving bed counts.');
    }
  };

  const handleDeleteHospital = async (hospitalId: string) => {
    setAdminError(null);
    setAdminMessage(null);
    try {
      const res = await fetch(`/api/admin/hospitals/${hospitalId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) {
        setAdminError(data.message || 'Could not delete hospital.');
        return;
      }
      setAdminMessage(data.message);
      onDataChanged();
    } catch {
      setAdminError('Network error deleting hospital.');
    }
  };

  return (
    <section id="admin" className="max-w-6xl mx-auto px-4 sm:px-6 py-12 border-t border-slate-200">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="max-w-2xl">
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Hospital Admin Dashboard
          </h2>
          <p className="mt-2 text-slate-600">
            Authorised administrators can review incoming bed requests, approve or reject availability, and update hospital records and bed counts.
          </p>
        </div>

        {status?.authenticated && (
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-2 h-10 px-4 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Sign Out ({status.username})
          </button>
        )}
      </div>

      {!status?.authenticated ? (
        <div className="mt-6 max-w-md bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center gap-2.5 text-blue-700 font-semibold mb-1">
            <ShieldCheck className="w-5 h-5" aria-hidden="true" />
            <span>
              {status?.setupRequired ? 'First-Run Admin Setup' : 'Administrator Sign In'}
            </span>
          </div>
          <p className="text-xs text-slate-500 mb-5">
            {status?.setupRequired
              ? 'No admin account has been configured yet. Create the first administrator password to protect this dashboard.'
              : 'Enter your administrator credentials to manage hospitals and approve patient bed requests.'}
          </p>

          <form onSubmit={status?.setupRequired ? handleSetup : handleLogin} className="space-y-3.5">
            {!status?.envPasswordConfigured && (
              <div>
                <label htmlFor="admin-user" className="block text-xs font-semibold text-slate-700 mb-1">
                  Admin Username
                </label>
                <input
                  id="admin-user"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            )}

            <div>
              <label htmlFor="admin-pass" className="block text-xs font-semibold text-slate-700 mb-1">
                {status?.setupRequired ? 'Choose Admin Password (8+ chars)' : 'Password'}
              </label>
              <input
                id="admin-pass"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={status?.setupRequired ? 8 : 1}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            {authError && (
              <p role="alert" className="flex items-center gap-1.5 text-xs text-red-700">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{authError}</span>
              </p>
            )}

            <button
              type="submit"
              disabled={authBusy}
              className="w-full h-10 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
            >
              {authBusy
                ? 'Please wait...'
                : status?.setupRequired
                  ? 'Create Admin & Sign In'
                  : 'Sign In'}
            </button>
          </form>
        </div>
      ) : (
        <div className="mt-6 space-y-6">
          <div className="flex items-center justify-between flex-wrap gap-3 border-b border-slate-200 pb-4">
            <div className="inline-flex p-1 bg-slate-200/70 rounded-lg gap-1">
              <button
                type="button"
                onClick={() => setActiveTab('requests')}
                className={`px-4 py-1.5 rounded-md text-sm font-medium cursor-pointer ${
                  activeTab === 'requests' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
                }`}
              >
                Booking Requests ({bookings.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('hospitals')}
                className={`px-4 py-1.5 rounded-md text-sm font-medium cursor-pointer ${
                  activeTab === 'hospitals' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
                }`}
              >
                Manage Hospitals ({hospitals.length})
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                loadBookings(token);
                onDataChanged();
              }}
              className="text-xs font-semibold text-blue-700 hover:text-blue-900 cursor-pointer"
            >
              Reload Admin Data
            </button>
          </div>

          {adminMessage && (
            <div className="px-4 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-800">
              {adminMessage}
            </div>
          )}
          {adminError && (
            <div role="alert" className="px-4 py-2.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
              {adminError}
            </div>
          )}

          {activeTab === 'requests' ? (
            <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
              {bookings.length === 0 ? (
                <p className="p-8 text-center text-sm text-slate-500">
                  No bed requests submitted yet. Submit one using the <strong>Request Bed</strong> button on any hospital card.
                </p>
              ) : (
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                      <th className="py-3 px-4">Request ID</th>
                      <th className="py-3 px-4">Patient</th>
                      <th className="py-3 px-4">Hospital</th>
                      <th className="py-3 px-4">Bed Need</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {bookings.map((b) => (
                      <tr key={b.id}>
                        <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">
                          {b.requestId}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-900">{b.patientName} ({b.age})</div>
                          <div className="text-xs font-mono text-slate-500">{b.contactNumber}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="text-slate-900">{b.hospitalName}</div>
                          <div className="text-xs text-slate-500">{b.city}</div>
                        </td>
                        <td className="py-3 px-4 capitalize text-slate-700 whitespace-nowrap">
                          {b.bedsRequested} × {b.bedCategory}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`text-xs font-semibold ${
                              b.status === 'Approved'
                                ? 'text-emerald-700'
                                : b.status === 'Rejected'
                                  ? 'text-red-700'
                                  : 'text-amber-700'
                            }`}
                          >
                            {b.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                          {b.status !== 'Approved' && (
                            <button
                              type="button"
                              onClick={() => handleBookingDecision(b.id, 'Approved')}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" /> Approve
                            </button>
                          )}
                          {b.status !== 'Rejected' && (
                            <button
                              type="button"
                              onClick={() => handleBookingDecision(b.id, 'Rejected')}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-red-200 bg-white hover:bg-red-50 text-red-700 text-xs font-semibold cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" /> Reject
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          ) : (
            <div className="space-y-6">
              <form
                onSubmit={handleAddHospital}
                className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
              >
                <h3 className="font-display text-base font-semibold text-slate-900 flex items-center gap-2">
                  <Plus className="w-4 h-4 text-blue-600" />
                  Add New Hospital Record
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Hospital Name" required className="h-10 px-3 rounded-lg border border-slate-300 text-sm" />
                  <input value={newCity} onChange={(e) => setNewCity(e.target.value)} placeholder="City" required className="h-10 px-3 rounded-lg border border-slate-300 text-sm" />
                  <input value={newArea} onChange={(e) => setNewArea(e.target.value)} placeholder="Area / Locality" className="h-10 px-3 rounded-lg border border-slate-300 text-sm" />
                  <input value={newAddress} onChange={(e) => setNewAddress(e.target.value)} placeholder="Full Address" required className="sm:col-span-2 h-10 px-3 rounded-lg border border-slate-300 text-sm" />
                  <input value={newPhone} onChange={(e) => setNewPhone(e.target.value)} placeholder="Contact Phone" required className="h-10 px-3 rounded-lg border border-slate-300 text-sm" />
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-7 gap-2.5 items-end text-xs">
                  <label className="flex flex-col gap-1">
                    Type
                    <select value={newType} onChange={(e) => setNewType(e.target.value as typeof newType)} className="h-9 px-2 rounded-lg border border-slate-300 bg-white">
                      <option>Multi-Specialty</option>
                      <option>Government</option>
                      <option>Teaching Hospital</option>
                      <option>Emergency Centre</option>
                    </select>
                  </label>
                  <label className="flex flex-col gap-1">Gen Open<input type="number" min={0} value={newGenAvail} onChange={(e) => setNewGenAvail(e.target.value)} className="h-9 px-2 rounded-lg border border-slate-300" /></label>
                  <label className="flex flex-col gap-1">Gen Total<input type="number" min={0} value={newGenTotal} onChange={(e) => setNewGenTotal(e.target.value)} className="h-9 px-2 rounded-lg border border-slate-300" /></label>
                  <label className="flex flex-col gap-1">ICU Open<input type="number" min={0} value={newIcuAvail} onChange={(e) => setNewIcuAvail(e.target.value)} className="h-9 px-2 rounded-lg border border-slate-300" /></label>
                  <label className="flex flex-col gap-1">ICU Total<input type="number" min={0} value={newIcuTotal} onChange={(e) => setNewIcuTotal(e.target.value)} className="h-9 px-2 rounded-lg border border-slate-300" /></label>
                  <label className="flex flex-col gap-1">Em Open<input type="number" min={0} value={newEmAvail} onChange={(e) => setNewEmAvail(e.target.value)} className="h-9 px-2 rounded-lg border border-slate-300" /></label>
                  <label className="flex flex-col gap-1">Em Total<input type="number" min={0} value={newEmTotal} onChange={(e) => setNewEmTotal(e.target.value)} className="h-9 px-2 rounded-lg border border-slate-300" /></label>
                </div>
                <button type="submit" className="h-9 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold cursor-pointer">
                  Add Hospital
                </button>
              </form>

              <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                      <th className="py-3 px-4">Hospital</th>
                      <th className="py-3 px-4">General</th>
                      <th className="py-3 px-4">ICU</th>
                      <th className="py-3 px-4">Emergency</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {hospitals.map((h) => {
                      const isEditing = editingBedsId === h.id;
                      return (
                        <tr key={h.id}>
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-900">{h.name}</div>
                            <div className="text-xs text-slate-500">{h.city} · {h.phone}</div>
                          </td>
                          {isEditing ? (
                            <>
                              <td className="py-3 px-4 whitespace-nowrap">
                                <input type="number" min={0} value={editBeds.generalAvailable} onChange={(e) => setEditBeds((p) => ({ ...p, generalAvailable: Number(e.target.value) }))} className="w-14 h-8 px-1.5 border border-slate-300 rounded text-xs" />
                                <span className="mx-1 text-slate-400">/</span>
                                <input type="number" min={0} value={editBeds.generalTotal} onChange={(e) => setEditBeds((p) => ({ ...p, generalTotal: Number(e.target.value) }))} className="w-14 h-8 px-1.5 border border-slate-300 rounded text-xs" />
                              </td>
                              <td className="py-3 px-4 whitespace-nowrap">
                                <input type="number" min={0} value={editBeds.icuAvailable} onChange={(e) => setEditBeds((p) => ({ ...p, icuAvailable: Number(e.target.value) }))} className="w-14 h-8 px-1.5 border border-slate-300 rounded text-xs" />
                                <span className="mx-1 text-slate-400">/</span>
                                <input type="number" min={0} value={editBeds.icuTotal} onChange={(e) => setEditBeds((p) => ({ ...p, icuTotal: Number(e.target.value) }))} className="w-14 h-8 px-1.5 border border-slate-300 rounded text-xs" />
                              </td>
                              <td className="py-3 px-4 whitespace-nowrap">
                                <input type="number" min={0} value={editBeds.emergencyAvailable} onChange={(e) => setEditBeds((p) => ({ ...p, emergencyAvailable: Number(e.target.value) }))} className="w-14 h-8 px-1.5 border border-slate-300 rounded text-xs" />
                                <span className="mx-1 text-slate-400">/</span>
                                <input type="number" min={0} value={editBeds.emergencyTotal} onChange={(e) => setEditBeds((p) => ({ ...p, emergencyTotal: Number(e.target.value) }))} className="w-14 h-8 px-1.5 border border-slate-300 rounded text-xs" />
                              </td>
                              <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                                <button type="button" onClick={() => saveEditBeds(h.id)} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-blue-600 text-white text-xs font-semibold cursor-pointer">
                                  <Save className="w-3.5 h-3.5" /> Save
                                </button>
                                <button type="button" onClick={() => setEditingBedsId(null)} className="text-xs text-slate-500 cursor-pointer">Cancel</button>
                              </td>
                            </>
                          ) : (
                            <>
                              <td className="py-3 px-4 font-mono text-xs tabular-nums">{h.beds.general.available}/{h.beds.general.total}</td>
                              <td className="py-3 px-4 font-mono text-xs tabular-nums">{h.beds.icu.available}/{h.beds.icu.total}</td>
                              <td className="py-3 px-4 font-mono text-xs tabular-nums">{h.beds.emergency.available}/{h.beds.emergency.total}</td>
                              <td className="py-3 px-4 text-right whitespace-nowrap space-x-3">
                                <button type="button" onClick={() => startEditBeds(h)} className="text-xs font-semibold text-blue-700 hover:text-blue-900 cursor-pointer">
                                  Edit Beds
                                </button>
                                <button type="button" onClick={() => handleDeleteHospital(h.id)} className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 hover:text-red-900 cursor-pointer">
                                  <Trash2 className="w-3.5 h-3.5" /> Delete
                                </button>
                              </td>
                            </>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
