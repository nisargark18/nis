export type BedCategoryKey = 'all' | 'general' | 'icu' | 'emergency';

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
  hospitalType: 'Government' | 'Multi-Specialty' | 'Teaching Hospital' | 'Emergency Centre';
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

export interface RefreshResponse {
  message: string;
  updatedHospitals: number;
  lastUpdated: string;
  isDemoData: true;
  totalAvailableAcrossCities: number;
}
