import express from 'express';
import type { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

type BedCategoryKey = 'all' | 'general' | 'icu' | 'emergency';

interface BedCount {
  available: number;
  total: number;
}

interface HospitalRecord {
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

const CITY_ALIASES: Record<string, string> = {
  bengaluru: 'Bengaluru',
  bangalore: 'Bengaluru',
  blr: 'Bengaluru',
  tumakuru: 'Tumakuru',
  tumkur: 'Tumakuru',
  mysuru: 'Mysuru',
  mysore: 'Mysuru',
  mangaluru: 'Mangaluru',
  mangalore: 'Mangaluru',
  hubballi: 'Hubballi',
  hubli: 'Hubballi',
};

const DISPLAY_ALIASES: Record<string, string[]> = {
  Bengaluru: ['Bangalore', 'BLR'],
  Tumakuru: ['Tumkur'],
  Mysuru: ['Mysore'],
  Mangaluru: ['Mangalore'],
  Hubballi: ['Hubli'],
};

function createHospital(
  raw: Omit<HospitalRecord, 'totalAvailable' | 'totalCapacity' | 'lastUpdated' | 'isDemoData'>,
  timestamp: string
): HospitalRecord {
  const totalAvailable = raw.beds.general.available + raw.beds.icu.available + raw.beds.emergency.available;
  const totalCapacity = raw.beds.general.total + raw.beds.icu.total + raw.beds.emergency.total;
  return {
    ...raw,
    totalAvailable,
    totalCapacity,
    lastUpdated: timestamp,
    isDemoData: true,
  };
}

let lastUpdatedTimestamp = new Date().toISOString();

// Realistic demonstration dataset clearly marked as sample data (not real-time availability).
const hospitalsStore: HospitalRecord[] = [
  // Bengaluru
  createHospital(
    {
      id: 'blr-01',
      name: 'Victoria City Medical Centre',
      city: 'Bengaluru',
      state: 'Karnataka',
      area: 'KR Market',
      address: 'Fort Road, Near KR Market, Bengaluru 560002',
      phone: '080-5550-1001',
      hospitalType: 'Government',
      beds: {
        general: { available: 24, total: 80 },
        icu: { available: 5, total: 18 },
        emergency: { available: 6, total: 16 },
      },
    },
    lastUpdatedTimestamp
  ),
  createHospital(
    {
      id: 'blr-02',
      name: 'Indiranagar Multi-Specialty Hospital',
      city: 'Bengaluru',
      state: 'Karnataka',
      area: 'Indiranagar',
      address: '100 Feet Road, HAL 2nd Stage, Indiranagar, Bengaluru 560038',
      phone: '080-5550-1024',
      hospitalType: 'Multi-Specialty',
      beds: {
        general: { available: 14, total: 55 },
        icu: { available: 2, total: 14 },
        emergency: { available: 4, total: 10 },
      },
    },
    lastUpdatedTimestamp
  ),
  createHospital(
    {
      id: 'blr-03',
      name: 'Jayanagar Heart & General Hospital',
      city: 'Bengaluru',
      state: 'Karnataka',
      area: 'Jayanagar',
      address: '4th Block, 11th Main Road, Jayanagar, Bengaluru 560011',
      phone: '080-5550-1048',
      hospitalType: 'Multi-Specialty',
      beds: {
        general: { available: 19, total: 60 },
        icu: { available: 4, total: 12 },
        emergency: { available: 3, total: 12 },
      },
    },
    lastUpdatedTimestamp
  ),
  createHospital(
    {
      id: 'blr-04',
      name: 'Hebbal Trauma & Emergency Centre',
      city: 'Bengaluru',
      state: 'Karnataka',
      area: 'Hebbal',
      address: 'Bellary Road, Opposite Lakefront Park, Hebbal, Bengaluru 560024',
      phone: '080-5550-1072',
      hospitalType: 'Emergency Centre',
      beds: {
        general: { available: 11, total: 40 },
        icu: { available: 0, total: 10 },
        emergency: { available: 5, total: 14 },
      },
    },
    lastUpdatedTimestamp
  ),
  createHospital(
    {
      id: 'blr-05',
      name: 'Shivajinagar Teaching Hospital',
      city: 'Bengaluru',
      state: 'Karnataka',
      area: 'Shivajinagar',
      address: 'Lady Curzon Road, Tasker Town, Bengaluru 560001',
      phone: '080-5550-1095',
      hospitalType: 'Teaching Hospital',
      beds: {
        general: { available: 31, total: 96 },
        icu: { available: 6, total: 20 },
        emergency: { available: 7, total: 18 },
      },
    },
    lastUpdatedTimestamp
  ),

  // Tumakuru
  createHospital(
    {
      id: 'tmk-01',
      name: 'Tumakuru District General Hospital',
      city: 'Tumakuru',
      state: 'Karnataka',
      area: 'MG Road',
      address: 'B.H. Road, Near Town Hall Circle, Tumakuru 572101',
      phone: '0816-555-2001',
      hospitalType: 'Government',
      beds: {
        general: { available: 22, total: 70 },
        icu: { available: 4, total: 14 },
        emergency: { available: 6, total: 14 },
      },
    },
    lastUpdatedTimestamp
  ),
  createHospital(
    {
      id: 'tmk-02',
      name: 'Siddaganga Medical & Research Centre',
      city: 'Tumakuru',
      state: 'Karnataka',
      area: 'Batawadi',
      address: 'Old NH-4 Service Road, Batawadi, Tumakuru 572103',
      phone: '0816-555-2019',
      hospitalType: 'Teaching Hospital',
      beds: {
        general: { available: 18, total: 64 },
        icu: { available: 3, total: 12 },
        emergency: { available: 4, total: 10 },
      },
    },
    lastUpdatedTimestamp
  ),
  createHospital(
    {
      id: 'tmk-03',
      name: 'Sri Devi Care Multi-Specialty Hospital',
      city: 'Tumakuru',
      state: 'Karnataka',
      area: 'Sira Road',
      address: 'NH-48 Sira Road, Near Lingapura Gate, Tumakuru 572106',
      phone: '0816-555-2042',
      hospitalType: 'Multi-Specialty',
      beds: {
        general: { available: 12, total: 42 },
        icu: { available: 1, total: 8 },
        emergency: { available: 2, total: 8 },
      },
    },
    lastUpdatedTimestamp
  ),
  createHospital(
    {
      id: 'tmk-04',
      name: 'Saraswathipuram Emergency Clinic',
      city: 'Tumakuru',
      state: 'Karnataka',
      area: 'Saraswathipuram',
      address: '2nd Cross, Near Kuvempu Nagar Arch, Tumakuru 572105',
      phone: '0816-555-2066',
      hospitalType: 'Emergency Centre',
      beds: {
        general: { available: 8, total: 28 },
        icu: { available: 2, total: 6 },
        emergency: { available: 3, total: 8 },
      },
    },
    lastUpdatedTimestamp
  ),

  // Mysuru
  createHospital(
    {
      id: 'mys-01',
      name: 'KR Heritage General Hospital',
      city: 'Mysuru',
      state: 'Karnataka',
      area: 'Irwin Road',
      address: 'Irwin Road, Near City Railway Station, Mysuru 570001',
      phone: '0821-555-3004',
      hospitalType: 'Government',
      beds: {
        general: { available: 26, total: 75 },
        icu: { available: 5, total: 15 },
        emergency: { available: 4, total: 12 },
      },
    },
    lastUpdatedTimestamp
  ),
  createHospital(
    {
      id: 'mys-02',
      name: 'Bannimantap Teaching Medical Centre',
      city: 'Mysuru',
      state: 'Karnataka',
      area: 'MG Road',
      address: 'Agrahara Circle, MG Road, Mysuru 570004',
      phone: '0821-555-3028',
      hospitalType: 'Teaching Hospital',
      beds: {
        general: { available: 17, total: 58 },
        icu: { available: 3, total: 14 },
        emergency: { available: 5, total: 12 },
      },
    },
    lastUpdatedTimestamp
  ),
  createHospital(
    {
      id: 'mys-03',
      name: 'Gokulam Valley Specialty Hospital',
      city: 'Mysuru',
      state: 'Karnataka',
      area: 'Gokulam',
      address: '3rd Stage, Contour Road, Gokulam, Mysuru 570002',
      phone: '0821-555-3051',
      hospitalType: 'Multi-Specialty',
      beds: {
        general: { available: 9, total: 36 },
        icu: { available: 1, total: 9 },
        emergency: { available: 2, total: 8 },
      },
    },
    lastUpdatedTimestamp
  ),

  // Mangaluru
  createHospital(
    {
      id: 'mlr-01',
      name: 'Coastal Civic General Hospital',
      city: 'Mangaluru',
      state: 'Karnataka',
      area: 'Hampankatta',
      address: 'GHS Road, Hampankatta, Mangaluru 575001',
      phone: '0824-555-4012',
      hospitalType: 'Government',
      beds: {
        general: { available: 20, total: 68 },
        icu: { available: 4, total: 12 },
        emergency: { available: 3, total: 10 },
      },
    },
    lastUpdatedTimestamp
  ),
  createHospital(
    {
      id: 'mlr-02',
      name: 'Kankanady Multi-Specialty Institute',
      city: 'Mangaluru',
      state: 'Karnataka',
      area: 'Kankanady',
      address: 'Father Muller Road, Kankanady, Mangaluru 575002',
      phone: '0824-555-4039',
      hospitalType: 'Multi-Specialty',
      beds: {
        general: { available: 15, total: 50 },
        icu: { available: 2, total: 10 },
        emergency: { available: 4, total: 10 },
      },
    },
    lastUpdatedTimestamp
  ),

  // Hubballi
  createHospital(
    {
      id: 'hbl-01',
      name: 'North Karnataka Regional Hospital',
      city: 'Hubballi',
      state: 'Karnataka',
      area: 'Vidyanagar',
      address: 'PB Road, Vidyanagar, Hubballi 580021',
      phone: '0836-555-5010',
      hospitalType: 'Teaching Hospital',
      beds: {
        general: { available: 29, total: 85 },
        icu: { available: 6, total: 18 },
        emergency: { available: 5, total: 14 },
      },
    },
    lastUpdatedTimestamp
  ),
  createHospital(
    {
      id: 'hbl-02',
      name: 'Deshpande Nagar Heart & Care',
      city: 'Hubballi',
      state: 'Karnataka',
      area: 'Deshpande Nagar',
      address: 'Station Road, Near Court Circle, Hubballi 580029',
      phone: '0836-555-5034',
      hospitalType: 'Multi-Specialty',
      beds: {
        general: { available: 13, total: 44 },
        icu: { available: 2, total: 10 },
        emergency: { available: 3, total: 8 },
      },
    },
    lastUpdatedTimestamp
  ),
];

function validateCityQuery(rawCity: string): { valid: boolean; cleaned: string; error?: string } {
  const cleaned = rawCity.trim().replace(/\s+/g, ' ');
  if (cleaned.length === 0) {
    return { valid: true, cleaned: '' };
  }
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

function normalizeCategory(raw: string): BedCategoryKey {
  const val = raw.trim().toLowerCase();
  if (val === 'general' || val === 'icu' || val === 'emergency') {
    return val;
  }
  return 'all';
}

function buildSummary(list: HospitalRecord[]) {
  return list.reduce(
    (acc, h) => {
      acc.totalHospitals += 1;
      acc.generalAvailable += h.beds.general.available;
      acc.icuAvailable += h.beds.icu.available;
      acc.emergencyAvailable += h.beds.emergency.available;
      acc.totalAvailable += h.totalAvailable;
      return acc;
    },
    {
      totalHospitals: 0,
      generalAvailable: 0,
      icuAvailable: 0,
      emergencyAvailable: 0,
      totalAvailable: 0,
    }
  );
}

function matchHospitalsByCity(cityQuery: string): { matchedCity: string | null; results: HospitalRecord[] } {
  const lower = cityQuery.toLowerCase();
  if (!lower) {
    return { matchedCity: 'All Cities', results: hospitalsStore };
  }

  // Exact canonical match or known alias match
  const aliased = CITY_ALIASES[lower];
  if (aliased) {
    return {
      matchedCity: aliased,
      results: hospitalsStore.filter((h) => h.city.toLowerCase() === aliased.toLowerCase()),
    };
  }

  // Strict city-only substring match (never returns unrelated cities)
  const exactPartial = hospitalsStore.filter((h) => h.city.toLowerCase().includes(lower));
  if (exactPartial.length > 0) {
    const distinctCities = Array.from(new Set(exactPartial.map((h) => h.city)));
    return {
      matchedCity: distinctCities.length === 1 ? distinctCities[0] : `${distinctCities.length} matching cities`,
      results: exactPartial,
    };
  }

  // Check if query is a prefix/substring of a known alias (e.g. "bangal" -> Bengaluru)
  const aliasMatchKey = Object.keys(CITY_ALIASES).find((k) => k.startsWith(lower));
  if (aliasMatchKey) {
    const canonical = CITY_ALIASES[aliasMatchKey];
    return {
      matchedCity: canonical,
      results: hospitalsStore.filter((h) => h.city === canonical),
    };
  }

  return { matchedCity: null, results: [] };
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function jitterBedCount(count: BedCount, maxStep: number): BedCount {
  const delta = Math.floor(Math.random() * (maxStep * 2 + 1)) - maxStep;
  return {
    available: clamp(count.available + delta, 0, count.total),
    total: count.total,
  };
}

const app = express();
app.use(express.json());

// Basic CORS headers matching the standalone Java HttpServer backend
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') {
    res.sendStatus(204);
    return;
  }
  next();
});

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    service: 'BedFinder API',
    dataMode: 'demonstration',
    hospitalCount: hospitalsStore.length,
    lastUpdated: lastUpdatedTimestamp,
  });
});

