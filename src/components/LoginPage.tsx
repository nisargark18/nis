import { useState } from 'react';
import type { FormEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Navigation,
  Phone,
  Search,
  ShieldCheck,
  User,
} from 'lucide-react';
import { BedFinderLogo } from './BedFinderLogo';
import type { AuthResponse, UserProfile } from '../types';

interface LoginPageProps {
  onAuthSuccess: (token: string, user: UserProfile) => void;
}

const HERO_IMAGE_PATH = '/src/assets/images/hero_hospital_atrium_1797959094645.jpg';

export function LoginPage({ onAuthSuccess }: LoginPageProps) {
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);

    const cleanedName = fullName.trim().replace(/\s+/g, ' ');
    const cleanedPhone = phone.trim();
    const digitsOnly = cleanedPhone.replace(/\D/g, '');

    if (cleanedName.length < 2 || !/^[a-zA-Z\s.'\-]+$/.test(cleanedName)) {
      setError('Please enter your full name using letters (at least 2 characters).');
      return;
    }
    if (digitsOnly.length < 10 || digitsOnly.length > 15 || !/^[0-9+\s()\-]+$/.test(cleanedPhone)) {
      setError('Please enter a valid phone number (10 to 15 digits).');
      return;
    }

    setBusy(true);
    try {
      const res = await fetch('/api/auth/phone-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: cleanedName,
          phone: cleanedPhone,
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        setError(data.message || 'Could not continue right now. Please try again.');
        return;
      }

      const auth = data as AuthResponse;
      onAuthSuccess(auth.token, auth.user);
    } catch {
      setError('Unable to reach the BedFinder server. Please check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:grid lg:grid-cols-12">
      {/* Left Brand Panel */}
      <aside className="relative lg:col-span-6 bg-blue-700 text-white overflow-hidden flex flex-col justify-between p-8 sm:p-12">
        {!imageFailed && (
          <img
            src={HERO_IMAGE_PATH}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            onError={() => setImageFailed(true)}
            className="absolute inset-0 w-full h-full object-cover opacity-20 mix-blend-luminosity"
          />
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-br from-blue-800/95 via-blue-700/90 to-sky-600/85"
        />

        <div className="relative z-10 flex items-center gap-3">
          <div className="bg-white/95 p-1.5 rounded-xl shadow-sm">
            <BedFinderLogo className="w-8 h-8" />
          </div>
          <div>
            <span className="font-display text-xl font-bold tracking-tight">BedFinder</span>
            <p className="text-xs text-blue-100">Smart Hospital Bed Search &amp; Booking</p>
          </div>
        </div>

        <div className="relative z-10 my-10 lg:my-0 max-w-lg">
          <h1
            className="font-display font-bold tracking-tight leading-[1.15]"
            style={{ fontSize: 'clamp(1.85rem, 3.2vw, 2.75rem)', textWrap: 'balance' }}
          >
            Find open hospital beds and route with confidence
          </h1>
          <p className="mt-4 text-sm sm:text-base text-blue-100 leading-relaxed">
            Enter your name and phone number to compare General, ICU, and Emergency beds across cities, track your live GPS position to nearby hospitals, and request beds online.
          </p>

          <div className="mt-8 space-y-4 text-sm text-blue-50">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg bg-white/15 shrink-0">
                <Search className="w-4 h-4 text-white" aria-hidden="true" />
              </div>
              <div>
                <p className="font-semibold text-white">City-based hospital search</p>
                <p className="text-xs text-blue-100 mt-0.5">
                  Strict results for Bengaluru, Tumakuru, Mysuru, Mangaluru, and Hubballi.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg bg-white/15 shrink-0">
                <Navigation className="w-4 h-4 text-white" aria-hidden="true" />
              </div>
              <div>
                <p className="font-semibold text-white">Live GPS &amp; driving routes</p>
                <p className="text-xs text-blue-100 mt-0.5">
                  Locate nearby hospitals and check estimated travel time when needed.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg bg-white/15 shrink-0">
                <ShieldCheck className="w-4 h-4 text-white" aria-hidden="true" />
              </div>
              <div>
                <p className="font-semibold text-white">Request tracking &amp; status updates</p>
                <p className="text-xs text-blue-100 mt-0.5">
                  Receive a unique request ID to check Pending, Approved, or Rejected status.
                </p>
              </div>
            </div>
          </div>
        </div>

        <p className="relative z-10 text-xs text-blue-100/90 leading-relaxed">
          All hospital bed counts inside BedFinder are demonstration data and do not confirm live hospital capacity.
        </p>
      </aside>

      {/* Right Phone & Name Login Card */}
      <main className="lg:col-span-6 flex items-center justify-center p-6 sm:p-10 lg:p-12">
        <div className="w-full max-w-md">
          <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-6 sm:p-8">
            <div className="mb-6">
              <h2 className="font-display text-2xl font-bold text-slate-900">
                Continue to BedFinder
              </h2>
              <p className="mt-1.5 text-sm text-slate-600">
                Enter your full name and phone number to search hospital beds and use live GPS.
              </p>
            </div>

            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              <div>
                <label htmlFor="auth-fullname" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Full Name
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                  <input
                    id="auth-fullname"
                    type="text"
                    autoComplete="name"
                    value={fullName}
                    onChange={(e) => {
                      setFullName(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="Enter your full name"
                    className="w-full h-11 pl-10 pr-3.5 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="auth-phone" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Phone Number
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                  <input
                    id="auth-phone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    value={phone}
                    onChange={(e) => {
                      setPhone(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="e.g. 98765 43210"
                    className="w-full h-11 pl-10 pr-3.5 rounded-lg border border-slate-300 bg-white text-sm font-mono tabular-nums text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>

              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs sm:text-sm text-red-800"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full h-11 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed transition-colors"
              >
                <span>{busy ? 'Opening BedFinder...' : 'Continue to BedFinder'}</span>
                {!busy && <ArrowRight className="w-4 h-4" aria-hidden="true" />}
              </button>
            </form>

            <p className="mt-5 text-center text-xs text-slate-500 leading-relaxed">
              No email or password required. Your name and phone number are used for this session and to pre-fill bed requests.
            </p>
          </div>

          <p className="mt-4 text-center text-xs text-slate-500">
            Hospital administrators can sign in separately from the Admin section inside the app.
          </p>
        </div>
      </main>
    </div>
  );
}
