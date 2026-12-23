import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import {
  AlertCircle,
  Building2,
  RefreshCw,
  Search,
  Info,
  X,
  ArrowRight,
  Mail,
  Phone,
  LogOut,
} from 'lucide-react';
import { BedFinderLogo } from './components/BedFinderLogo';
import { HospitalCard } from './components/HospitalCard';
import { HospitalDetailsModal } from './components/HospitalDetailsModal';
import { BookingModal } from './components/BookingModal';
import { MyRequestsSection } from './components/MyRequestsSection';
import { AdminDashboard } from './components/AdminDashboard';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { LiveGpsTracker } from './components/LiveGpsTracker';
import type { LiveGpsFix, RouteDestinationTarget } from './components/LiveGpsTracker';
import { LoginPage } from './components/LoginPage';
import { MyProfileSection } from './components/MyProfileSection';
import type {
  BedCategoryKey,
  BookingRecord,
  CitiesResponse,
  CitySummary,
  HospitalRecord,
  HospitalSearchResponse,
  UserProfile,
} from './types';

const HERO_IMAGE_PATH = '/src/assets/images/hero_hospital_atrium_1797959094645.jpg';

const CATEGORY_TABS: Array<{ key: BedCategoryKey; label: string }> = [
  { key: 'all', label: 'All Beds' },
  { key: 'general', label: 'General' },
  { key: 'icu', label: 'ICU' },
  { key: 'emergency', label: 'Emergency' },
];

function validateCityInput(value: string): { valid: boolean; cleaned: string; error?: string } {
  const cleaned = value.trim().replace(/\s+/g, ' ');
  if (cleaned.length === 0) return { valid: true, cleaned: '' };
  if (cleaned.length < 2) {
    return { valid: false, cleaned, error: 'Please enter at least 2 characters for the city name.' };
  }
  if (cleaned.length > 60) {
    return { valid: false, cleaned, error: 'City name must be 60 characters or fewer.' };
  }
  if (!/^[a-zA-Z\s.\-]+$/.test(cleaned)) {
    return { valid: false, cleaned, error: 'City name should only contain letters, spaces, dots, or hyphens.' };
  }
  return { valid: true, cleaned };
}

