export type BedCategoryKey = 'all' | 'general' | 'icu' | 'emergency';
export type RequestBedCategory = 'general' | 'icu' | 'emergency';
export type BookingStatus = 'Pending' | 'Approved' | 'Rejected';

export interface BedCount {
  available: number;
  total: number;
}

export interface HospitalRecord {
  id: string;
  name: string;
  city: string;
  state: string;
  area: string;
  address: string;
  phone: string;
  email: string;
  hospitalType: 'Government' | 'Multi-Specialty' | 'Teaching Hospital' | 'Emergency Centre';
  facilities: string[];
  beds: {
    general: BedCount;
    icu: BedCount;
    emergency: BedCount;
  };
  totalAvailable: number;
  totalCapacity: number;
  lastUpdated: string;
  isDemoData: true;
}

export interface HospitalSearchResponse {
  queryCity: string;
  matchedCity: string | null;
  category: BedCategoryKey;
  count: number;
  hospitals: HospitalRecord[];
  summary: {
    totalHospitals: number;
    generalAvailable: number;
    icuAvailable: number;
    emergencyAvailable: number;
    totalAvailable: number;
  };
  lastUpdated: string;
  isDemoData: true;
  message: string;
}

export interface CitySummary {
  city: string;
  state: string;
  hospitalCount: number;
  totalAvailable: number;
  icuAvailable: number;
  emergencyAvailable: number;
  generalAvailable: number;
  aliases: string[];
}

export interface CitiesResponse {
  count: number;
  cities: CitySummary[];
  lastUpdated: string;
  isDemoData: true;
}

export interface BookingRecord {
  id: number;
  requestId: string;
  hospitalId: string;
  hospitalName: string;
  city: string;
  patientName: string;
  age: number;
  contactNumber: string;
  bedCategory: RequestBedCategory;
  bedsRequested: number;
  notes: string;
  status: BookingStatus;
  createdAt: string;
  updatedAt: string;
}

export interface AdminStatusResponse {
  setupRequired: boolean;
  envPasswordConfigured: boolean;
  authenticated: boolean;
  username: string | null;
  role: string | null;
}

export interface UserProfile {
  id: number;
  fullName: string;
  phone: string;
  role: string;
}

export interface AuthResponse {
  token: string;
  user: UserProfile;
}

export interface SavedGpsLocation {
  lat: number;
  lng: number;
  accuracy: number;
  updatedAt: string;
}

export interface PatientProfileData {
  id: number;
  fullName: string;
  phone: string;
  role: string;
  age: number | null;
  bloodGroup: string;
  city: string;
  emergencyContact: string;
  savedLocation: SavedGpsLocation | null;
  createdAt: string;
  lastLoginAt: string;
}

export interface ProfileResponse {
  profile: PatientProfileData;
  orders: BookingRecord[];
}