app.get('/api/cities', (_req: Request, res: Response) => {
  const map = new Map<
    string,
    {
      city: string;
      state: string;
      hospitalCount: number;
      totalAvailable: number;
      icuAvailable: number;
      emergencyAvailable: number;
      generalAvailable: number;
      aliases: string[];
    }
  >();

  for (const h of hospitalsStore) {
    const current = map.get(h.city) ?? {
      city: h.city,
      state: h.state,
      hospitalCount: 0,
      totalAvailable: 0,
      icuAvailable: 0,
      emergencyAvailable: 0,
      generalAvailable: 0,
      aliases: DISPLAY_ALIASES[h.city] ?? [],
    };
    current.hospitalCount += 1;
    current.totalAvailable += h.totalAvailable;
    current.icuAvailable += h.beds.icu.available;
    current.emergencyAvailable += h.beds.emergency.available;
    current.generalAvailable += h.beds.general.available;
    map.set(h.city, current);
  }

  const cities = Array.from(map.values()).sort((a, b) => b.hospitalCount - a.hospitalCount);
  res.json({
    count: cities.length,
    cities,
    lastUpdated: lastUpdatedTimestamp,
    isDemoData: true,
  });
});

app.get('/api/hospitals', (req: Request, res: Response) => {
  const rawCity = typeof req.query.city === 'string' ? req.query.city : '';
  const rawCategory = typeof req.query.category === 'string' ? req.query.category : 'all';

  const validation = validateCityQuery(rawCity);
  if (!validation.valid) {
    res.status(400).json({
      error: 'VALIDATION_ERROR',
      message: validation.error,
      isDemoData: true,
    });
    return;
  }

  const category = normalizeCategory(rawCategory);
  const { matchedCity, results } = matchHospitalsByCity(validation.cleaned);

  // Filter only if user requested hospitals with availability in a specific category
  const filtered =
    category === 'all'
      ? results
      : results.filter((h) => h.beds[category].available > 0);

  const summary = buildSummary(results);

  let message = '';
  if (results.length === 0) {
    message = `No demonstration hospital records found for "${validation.cleaned}". Try searching Bengaluru, Tumakuru, Mysuru, Mangaluru, or Hubballi.`;
  } else if (filtered.length === 0) {
    message = `Found ${results.length} hospital(s) in ${matchedCity ?? validation.cleaned}, but none currently list open ${category.toUpperCase()} beds in this demonstration dataset.`;
  } else if (validation.cleaned) {
    message = `Showing ${filtered.length} hospital(s) in ${matchedCity ?? validation.cleaned} (demonstration data).`;
  } else {
    message = `Showing ${filtered.length} hospital(s) across all demonstration cities.`;
  }

  res.json({
    queryCity: validation.cleaned,
    matchedCity,
    category,
    count: filtered.length,
    hospitals: filtered,
    summary,
    lastUpdated: lastUpdatedTimestamp,
    isDemoData: true,
    message,
  });
});

app.post('/api/hospitals/refresh', (_req: Request, res: Response) => {
  const now = new Date().toISOString();
  lastUpdatedTimestamp = now;

  let totalAvailableAcrossCities = 0;
  for (let i = 0; i < hospitalsStore.length; i += 1) {
    const h = hospitalsStore[i];
    const general = jitterBedCount(h.beds.general, 4);
    const icu = jitterBedCount(h.beds.icu, 2);
    const emergency = jitterBedCount(h.beds.emergency, 2);
    const totalAvailable = general.available + icu.available + emergency.available;
    hospitalsStore[i] = {
      ...h,
      beds: { general, icu, emergency },
      totalAvailable,
      lastUpdated: now,
    };
    totalAvailableAcrossCities += totalAvailable;
  }

  res.json({
    message: 'Demonstration bed availability refreshed.',
    updatedHospitals: hospitalsStore.length,
    lastUpdated: now,
    isDemoData: true,
    totalAvailableAcrossCities,
  });
});

async function startServer() {
  const isProduction = process.env.NODE_ENV === 'production';
  const PORT = Number(process.env.PORT) || 3000;

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BedFinder server running at http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start BedFinder server:', err);
  process.exit(1);
});