function formatTimestamp(iso: string | null): string {
  if (!iso) return 'Not loaded yet';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Just now';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export default function App() {
  const [cityInput, setCityInput] = useState('');
  const [activeCity, setActiveCity] = useState('');
  const [activeCategory, setActiveCategory] = useState<BedCategoryKey>('all');

  const [allHospitals, setAllHospitals] = useState<HospitalRecord[]>([]);
  const [hospitals, setHospitals] = useState<HospitalRecord[]>([]);
  const [cities, setCities] = useState<CitySummary[]>([]);
  const [summary, setSummary] = useState({
    totalHospitals: 0,
    generalAvailable: 0,
    icuAvailable: 0,
    emergencyAvailable: 0,
    totalAvailable: 0,
  });
  const [matchedCity, setMatchedCity] = useState<string | null>(null);
  const [resultMessage, setResultMessage] = useState('');
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [networkError, setNetworkError] = useState<string | null>(null);
  const [heroImageFailed, setHeroImageFailed] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Session held strictly in React memory (never persisted in localStorage/sessionStorage)
  const [authToken, setAuthToken] = useState<string>('');
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);

  // Modals & request history
  const [detailsHospital, setDetailsHospital] = useState<HospitalRecord | null>(null);
  const [bookingModalOpen, setBookingModalOpen] = useState(false);
  const [bookingInitialHospital, setBookingInitialHospital] = useState<HospitalRecord | null>(null);
  const [recentRequestIds, setRecentRequestIds] = useState<string[]>([]);
  const [routeDestination, setRouteDestination] = useState<RouteDestinationTarget | null>(null);
  const [latestGpsFix, setLatestGpsFix] = useState<LiveGpsFix | null>(null);
  const [ordersRefreshNonce, setOrdersRefreshNonce] = useState(0);
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);

  useEffect(() => {
    const handleQuota = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuota);
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage((prev) => (prev === msg ? null : prev)), 3000);
  }, []);

  const fetchCities = useCallback(async () => {
    try {
      const res = await fetch('/api/cities');
      if (!res.ok) return;
      const data: CitiesResponse = await res.json();
      setCities(data.cities);
    } catch {
      // Handled by main search
    }
  }, []);

  const fetchAllHospitalsList = useCallback(async () => {
    try {
      const res = await fetch('/api/hospitals?category=all');
      if (!res.ok) return;
      const data: HospitalSearchResponse = await res.json();
      setAllHospitals(data.hospitals);
    } catch {
      // Ignore
    }
  }, []);

  const fetchHospitals = useCallback(async (city: string, category: BedCategoryKey) => {
    setLoading(true);
    setNetworkError(null);
    try {
      const params = new URLSearchParams();
      if (city) params.set('city', city);
      params.set('category', category);

      const res = await fetch(`/api/hospitals?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) {
        setValidationError(data.message || 'Please enter a valid city name.');
        setLoading(false);
        return;
      }

      const payload = data as HospitalSearchResponse;
      setHospitals(payload.hospitals);
      setSummary(payload.summary);
      setMatchedCity(payload.matchedCity);
      setResultMessage(payload.message);
      setLastUpdated(payload.lastUpdated);
      setValidationError(null);
    } catch {
      setNetworkError('Unable to connect to the BedFinder backend API.');
      setHospitals([]);
    } finally {
      setLoading(false);
    }
  }, []);

  const reloadEverything = useCallback(async () => {
    await Promise.all([
      fetchCities(),
      fetchAllHospitalsList(),
      fetchHospitals(activeCity, activeCategory),
    ]);
  }, [fetchCities, fetchAllHospitalsList, fetchHospitals, activeCity, activeCategory]);

  useEffect(() => {
    fetchCities();
    fetchAllHospitalsList();
    fetchHospitals('', 'all');
  }, [fetchCities, fetchAllHospitalsList, fetchHospitals]);

  const handleSearchSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const check = validateCityInput(cityInput);
    if (!check.valid) {
      setValidationError(check.error || 'Invalid city name.');
      return;
    }
    if (!check.cleaned) {
      setValidationError('Please enter a city name such as Bengaluru, Tumakuru, or Mysuru.');
      return;
    }
    setValidationError(null);
    setActiveCity(check.cleaned);
    fetchHospitals(check.cleaned, activeCategory);
    document.getElementById('results')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleSelectCity = (city: string) => {
    setCityInput(city);
    setActiveCity(city);
    setValidationError(null);
    fetchHospitals(city, activeCategory);
    document.getElementById('results')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleShowAllCities = () => {
    setCityInput('');
    setActiveCity('');
    setValidationError(null);
    fetchHospitals('', activeCategory);
  };

  const handleCategoryChange = (category: BedCategoryKey) => {
    setActiveCategory(category);
    fetchHospitals(activeCity, category);
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    setNetworkError(null);
    try {
      const res = await fetch('/api/hospitals/refresh', {
        method: 'POST',
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
      });
      if (!res.ok) throw new Error('Refresh failed');
      await reloadEverything();
      showToast('Demonstration bed availability updated.');
    } catch {
      setNetworkError('Could not refresh bed availability.');
    } finally {
      setRefreshing(false);
    }
  };

  const handleAuthSuccess = (token: string, user: UserProfile) => {
    setAuthToken(token);
    setCurrentUser(user);
    reloadEverything();
    showToast(`Welcome, ${user.fullName}.`);
  };

  const handleSignOut = async () => {
    try {
      if (authToken) {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${authToken}` },
        });
      }
    } catch {
      // Clear local session regardless of network outcome
    }
    setAuthToken('');
    setCurrentUser(null);
    setBookingModalOpen(false);
    setDetailsHospital(null);
    setRouteDestination(null);
    setLatestGpsFix(null);
  };

  const openBooking = (hospital: HospitalRecord | null) => {
    setBookingInitialHospital(hospital);
    setBookingModalOpen(true);
  };

  const handleBookingCreated = (booking: BookingRecord) => {
    setRecentRequestIds((prev) =>
      prev.includes(booking.requestId) ? prev : [booking.requestId, ...prev]
    );
    setOrdersRefreshNonce((n) => n + 1);
    showToast(`Request ${booking.requestId} submitted (Pending review).`);
  };

  const handleRouteOnMap = (hospital: HospitalRecord) => {
    setRouteDestination({
      id: `dir-${hospital.id}`,
      label: hospital.name,
      address: `${hospital.address}, ${hospital.city}`,
      source: 'directory',
    });
    document.getElementById('live-gps')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  if (!currentUser) {
    return (
      <>
        <LoginPage onAuthSuccess={handleAuthSuccess} />
        <OfflineIndicator />
      </>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {gmpQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}
      {/* Top Bar Contract: Brand wordmark | 5 concise nav links | 1 primary CTA */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="flex items-center gap-2.5 text-lg font-display font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            <BedFinderLogo className="w-8 h-8 shrink-0" />
            <span>BedFinder</span>
          </a>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
          >
            <a href="#results" className="hover:text-blue-700 transition-colors whitespace-nowrap shrink-0">
              Find Hospitals
            </a>
            <a href="#live-gps" className="hover:text-blue-700 transition-colors whitespace-nowrap shrink-0">
              Live GPS
            </a>
            <a href="#my-requests" className="hover:text-blue-700 transition-colors whitespace-nowrap shrink-0">
              My Requests
            </a>
            <a href="#admin" className="hover:text-blue-700 transition-colors whitespace-nowrap shrink-0">
              Admin
            </a>
            <a href="#my-profile" className="hover:text-blue-700 transition-colors whitespace-nowrap shrink-0">
              My Profile
            </a>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleSignOut}
              title={`Signed in as ${currentUser.fullName} (${currentUser.phone})`}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
            <button
              type="button"
              onClick={() => openBooking(hospitals[0] || allHospitals[0] || null)}
              className="h-9 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              Request Bed
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Clear Demonstration Data Banner */}
        <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-5">
          <div
            role="note"
            className="flex items-start gap-3 px-4 py-3 rounded-xl bg-blue-50 border border-blue-200 text-sm text-blue-950"
          >
            <Info className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" aria-hidden="true" />
            <p>
              <strong>Demonstration Data Notice:</strong> All hospitals, phone numbers, and bed counts shown here are sample demonstration records—not real-time hospital availability. Submitting a request creates a <strong>Pending</strong> request until confirmed by an authorised hospital administrator.
            </p>
          </div>
        </div>

        {/* Hero Split */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-8 pb-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            <div className="lg:col-span-7 flex flex-col justify-center">
              <p className="text-sm font-semibold text-blue-700">
                Smart Hospital Bed Search &amp; Booking
              </p>
              <h1
                className="mt-2 font-display font-bold tracking-tight text-slate-900 leading-[1.12]"
                style={{ fontSize: 'clamp(2rem, 3.8vw, 3.1rem)', textWrap: 'balance' }}
              >
                Search available hospital beds and request one online
              </h1>
              <p className="mt-4 text-base text-slate-600 leading-relaxed max-w-xl">
                Compare General, ICU, and Emergency bed availability across hospitals in your city, submit a bed request with a unique tracking ID, and check approval status anytime.
              </p>

              <form onSubmit={handleSearchSubmit} noValidate className="mt-6">
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                    <label htmlFor="city-search-input" className="sr-only">Enter city name</label>
                    <input
                      id="city-search-input"
                      type="text"
                      value={cityInput}
                      onChange={(e) => {
                        setCityInput(e.target.value);
                        if (validationError) setValidationError(null);
                      }}
                      placeholder="Enter city (Bengaluru, Tumakuru, Mysuru)"
                      className="w-full h-11 pl-10 pr-9 rounded-lg border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                    {cityInput && (
                      <button
                        type="button"
                        onClick={handleShowAllCities}
                        aria-label="Clear search"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                  <button
                    type="submit"
                    className="h-11 px-6 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Search
                  </button>
                  <button
                    type="button"
                    onClick={handleShowAllCities}
                    className="h-11 px-4 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    All Cities
                  </button>
                </div>

                {validationError && (
                  <p role="alert" className="mt-2.5 flex items-center gap-1.5 text-sm text-red-700">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{validationError}</span>
                  </p>
                )}
              </form>

              <div className="mt-5 flex flex-wrap items-center gap-2 text-sm">
                <span className="text-slate-500 mr-1">Try city:</span>
                {['Bengaluru', 'Tumakuru', 'Mysuru', 'Mangaluru', 'Hubballi'].map((city) => {
                  const isActive = activeCity.toLowerCase() === city.toLowerCase();
                  return (
                    <button
                      key={city}
                      type="button"
                      onClick={() => handleSelectCity(city)}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        isActive
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-white text-blue-700 border-slate-200 hover:border-blue-300 hover:bg-blue-50'
                      }`}
                    >
                      {city}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="lg:col-span-5 relative rounded-2xl overflow-hidden border border-slate-200 bg-gradient-to-br from-blue-100 via-sky-50 to-white min-h-[260px]">
              {!heroImageFailed ? (
                <img
                  src={HERO_IMAGE_PATH}
                  alt="Modern blue and white hospital glass atrium and reception walkway"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImageFailed(true)}
                  className="w-full h-full lg:h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center">
                  <Building2 className="w-12 h-12 text-blue-600 mb-3" aria-hidden="true" />
                  <p className="font-display font-semibold text-slate-900">BedFinder Platform</p>
                  <p className="text-sm text-slate-600 mt-1">Search, request, and manage demonstration hospital beds</p>
                </div>
              )}
            </div>
          </div>

          {/* 4-Column Total Available Beds Dashboard */}
          <div className="mt-8 grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="text-xs font-medium text-slate-500">Hospitals Matched</div>
              <div className="mt-1 font-mono text-2xl sm:text-3xl font-semibold tabular-nums text-slate-900">
                {summary.totalHospitals}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                {matchedCity || (activeCity ? `No match for "${activeCity}"` : 'All demo cities')}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="text-xs font-medium text-slate-500">General Beds Open</div>
              <div className="mt-1 font-mono text-2xl sm:text-3xl font-semibold tabular-nums text-blue-700">
                {summary.generalAvailable}
              </div>
              <div className="mt-1 text-xs text-slate-500">Standard inpatient wards</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="text-xs font-medium text-slate-500">ICU Beds Open</div>
              <div className="mt-1 font-mono text-2xl sm:text-3xl font-semibold tabular-nums text-slate-900">
                {summary.icuAvailable}
              </div>
              <div className="mt-1 text-xs text-slate-500">Critical care units</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="text-xs font-medium text-slate-500">Emergency Beds Open</div>
              <div className="mt-1 font-mono text-2xl sm:text-3xl font-semibold tabular-nums text-slate-900">
                {summary.emergencyAvailable}
              </div>
              <div className="mt-1 text-xs text-slate-500">24/7 urgent intake (demo)</div>
            </div>
          </div>
        </section>

        {/* Hospital Search Results */}
        <section id="results" className="max-w-6xl mx-auto px-4 sm:px-6 pb-12">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 py-4 border-y border-slate-200">
            <div
              role="tablist"
              aria-label="Filter by bed category"
              className="inline-flex items-center p-1 rounded-lg bg-slate-200/70 gap-1 self-start"
            >
              {CATEGORY_TABS.map((tab) => {
                const isSelected = activeCategory === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => handleCategoryChange(tab.key)}
                    className={`px-3.5 py-1.5 rounded-md text-xs sm:text-sm font-medium whitespace-nowrap cursor-pointer ${
                      isSelected ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="text-xs text-slate-500">
                Updated <span className="font-mono tabular-nums text-slate-700">{formatTimestamp(lastUpdated)}</span>
              </div>
              <PWAInstallButton />
              <button
                type="button"
                onClick={handleRefresh}
                disabled={refreshing}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                {refreshing ? 'Refreshing...' : 'Refresh Availability'}
              </button>
            </div>
          </div>

          {resultMessage && !networkError && !loading && (
            <p className="mt-4 text-sm text-slate-600" aria-live="polite">
              {resultMessage}
            </p>
          )}

          {networkError && (
            <div role="alert" className="mt-6 rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-800 flex items-center justify-between gap-3">
              <span>{networkError}</span>
              <button type="button" onClick={reloadEverything} className="px-4 py-2 rounded-lg bg-red-700 text-white text-xs font-semibold cursor-pointer">
                Retry
              </button>
            </div>
          )}

          {loading ? (
            <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-5" aria-busy="true">
              {[1, 2, 3, 4].map((s) => (
                <div key={s} className="bg-white border border-slate-200 rounded-xl p-5 animate-pulse">
                  <div className="h-3 w-40 bg-slate-200 rounded" />
                  <div className="mt-2 h-5 w-64 bg-slate-200 rounded" />
                  <div className="mt-6 pt-4 border-t border-slate-100 grid grid-cols-3 gap-4">
                    <div className="h-10 bg-slate-100 rounded" />
                    <div className="h-10 bg-slate-100 rounded" />
                    <div className="h-10 bg-slate-100 rounded" />
                  </div>
                </div>
              ))}
            </div>
          ) : !networkError && hospitals.length === 0 ? (
            <div className="mt-6 bg-white border border-slate-200 rounded-xl p-10 text-center">
              <Building2 className="w-10 h-10 text-slate-300 mx-auto" />
              <h2 className="mt-3 font-display text-lg font-semibold text-slate-900">
                No hospitals found
              </h2>
              <p className="mt-1.5 text-sm text-slate-600 max-w-md mx-auto">
                No demonstration hospital records matched &ldquo;{activeCity}&rdquo;. Unrelated cities are never displayed.
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2.5">
                <button type="button" onClick={() => handleSelectCity('Bengaluru')} className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium cursor-pointer">
                  Search Bengaluru
                </button>
                <button type="button" onClick={() => handleSelectCity('Tumakuru')} className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-sm font-medium cursor-pointer">
                  Search Tumakuru
                </button>
                <button type="button" onClick={() => { setCityInput(''); setActiveCity(''); setActiveCategory('all'); fetchHospitals('', 'all'); }} className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-sm font-medium cursor-pointer">
                  Show All Cities
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-5">
              {hospitals.map((hospital) => (
                <HospitalCard
                  key={hospital.id}
                  hospital={hospital}
                  activeCategory={activeCategory}
                  onViewDetails={setDetailsHospital}
                  onRequestBed={(h) => openBooking(h)}
                  onRouteOnMap={handleRouteOnMap}
                />
              ))}
            </div>
          )}
        </section>

        {/* Live GPS Tracking & Nearby Hospital Map */}
        <LiveGpsTracker
          selectedDestination={routeDestination}
          onClearDestination={() => setRouteDestination(null)}
          onSelectDestination={setRouteDestination}
          onPositionChange={setLatestGpsFix}
        />

        {/* Track Requests */}
        <MyRequestsSection recentRequestIds={recentRequestIds} />

        {/* Admin Dashboard */}
        <AdminDashboard hospitals={allHospitals} onDataChanged={reloadEverything} />

        {/* Cities Table */}
        <section id="cities" className="max-w-6xl mx-auto px-4 sm:px-6 py-12 border-t border-slate-200">
          <div className="max-w-2xl">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              Demonstration Cities Coverage
            </h2>
            <p className="mt-2 text-slate-600">
              Select any city to filter strictly to hospitals located there.
            </p>
          </div>
          <div className="mt-6 overflow-x-auto bg-white border border-slate-200 rounded-xl">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">City</th>
                  <th className="py-3 px-4 text-right">Hospitals</th>
                  <th className="py-3 px-4 text-right">General</th>
                  <th className="py-3 px-4 text-right">ICU</th>
                  <th className="py-3 px-4 text-right">Emergency</th>
                  <th className="py-3 px-4 text-right">Total Open</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {cities.map((c) => (
                  <tr key={c.city} className="hover:bg-slate-50/80">
                    <td className="py-3 px-4 font-semibold text-slate-900">
                      {c.city}
                      <span className="block text-xs font-normal text-slate-500">{c.state}</span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{c.hospitalCount}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{c.generalAvailable}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{c.icuAvailable}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{c.emergencyAvailable}</td>
                    <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-blue-700">{c.totalAvailable}</td>
                    <td className="py-3 px-4 text-right">
                      <button type="button" onClick={() => handleSelectCity(c.city)} className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 cursor-pointer">
                        View <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* About & Contact */}
        <section id="about" className="max-w-6xl mx-auto px-4 sm:px-6 py-12 border-t border-slate-200">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div>
              <h2 className="font-display text-2xl font-bold text-slate-900">About BedFinder</h2>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                BedFinder helps patients and families quickly find hospitals by city, compare General, ICU, and Emergency bed availability, and submit structured bed requests with live status tracking. Hospital administrators can review requests and keep bed availability up to date from a dedicated dashboard.
              </p>
              <p className="mt-3 text-xs text-slate-500 leading-relaxed">
                Interactive maps, nearby hospital search, and driving routes use Google Maps Platform and are subject to the{' '}
                <a
                  href="https://maps.google.com/help/terms_maps/?utm_campaign=gmp_mcp_codeassist_v1_aistudio"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline hover:text-blue-700"
                >
                  Google Maps End User Additional Terms of Service
                </a>{' '}
                and{' '}
                <a
                  href="https://policies.google.com/privacy?utm_campaign=gmp_mcp_codeassist_v1_aistudio"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline hover:text-blue-700"
                >
                  Google Privacy Policy
                </a>
                .
              </p>
            </div>
            <div>
              <h2 className="font-display text-2xl font-bold text-slate-900">Contact (Demo Desk)</h2>
              <div className="mt-3 space-y-2 text-sm text-slate-600">
                <div className="flex items-center gap-2">
                  <Mail className="w-4 h-4 text-blue-600" />
                  <span>support.demo@bedfinder.example</span>
                </div>
                <div className="flex items-center gap-2">
                  <Phone className="w-4 h-4 text-blue-600" />
                  <span className="font-mono">080-5550-0000 (Demonstration only)</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* My Profile, Bed Orders & GPS (at the end) */}
        <MyProfileSection
          authToken={authToken}
          latestGpsFix={latestGpsFix}
          ordersRefreshNonce={ordersRefreshNonce}
          onProfileUpdated={(updatedName) => {
            setCurrentUser((prev) => (prev ? { ...prev, fullName: updatedName } : prev));
          }}
          onJumpToGps={() =>
            document.getElementById('live-gps')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
          }
          onRequestBed={() => openBooking(hospitals[0] || allHospitals[0] || null)}
          onSignOut={handleSignOut}
        />
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <BedFinderLogo className="w-5 h-5" />
            <span className="font-semibold text-slate-700">BedFinder</span>
            <span aria-hidden="true">·</span>
            <span>Smart Hospital Bed Search &amp; Booking</span>
          </div>
          <div>All displayed bed counts are demonstration data</div>
        </div>
      </footer>

      <HospitalDetailsModal
        hospital={detailsHospital}
        onClose={() => setDetailsHospital(null)}
        onRequestBed={(h) => openBooking(h)}
        onRouteOnMap={handleRouteOnMap}
      />

      <BookingModal
        open={bookingModalOpen}
        hospitals={allHospitals}
        initialHospital={bookingInitialHospital}
        authToken={authToken}
        defaultUser={currentUser}
        onClose={() => setBookingModalOpen(false)}
        onBookingCreated={handleBookingCreated}
      />

      {toastMessage && (
        <div role="status" aria-live="polite" className="fixed bottom-5 right-5 z-40 px-4 py-2.5 rounded-lg bg-slate-900 text-white text-sm font-medium shadow-lg">
          {toastMessage}
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}
