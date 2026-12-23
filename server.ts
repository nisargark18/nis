import crypto from 'crypto';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import path from 'path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

type BedCategoryKey = 'all' | 'general' | 'icu' | 'emergency';
type RequestBedCategory = 'general' | 'icu' | 'emergency';
type BookingStatus = 'Pending' | 'Approved' | 'Rejected';

interface HospitalRow {
  id: string;
  name: string;
  city: string;
  state: string;
  area: string;
  address: string;
  phone: string;
  email: string;
  hospital_type: 'Government' | 'Multi-Specialty' | 'Teaching Hospital' | 'Emergency Centre';
  facilities_json: string;
  general_available: number;
  general_total: number;
  icu_available: number;
  icu_total: number;
  emergency_available: number;
  emergency_total: number;
  last_updated: string;
}

interface BookingRow {
  id: number;
  request_id: string;
  hospital_id: string;
  hospital_name: string;
  city: string;
  patient_name: string;
  age: number;
  contact_number: string;
  bed_category: RequestBedCategory;
  beds_requested: number;
  notes: string;
  status: BookingStatus;
  created_at: string;
  updated_at: string;
}

interface AdminUserRow {
  id: number;
  username: string;
  password_hash: string;
  role: string;
  created_at: string;
}

interface AdminSession {
  username: string;
  role: string;
  createdAt: number;
}

interface PatientAccountRow {
  id: number;
  full_name: string;
  phone_digits: string;
  phone_display: string;
  role: string;
  age: number | null;
  blood_group: string;
  city: string;
  emergency_contact: string;
  saved_lat: number | null;
  saved_lng: number | null;
  saved_accuracy: number | null;
  saved_location_updated_at: string | null;
  created_at: string;
  last_login_at: string;
}

interface UserSession {
  userId: number;
  fullName: string;
  phone: string;
  role: string;
  createdAt: number;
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

const SESSION_TTL_MS = 1000 * 60 * 60 * 8; // 8 hours
const adminSessions = new Map<string, AdminSession>();
const userSessions = new Map<string, UserSession>();

// Initialize SQLite database (persisted inside workspace directory)
const dbPath = path.resolve(__dirname, 'bedfinder.db');
const db = new DatabaseSync(dbPath);
db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');

db.exec(`
  CREATE TABLE IF NOT EXISTS Hospitals (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    city TEXT NOT NULL,
    state TEXT NOT NULL DEFAULT 'Karnataka',
    area TEXT NOT NULL,
    address TEXT NOT NULL,
    phone TEXT NOT NULL,
    email TEXT NOT NULL DEFAULT 'desk@bedfinder-demo.local',
    hospital_type TEXT NOT NULL,
    facilities_json TEXT NOT NULL DEFAULT '[]',
    is_demo_data INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS BedAvailability (
    hospital_id TEXT PRIMARY KEY,
    general_available INTEGER NOT NULL CHECK (general_available >= 0),
    general_total INTEGER NOT NULL CHECK (general_total >= 0),
    icu_available INTEGER NOT NULL CHECK (icu_available >= 0),
    icu_total INTEGER NOT NULL CHECK (icu_total >= 0),
    emergency_available INTEGER NOT NULL CHECK (emergency_available >= 0),
    emergency_total INTEGER NOT NULL CHECK (emergency_total >= 0),
    last_updated TEXT NOT NULL,
    FOREIGN KEY (hospital_id) REFERENCES Hospitals(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS Bookings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    request_id TEXT NOT NULL UNIQUE,
    hospital_id TEXT NOT NULL,
    patient_name TEXT NOT NULL,
    age INTEGER NOT NULL CHECK (age >= 0 AND age <= 125),
    contact_number TEXT NOT NULL,
    bed_category TEXT NOT NULL CHECK (bed_category IN ('general', 'icu', 'emergency')),
    beds_requested INTEGER NOT NULL CHECK (beds_requested >= 1 AND beds_requested <= 5),
    notes TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Rejected')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (hospital_id) REFERENCES Hospitals(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS AdminUsers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'admin',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS Users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS PatientAccounts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    full_name TEXT NOT NULL,
    phone_digits TEXT NOT NULL UNIQUE,
    phone_display TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user',
    age INTEGER,
    blood_group TEXT NOT NULL DEFAULT '',
    city TEXT NOT NULL DEFAULT '',
    emergency_contact TEXT NOT NULL DEFAULT '',
    saved_lat REAL,
    saved_lng REAL,
    saved_accuracy REAL,
    saved_location_updated_at TEXT,
    created_at TEXT NOT NULL,
    last_login_at TEXT NOT NULL
  );
`);

function ensureColumnExists(tableName: string, columnName: string, columnDef: string) {
  const cols = db.prepare(`PRAGMA table_info(${tableName})`).all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === columnName)) {
    db.exec(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${columnDef};`);
  }
}

// Safe additive migrations for existing bedfinder.db instances
ensureColumnExists('Bookings', 'user_id', 'INTEGER');
ensureColumnExists('PatientAccounts', 'age', 'INTEGER');
ensureColumnExists('PatientAccounts', 'blood_group', "TEXT NOT NULL DEFAULT ''");
ensureColumnExists('PatientAccounts', 'city', "TEXT NOT NULL DEFAULT ''");
ensureColumnExists('PatientAccounts', 'emergency_contact', "TEXT NOT NULL DEFAULT ''");
ensureColumnExists('PatientAccounts', 'saved_lat', 'REAL');
ensureColumnExists('PatientAccounts', 'saved_lng', 'REAL');
ensureColumnExists('PatientAccounts', 'saved_accuracy', 'REAL');
ensureColumnExists('PatientAccounts', 'saved_location_updated_at', 'TEXT');

function seedIfEmpty() {
  const countRow = db.prepare('SELECT COUNT(*) AS count FROM Hospitals').get() as { count: number };
  if (countRow.count > 0) return;

  const now = new Date().toISOString();
  const insertHospital = db.prepare(`
    INSERT INTO Hospitals (id, name, city, state, area, address, phone, email, hospital_type, facilities_json, is_demo_data, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
  `);
  const insertBeds = db.prepare(`
    INSERT INTO BedAvailability (hospital_id, general_available, general_total, icu_available, icu_total, emergency_available, emergency_total, last_updated)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const seeds = [
    // Bengaluru
    ['blr-01', 'Victoria City Medical Centre', 'Bengaluru', 'Karnataka', 'KR Market', 'Fort Road, Near KR Market, Bengaluru 560002', '080-5550-1001', 'victoria.demo@bedfinder.example', 'Government', ['24/7 Emergency', 'Trauma Unit', 'Oxygen Pipeline', 'Diagnostic Lab', 'Ambulance Bay'], 24, 80, 5, 18, 6, 16],
    ['blr-02', 'Indiranagar Multi-Specialty Hospital', 'Bengaluru', 'Karnataka', 'Indiranagar', '100 Feet Road, HAL 2nd Stage, Indiranagar, Bengaluru 560038', '080-5550-1024', 'indiranagar.demo@bedfinder.example', 'Multi-Specialty', ['Cardiac ICU', 'CT & MRI Scan', '24/7 Pharmacy', 'Surgical Suites', 'Blood Bank'], 14, 55, 2, 14, 4, 10],
    ['blr-03', 'Jayanagar Heart & General Hospital', 'Bengaluru', 'Karnataka', 'Jayanagar', '4th Block, 11th Main Road, Jayanagar, Bengaluru 560011', '080-5550-1048', 'jayanagar.demo@bedfinder.example', 'Multi-Specialty', ['Cardiology Care', 'Ventilator Support', 'Dialysis Centre', 'Digital X-Ray'], 19, 60, 4, 12, 3, 12],
    ['blr-04', 'Hebbal Trauma & Emergency Centre', 'Bengaluru', 'Karnataka', 'Hebbal', 'Bellary Road, Opposite Lakefront Park, Hebbal, Bengaluru 560024', '080-5550-1072', 'hebbal.demo@bedfinder.example', 'Emergency Centre', ['Level-1 Trauma', 'Triage Desk', '24/7 Ambulance', 'Burn Care Unit'], 11, 40, 0, 10, 5, 14],
    ['blr-05', 'Shivajinagar Teaching Hospital', 'Bengaluru', 'Karnataka', 'Shivajinagar', 'Lady Curzon Road, Tasker Town, Bengaluru 560001', '080-5550-1095', 'shivajinagar.demo@bedfinder.example', 'Teaching Hospital', ['Medical ICU', 'Pediatric Wing', '24/7 Lab', 'Blood Bank', 'Oxygen Plant'], 31, 96, 6, 20, 7, 18],

    // Tumakuru
    ['tmk-01', 'Tumakuru District General Hospital', 'Tumakuru', 'Karnataka', 'MG Road', 'B.H. Road, Near Town Hall Circle, Tumakuru 572101', '0816-555-2001', 'tumakuru.district@bedfinder.example', 'Government', ['24/7 Emergency', 'Maternity Ward', 'Oxygen Pipeline', 'Diagnostic Lab'], 22, 70, 4, 14, 6, 14],
    ['tmk-02', 'Siddaganga Medical & Research Centre', 'Tumakuru', 'Karnataka', 'Batawadi', 'Old NH-4 Service Road, Batawadi, Tumakuru 572103', '0816-555-2019', 'siddaganga.demo@bedfinder.example', 'Teaching Hospital', ['Research ICU', 'MRI & CT Scan', '24/7 Pharmacy', 'Blood Bank', 'Ambulance Service'], 18, 64, 3, 12, 4, 10],
    ['tmk-03', 'Sri Devi Care Multi-Specialty Hospital', 'Tumakuru', 'Karnataka', 'Sira Road', 'NH-48 Sira Road, Near Lingapura Gate, Tumakuru 572106', '0816-555-2042', 'sridevi.demo@bedfinder.example', 'Multi-Specialty', ['Orthopedics', 'Surgical ICU', 'Digital X-Ray', 'Dialysis Unit'], 12, 42, 1, 8, 2, 8],
    ['tmk-04', 'Saraswathipuram Emergency Clinic', 'Tumakuru', 'Karnataka', 'Saraswathipuram', '2nd Cross, Near Kuvempu Nagar Arch, Tumakuru 572105', '0816-555-2066', 'saraswathi.demo@bedfinder.example', 'Emergency Centre', ['Rapid Triage', '24/7 Ambulance', 'Oxygen Beds', 'Minor OT'], 8, 28, 2, 6, 3, 8],

    // Mysuru
    ['mys-01', 'KR Heritage General Hospital', 'Mysuru', 'Karnataka', 'Irwin Road', 'Irwin Road, Near City Railway Station, Mysuru 570001', '0821-555-3004', 'kr.demo@bedfinder.example', 'Government', ['24/7 Emergency', 'General Medicine', 'Blood Bank', 'Oxygen Supply'], 26, 75, 5, 15, 4, 12],
    ['mys-02', 'Bannimantap Teaching Medical Centre', 'Mysuru', 'Karnataka', 'MG Road', 'Agrahara Circle, MG Road, Mysuru 570004', '0821-555-3028', 'bannimantap.demo@bedfinder.example', 'Teaching Hospital', ['Neuro ICU', 'CT Scan', 'Surgical Suites', '24/7 Lab'], 17, 58, 3, 14, 5, 12],
    ['mys-03', 'Gokulam Valley Specialty Hospital', 'Mysuru', 'Karnataka', 'Gokulam', '3rd Stage, Contour Road, Gokulam, Mysuru 570002', '0821-555-3051', 'gokulam.demo@bedfinder.example', 'Multi-Specialty', ['Cardiac Care', 'Ventilator Support', 'Pharmacy', 'Ambulance'], 9, 36, 1, 9, 2, 8],

    // Mangaluru
    ['mlr-01', 'Coastal Civic General Hospital', 'Mangaluru', 'Karnataka', 'Hampankatta', 'GHS Road, Hampankatta, Mangaluru 575001', '0824-555-4012', 'coastal.demo@bedfinder.example', 'Government', ['24/7 Emergency', 'Oxygen Plant', 'Blood Bank', 'Lab Services'], 20, 68, 4, 12, 3, 10],
    ['mlr-02', 'Kankanady Multi-Specialty Institute', 'Mangaluru', 'Karnataka', 'Kankanady', 'Father Muller Road, Kankanady, Mangaluru 575002', '0824-555-4039', 'kankanady.demo@bedfinder.example', 'Multi-Specialty', ['Intensive Care', 'MRI Scan', 'Surgical ICU', 'Pharmacy'], 15, 50, 2, 10, 4, 10],

    // Hubballi
    ['hbl-01', 'North Karnataka Regional Hospital', 'Hubballi', 'Karnataka', 'Vidyanagar', 'PB Road, Vidyanagar, Hubballi 580021', '0836-555-5010', 'nkregional.demo@bedfinder.example', 'Teaching Hospital', ['Regional Trauma', 'Medical ICU', '24/7 Lab', 'Blood Bank'], 29, 85, 6, 18, 5, 14],
    ['hbl-02', 'Deshpande Nagar Heart & Care', 'Hubballi', 'Karnataka', 'Deshpande Nagar', 'Station Road, Near Court Circle, Hubballi 580029', '0836-555-5034', 'deshpande.demo@bedfinder.example', 'Multi-Specialty', ['Cardiology', 'Ventilator ICU', 'Digital X-Ray', 'Pharmacy'], 13, 44, 2, 10, 3, 8],
  ] as const;

  db.exec('BEGIN IMMEDIATE;');
  try {
    for (const s of seeds) {
      insertHospital.run(s[0], s[1], s[2], s[3], s[4], s[5], s[6], s[7], s[8], JSON.stringify(s[9]), now);
      insertBeds.run(s[0], s[10], s[11], s[12], s[13], s[14], s[15], now);
    }
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}

seedIfEmpty();

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, hexHash] = parts;
  const expected = Buffer.from(hexHash, 'hex');
  const actual = crypto.scryptSync(password, salt, 64);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

function verifyEnvPasscode(candidate: string, envPasscode: string): boolean {
  const a = Buffer.from(candidate);
  const b = Buffer.from(envPasscode);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function mapHospitalRow(row: HospitalRow) {
  let facilities: string[] = [];
  try {
    const parsed = JSON.parse(row.facilities_json);
    if (Array.isArray(parsed)) facilities = parsed.map((f) => String(f));
  } catch {
    facilities = [];
  }
  const totalAvailable = row.general_available + row.icu_available + row.emergency_available;
  const totalCapacity = row.general_total + row.icu_total + row.emergency_total;
  return {
    id: row.id,
    name: row.name,
    city: row.city,
    state: row.state,
    area: row.area,
    address: row.address,
    phone: row.phone,
    email: row.email,
    hospitalType: row.hospital_type,
    facilities,
    beds: {
      general: { available: row.general_available, total: row.general_total },
      icu: { available: row.icu_available, total: row.icu_total },
      emergency: { available: row.emergency_available, total: row.emergency_total },
    },
    totalAvailable,
    totalCapacity,
    lastUpdated: row.last_updated,
    isDemoData: true as const,
  };
}

function mapBookingRow(row: BookingRow, maskContact = false) {
  const contact = maskContact
    ? row.contact_number.length > 4
      ? `${'*'.repeat(Math.max(4, row.contact_number.length - 4))}${row.contact_number.slice(-4)}`
      : '****'
    : row.contact_number;
  return {
    id: row.id,
    requestId: row.request_id,
    hospitalId: row.hospital_id,
    hospitalName: row.hospital_name,
    city: row.city,
    patientName: row.patient_name,
    age: row.age,
    contactNumber: contact,
    bedCategory: row.bed_category,
    bedsRequested: row.beds_requested,
    notes: row.notes,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function getAllHospitalRows(): HospitalRow[] {
  return db.prepare(`
    SELECT h.*, b.general_available, b.general_total, b.icu_available, b.icu_total,
           b.emergency_available, b.emergency_total, b.last_updated
    FROM Hospitals h
    JOIN BedAvailability b ON b.hospital_id = h.id
    ORDER BY h.city ASC, h.name ASC
  `).all() as unknown as HospitalRow[];
}

function getHospitalRowById(id: string): HospitalRow | undefined {
  return db.prepare(`
    SELECT h.*, b.general_available, b.general_total, b.icu_available, b.icu_total,
           b.emergency_available, b.emergency_total, b.last_updated
    FROM Hospitals h
    JOIN BedAvailability b ON b.hospital_id = h.id
    WHERE h.id = ?
  `).get(id) as unknown as HospitalRow | undefined;
}

function validateCityQuery(rawCity: string): { valid: boolean; cleaned: string; error?: string } {
  const cleaned = rawCity.trim().replace(/\s+/g, ' ');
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

function normalizeCategory(raw: string): BedCategoryKey {
  const v = raw.trim().toLowerCase();
  if (v === 'general' || v === 'icu' || v === 'emergency') return v;
  return 'all';
}

function getBedColumn(cat: RequestBedCategory): { availCol: string; totalCol: string } {
  if (cat === 'icu') return { availCol: 'icu_available', totalCol: 'icu_total' };
  if (cat === 'emergency') return { availCol: 'emergency_available', totalCol: 'emergency_total' };
  return { availCol: 'general_available', totalCol: 'general_total' };
}

function getSessionFromHeader(req: Request): AdminSession | null {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) return null;
  const token = auth.slice(7).trim();
  if (!token) return null;
  const session = adminSessions.get(token);
  if (!session) return null;
  if (Date.now() - session.createdAt > SESSION_TTL_MS) {
    adminSessions.delete(token);
    return null;
  }
  return session;
}

function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const session = getSessionFromHeader(req);
  if (!session || session.role !== 'admin') {
    res.status(401).json({
      error: 'UNAUTHORIZED',
      message: 'Admin sign-in is required to access this action.',
    });
    return;
  }
  next();
}

function getUserSessionFromHeader(req: Request): UserSession | null {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) return null;
  const token = auth.slice(7).trim();
  if (!token) return null;
  const session = userSessions.get(token);
  if (!session) return null;
  if (Date.now() - session.createdAt > SESSION_TTL_MS) {
    userSessions.delete(token);
    return null;
  }
  return session;
}

function requireUser(req: Request, res: Response, next: NextFunction) {
  const session = getUserSessionFromHeader(req);
  if (!session) {
    res.status(401).json({
      error: 'UNAUTHORIZED',
      message: 'Please sign in to perform this action.',
    });
    return;
  }
  next();
}

function normalizePhoneDigits(raw: string): string {
  return raw.replace(/\D/g, '');
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function generateRequestId(): string {
  const year = new Date().getFullYear();
  const token = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `BF-${year}-${token}`;
}

function getLatestTimestamp(): string {
  const row = db.prepare('SELECT MAX(last_updated) AS latest FROM BedAvailability').get() as { latest: string | null };
  return row.latest || new Date().toISOString();
}

const app = express();
app.use(express.json({ limit: '64kb' }));

// Health check
app.get('/api/health', (_req: Request, res: Response) => {
  const counts = db.prepare('SELECT (SELECT COUNT(*) FROM Hospitals) AS hospitals, (SELECT COUNT(*) FROM Bookings) AS bookings').get() as {
    hospitals: number;
    bookings: number;
  };
  res.json({
    status: 'ok',
    service: 'BedFinder API (SQLite)',
    dataMode: 'demonstration',
    database: 'SQLite (Hospitals, BedAvailability, Bookings, AdminUsers)',
    hospitalCount: counts.hospitals,
    bookingCount: counts.bookings,
    lastUpdated: getLatestTimestamp(),
  });
});

// Cities summary
app.get('/api/cities', (_req: Request, res: Response) => {
  const rows = getAllHospitalRows();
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

  for (const r of rows) {
    const cur = map.get(r.city) ?? {
      city: r.city,
      state: r.state,
      hospitalCount: 0,
      totalAvailable: 0,
      icuAvailable: 0,
      emergencyAvailable: 0,
      generalAvailable: 0,
      aliases: DISPLAY_ALIASES[r.city] ?? [],
    };
    cur.hospitalCount += 1;
    cur.generalAvailable += r.general_available;
    cur.icuAvailable += r.icu_available;
    cur.emergencyAvailable += r.emergency_available;
    cur.totalAvailable += r.general_available + r.icu_available + r.emergency_available;
    map.set(r.city, cur);
  }

  const cities = Array.from(map.values()).sort((a, b) => b.hospitalCount - a.hospitalCount);
  res.json({
    count: cities.length,
    cities,
    lastUpdated: getLatestTimestamp(),
    isDemoData: true,
  });
});

// Search hospitals strictly by city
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

  const allHospitals = getAllHospitalRows().map(mapHospitalRow);
  const lower = validation.cleaned.toLowerCase();
  let matchedCity: string | null = 'All Cities';
  let matched = allHospitals;

  if (lower) {
    const aliased = CITY_ALIASES[lower];
    if (aliased) {
      matchedCity = aliased;
      matched = allHospitals.filter((h) => h.city.toLowerCase() === aliased.toLowerCase());
    } else {
      const partial = allHospitals.filter((h) => h.city.toLowerCase().includes(lower));
      if (partial.length > 0) {
        const distinct = Array.from(new Set(partial.map((h) => h.city)));
        matchedCity = distinct.length === 1 ? distinct[0] : `${distinct.length} matching cities`;
        matched = partial;
      } else {
        const aliasKey = Object.keys(CITY_ALIASES).find((k) => k.startsWith(lower));
        if (aliasKey) {
          const canonical = CITY_ALIASES[aliasKey];
          matchedCity = canonical;
          matched = allHospitals.filter((h) => h.city === canonical);
        } else {
          matchedCity = null;
          matched = [];
        }
      }
    }
  }

  const category = normalizeCategory(rawCategory);
  const filtered =
    category === 'all' ? matched : matched.filter((h) => h.beds[category].available > 0);

  const summary = matched.reduce(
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

  let message = '';
  if (matched.length === 0) {
    message = `No demonstration hospital records found for "${validation.cleaned}". Try searching Bengaluru, Tumakuru, Mysuru, Mangaluru, or Hubballi.`;
  } else if (filtered.length === 0) {
    message = `Found ${matched.length} hospital(s) in ${matchedCity ?? validation.cleaned}, but none currently list open ${category.toUpperCase()} beds in this demonstration dataset.`;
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
    lastUpdated: getLatestTimestamp(),
    isDemoData: true,
    message,
  });
});

// Single hospital details
app.get('/api/hospitals/:id', (req: Request, res: Response) => {
  const id = String(req.params.id || '').trim();
  const row = getHospitalRowById(id);
  if (!row) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Hospital record not found.' });
    return;
  }
  res.json({ hospital: mapHospitalRow(row), isDemoData: true });
});

// Refresh demonstration bed counts
app.post('/api/hospitals/refresh', requireUser, (_req: Request, res: Response) => {
  const now = new Date().toISOString();
  const rows = getAllHospitalRows();
  const update = db.prepare(`
    UPDATE BedAvailability
    SET general_available = ?, icu_available = ?, emergency_available = ?, last_updated = ?
    WHERE hospital_id = ?
  `);

  let totalAvailableAcrossCities = 0;
  db.exec('BEGIN IMMEDIATE;');
  try {
    for (const r of rows) {
      const gDelta = Math.floor(Math.random() * 7) - 3;
      const iDelta = Math.floor(Math.random() * 5) - 2;
      const eDelta = Math.floor(Math.random() * 5) - 2;
      const g = clamp(r.general_available + gDelta, 0, r.general_total);
      const icu = clamp(r.icu_available + iDelta, 0, r.icu_total);
      const em = clamp(r.emergency_available + eDelta, 0, r.emergency_total);
      update.run(g, icu, em, now, r.id);
      totalAvailableAcrossCities += g + icu + em;
    }
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  res.json({
    message: 'Demonstration bed availability refreshed.',
    updatedHospitals: rows.length,
    lastUpdated: now,
    isDemoData: true,
    totalAvailableAcrossCities,
  });
});

// Create a bed booking request (Always starts as Pending — not a confirmed reservation)
app.post('/api/bookings', requireUser, (req: Request, res: Response) => {
  const body = req.body ?? {};
  const hospitalId = typeof body.hospitalId === 'string' ? body.hospitalId.trim() : '';
  const patientName = typeof body.patientName === 'string' ? body.patientName.trim().replace(/\s+/g, ' ') : '';
  const age = Number(body.age);
  const contactNumber = typeof body.contactNumber === 'string' ? body.contactNumber.trim() : '';
  const bedCategory = typeof body.bedCategory === 'string' ? body.bedCategory.trim().toLowerCase() : '';
  const bedsRequested = Number(body.bedsRequested);
  const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 400) : '';

  if (!hospitalId) {
    res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Please select a valid hospital.' });
    return;
  }
  if (patientName.length < 2 || patientName.length > 80 || !/^[a-zA-Z\s.'\-]+$/.test(patientName)) {
    res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Patient name must be 2–80 letters.' });
    return;
  }
  if (!Number.isInteger(age) || age < 0 || age > 125) {
    res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Age must be a whole number between 0 and 125.' });
    return;
  }
  const digitsOnly = contactNumber.replace(/\D/g, '');
  if (digitsOnly.length < 8 || digitsOnly.length > 15) {
    res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Contact number must contain 8 to 15 digits.' });
    return;
  }
  if (bedCategory !== 'general' && bedCategory !== 'icu' && bedCategory !== 'emergency') {
    res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Bed category must be general, icu, or emergency.' });
    return;
  }
  if (!Number.isInteger(bedsRequested) || bedsRequested < 1 || bedsRequested > 5) {
    res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Requested beds must be between 1 and 5.' });
    return;
  }

  const hospital = getHospitalRowById(hospitalId);
  if (!hospital) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Selected hospital does not exist.' });
    return;
  }

  const avail =
    bedCategory === 'icu'
      ? hospital.icu_available
      : bedCategory === 'emergency'
        ? hospital.emergency_available
        : hospital.general_available;

  if (bedsRequested > avail) {
    res.status(409).json({
      error: 'INSUFFICIENT_BEDS',
      message: `Only ${avail} ${bedCategory.toUpperCase()} bed(s) currently listed as available at ${hospital.name} (demonstration data).`,
    });
    return;
  }

  const session = getUserSessionFromHeader(req);
  const now = new Date().toISOString();
  const requestId = generateRequestId();
  const insert = db.prepare(`
    INSERT INTO Bookings (request_id, hospital_id, user_id, patient_name, age, contact_number, bed_category, beds_requested, notes, status, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', ?, ?)
  `);
  const result = insert.run(
    requestId,
    hospital.id,
    session?.userId ?? null,
    patientName,
    age,
    contactNumber,
    bedCategory,
    bedsRequested,
    notes,
    now,
    now
  );

  const created = db.prepare(`
    SELECT b.*, h.name AS hospital_name, h.city AS city
    FROM Bookings b
    JOIN Hospitals h ON h.id = b.hospital_id
    WHERE b.id = ?
  `).get(result.lastInsertRowid) as unknown as BookingRow;

  res.status(201).json({
    booking: mapBookingRow(created, true),
    message: 'Bed request submitted with status Pending. An authorised hospital administrator must verify and approve this request before it is confirmed.',
    isDemoData: true,
  });
});

// Track booking request status by unique requestId (masks patient phone for privacy)
app.get('/api/bookings/:requestId', (req: Request, res: Response) => {
  const requestId = String(req.params.requestId || '').trim().toUpperCase();
  if (!/^BF-\d{4}-[A-Z0-9]{4,10}$/.test(requestId)) {
    res.status(400).json({
      error: 'VALIDATION_ERROR',
      message: 'Please enter a valid request ID (for example, BF-2026-A1B2C3).',
    });
    return;
  }

  const row = db.prepare(`
    SELECT b.*, h.name AS hospital_name, h.city AS city
    FROM Bookings b
    JOIN Hospitals h ON h.id = b.hospital_id
    WHERE b.request_id = ?
  `).get(requestId) as unknown as BookingRow | undefined;

  if (!row) {
    res.status(404).json({
      error: 'NOT_FOUND',
      message: `No bed request found with ID "${requestId}".`,
    });
    return;
  }

  res.json({
    booking: mapBookingRow(row, true),
    note: 'A Pending request is not a confirmed reservation until approved by an authorised administrator.',
    isDemoData: true,
  });
});

// User Auth: Continue with Name + Phone Number (no password barrier, issues in-memory Bearer token)
app.post('/api/auth/phone-login', (req: Request, res: Response) => {
  const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim().replace(/\s+/g, ' ') : '';
  const rawPhone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : '';
  const phoneDigits = normalizePhoneDigits(rawPhone);

  if (fullName.length < 2 || fullName.length > 80 || !/^[a-zA-Z\s.'\-]+$/.test(fullName)) {
    res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Please enter a valid full name (2–80 letters).' });
    return;
  }
  if (phoneDigits.length < 10 || phoneDigits.length > 15 || !/^[0-9+\s()\-]+$/.test(rawPhone)) {
    res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Please enter a valid phone number (10 to 15 digits).' });
    return;
  }

  const now = new Date().toISOString();
  const existing = db.prepare('SELECT id, role FROM PatientAccounts WHERE phone_digits = ?').get(phoneDigits) as
    | { id: number; role: string }
    | undefined;

  let userId: number;
  let role = 'user';
  if (existing) {
    userId = existing.id;
    role = existing.role;
    db.prepare('UPDATE PatientAccounts SET full_name = ?, phone_display = ?, last_login_at = ? WHERE id = ?').run(
      fullName,
      rawPhone,
      now,
      userId
    );
  } else {
    const result = db.prepare(`
      INSERT INTO PatientAccounts (full_name, phone_digits, phone_display, role, created_at, last_login_at)
      VALUES (?, ?, ?, 'user', ?, ?)
    `).run(fullName, phoneDigits, rawPhone, now, now);
    userId = Number(result.lastInsertRowid);
  }

  const token = crypto.randomBytes(32).toString('hex');
  userSessions.set(token, {
    userId,
    fullName,
    phone: rawPhone,
    role,
    createdAt: Date.now(),
  });

  res.status(existing ? 200 : 201).json({
    token,
    user: { id: userId, fullName, phone: rawPhone, role },
  });
});

// User Auth: Current session check
app.get('/api/auth/me', (req: Request, res: Response) => {
  const session = getUserSessionFromHeader(req);
  if (!session) {
    res.status(401).json({ authenticated: false, message: 'Sign-in required.' });
    return;
  }
  res.json({
    authenticated: true,
    user: {
      id: session.userId,
      fullName: session.fullName,
      phone: session.phone,
      role: session.role,
    },
  });
});

// User Auth: Sign out
app.post('/api/auth/logout', (req: Request, res: Response) => {
  const auth = req.headers.authorization;
  if (auth && auth.startsWith('Bearer ')) {
    userSessions.delete(auth.slice(7).trim());
  }
  res.json({ message: 'Signed out.' });
});

function mapPatientProfile(row: PatientAccountRow) {
  return {
    id: row.id,
    fullName: row.full_name,
    phone: row.phone_display,
    role: row.role,
    age: row.age,
    bloodGroup: row.blood_group || '',
    city: row.city || '',
    emergencyContact: row.emergency_contact || '',
    savedLocation:
      row.saved_lat != null && row.saved_lng != null
        ? {
            lat: row.saved_lat,
            lng: row.saved_lng,
            accuracy: row.saved_accuracy ?? 0,
            updatedAt: row.saved_location_updated_at || row.last_login_at,
          }
        : null,
    createdAt: row.created_at,
    lastLoginAt: row.last_login_at,
  };
}

// Patient Profile: Get own details, saved GPS, and own bed orders
app.get('/api/profile', requireUser, (req: Request, res: Response) => {
  const session = getUserSessionFromHeader(req)!;
  const account = db.prepare('SELECT * FROM PatientAccounts WHERE id = ?').get(session.userId) as unknown as
    | PatientAccountRow
    | undefined;
  if (!account) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Profile not found.' });
    return;
  }

  const orderRows = db.prepare(`
    SELECT b.*, h.name AS hospital_name, h.city AS city
    FROM Bookings b
    JOIN Hospitals h ON h.id = b.hospital_id
    WHERE b.user_id = ?
    ORDER BY b.created_at DESC
  `).all(session.userId) as unknown as BookingRow[];

  res.json({
    profile: mapPatientProfile(account),
    orders: orderRows.map((r) => mapBookingRow(r, false)),
  });
});

// Patient Profile: Update own patient details
app.put('/api/profile', requireUser, (req: Request, res: Response) => {
  const session = getUserSessionFromHeader(req)!;
  const body = req.body ?? {};

  const fullName = typeof body.fullName === 'string' ? body.fullName.trim().replace(/\s+/g, ' ') : '';
  const bloodGroup = typeof body.bloodGroup === 'string' ? body.bloodGroup.trim().toUpperCase() : '';
  const city = typeof body.city === 'string' ? body.city.trim().replace(/\s+/g, ' ') : '';
  const emergencyContact = typeof body.emergencyContact === 'string' ? body.emergencyContact.trim() : '';
  const rawAge = body.age;
  let ageVal: number | null = null;

  if (fullName.length < 2 || fullName.length > 80 || !/^[a-zA-Z\s.'\-]+$/.test(fullName)) {
    res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Full name must be 2–80 letters.' });
    return;
  }
  if (rawAge !== '' && rawAge !== null && rawAge !== undefined) {
    const parsed = Number(rawAge);
    if (!Number.isInteger(parsed) || parsed < 0 || parsed > 125) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Age must be a whole number between 0 and 125.' });
      return;
    }
    ageVal = parsed;
  }
  const allowedBloodGroups = ['', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
  if (!allowedBloodGroups.includes(bloodGroup)) {
    res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Please select a valid blood group.' });
    return;
  }
  if (city.length > 60 || (city.length > 0 && !/^[a-zA-Z\s.\-]+$/.test(city))) {
    res.status(400).json({ error: 'VALIDATION_ERROR', message: 'City name should contain only letters, spaces, dots, or hyphens.' });
    return;
  }
  if (emergencyContact.length > 0) {
    const ecDigits = emergencyContact.replace(/\D/g, '');
    if (ecDigits.length < 8 || ecDigits.length > 15 || !/^[0-9+\s()\-]+$/.test(emergencyContact)) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Emergency contact must contain 8 to 15 digits.' });
      return;
    }
  }

  db.prepare(`
    UPDATE PatientAccounts
    SET full_name = ?, age = ?, blood_group = ?, city = ?, emergency_contact = ?
    WHERE id = ?
  `).run(fullName, ageVal, bloodGroup, city, emergencyContact, session.userId);

  session.fullName = fullName;

  const updated = db.prepare('SELECT * FROM PatientAccounts WHERE id = ?').get(session.userId) as unknown as PatientAccountRow;
  res.json({
    profile: mapPatientProfile(updated),
    message: 'Patient profile saved.',
  });
});

// Patient Profile: Save or clear opted-in GPS location
app.put('/api/profile/gps', requireUser, (req: Request, res: Response) => {
  const session = getUserSessionFromHeader(req)!;
  const body = req.body ?? {};

  if (body.clear === true) {
    db.prepare(`
      UPDATE PatientAccounts
      SET saved_lat = NULL, saved_lng = NULL, saved_accuracy = NULL, saved_location_updated_at = NULL
      WHERE id = ?
    `).run(session.userId);
    const updated = db.prepare('SELECT * FROM PatientAccounts WHERE id = ?').get(session.userId) as unknown as PatientAccountRow;
    res.json({ profile: mapPatientProfile(updated), message: 'Saved GPS location cleared.' });
    return;
  }

  const lat = Number(body.lat);
  const lng = Number(body.lng);
  const accuracy = body.accuracy != null ? Number(body.accuracy) : 0;

  if (
    !Number.isFinite(lat) ||
    lat < -90 ||
    lat > 90 ||
    !Number.isFinite(lng) ||
    lng < -180 ||
    lng > 180 ||
    !Number.isFinite(accuracy) ||
    accuracy < 0
  ) {
    res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Invalid GPS coordinates.' });
    return;
  }

  const now = new Date().toISOString();
  db.prepare(`
    UPDATE PatientAccounts
    SET saved_lat = ?, saved_lng = ?, saved_accuracy = ?, saved_location_updated_at = ?
    WHERE id = ?
  `).run(lat, lng, accuracy, now, session.userId);

  const updated = db.prepare('SELECT * FROM PatientAccounts WHERE id = ?').get(session.userId) as unknown as PatientAccountRow;
  res.json({
    profile: mapPatientProfile(updated),
    message: 'GPS location saved to your profile.',
  });
});

// Admin Auth Status (public so UI knows whether first-run setup or login should render)
app.get('/api/admin/status', (req: Request, res: Response) => {
  const envPass = (process.env.BEDFINDER_ADMIN_PASSWORD || '').trim();
  const countRow = db.prepare('SELECT COUNT(*) AS count FROM AdminUsers').get() as { count: number };
  const session = getSessionFromHeader(req);
  const setupRequired = envPass.length === 0 && countRow.count === 0;
  res.json({
    setupRequired,
    envPasswordConfigured: envPass.length > 0,
    authenticated: Boolean(session),
    username: session?.username ?? null,
    role: session?.role ?? null,
  });
});

// One-time first-run admin setup (locks permanently once claimed or when env passcode is configured)
app.post('/api/admin/setup', (req: Request, res: Response) => {
  const envPass = (process.env.BEDFINDER_ADMIN_PASSWORD || '').trim();
  if (envPass.length > 0) {
    res.status(403).json({
      error: 'SETUP_DISABLED',
      message: 'Admin password is configured via environment secret.',
    });
    return;
  }

  const username = typeof req.body?.username === 'string' ? req.body.username.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (username.length < 3 || username.length > 32 || !/^[a-z0-9._-]+$/.test(username)) {
    res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Username must be 3–32 lowercase letters, numbers, dots, or hyphens.' });
    return;
  }
  if (password.length < 8 || password.length > 128) {
    res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Password must be at least 8 characters long.' });
    return;
  }

  db.exec('BEGIN IMMEDIATE;');
  try {
    const countRow = db.prepare('SELECT COUNT(*) AS count FROM AdminUsers').get() as { count: number };
    if (countRow.count > 0) {
      db.exec('ROLLBACK;');
      res.status(403).json({
        error: 'ALREADY_CLAIMED',
        message: 'An administrator account already exists. Please sign in instead.',
      });
      return;
    }

    const hash = hashPassword(password);
    db.prepare(`
      INSERT INTO AdminUsers (username, password_hash, role, created_at)
      VALUES (?, ?, 'admin', ?)
    `).run(username, hash, new Date().toISOString());
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  const token = crypto.randomBytes(32).toString('hex');
  adminSessions.set(token, { username, role: 'admin', createdAt: Date.now() });

  res.status(201).json({
    token,
    username,
    role: 'admin',
    message: 'Administrator account created and signed in.',
  });
});

// Admin Login
app.post('/api/admin/login', (req: Request, res: Response) => {
  const username = typeof req.body?.username === 'string' ? req.body.username.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!password) {
    res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Password is required.' });
    return;
  }

  const envPass = (process.env.BEDFINDER_ADMIN_PASSWORD || '').trim();
  if (envPass.length > 0) {
    if (!verifyEnvPasscode(password, envPass)) {
      res.status(401).json({ error: 'INVALID_CREDENTIALS', message: 'Invalid administrator credentials.' });
      return;
    }
    const token = crypto.randomBytes(32).toString('hex');
    const resolvedUser = username || 'admin';
    adminSessions.set(token, { username: resolvedUser, role: 'admin', createdAt: Date.now() });
    res.json({ token, username: resolvedUser, role: 'admin' });
    return;
  }

  const user = db.prepare('SELECT * FROM AdminUsers WHERE username = ?').get(username) as unknown as AdminUserRow | undefined;
  if (!user || !verifyPassword(password, user.password_hash)) {
    res.status(401).json({ error: 'INVALID_CREDENTIALS', message: 'Invalid username or password.' });
    return;
  }

  const token = crypto.randomBytes(32).toString('hex');
  adminSessions.set(token, { username: user.username, role: user.role, createdAt: Date.now() });
  res.json({ token, username: user.username, role: user.role });
});

app.post('/api/admin/logout', (req: Request, res: Response) => {
  const auth = req.headers.authorization;
  if (auth && auth.startsWith('Bearer ')) {
    adminSessions.delete(auth.slice(7).trim());
  }
  res.json({ message: 'Signed out.' });
});

// Admin: View all incoming booking requests (with full contact info for verification)
app.get('/api/admin/bookings', requireAdmin, (_req: Request, res: Response) => {
  const rows = db.prepare(`
    SELECT b.*, h.name AS hospital_name, h.city AS city
    FROM Bookings b
    JOIN Hospitals h ON h.id = b.hospital_id
    ORDER BY
      CASE b.status WHEN 'Pending' THEN 0 WHEN 'Approved' THEN 1 ELSE 2 END,
      b.created_at DESC
  `).all() as unknown as BookingRow[];
  res.json({
    count: rows.length,
    bookings: rows.map((r) => mapBookingRow(r, false)),
    isDemoData: true,
  });
});

// Admin: Approve or Reject booking inside a SQLite transaction to prevent double-booking
app.put('/api/admin/bookings/:id', requireAdmin, (req: Request, res: Response) => {
  const id = Number(req.params.id);
  const newStatus = typeof req.body?.status === 'string' ? req.body.status.trim() : '';

  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Invalid booking ID.' });
    return;
  }
  if (newStatus !== 'Approved' && newStatus !== 'Rejected' && newStatus !== 'Pending') {
    res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Status must be Approved, Rejected, or Pending.' });
    return;
  }

  const now = new Date().toISOString();
  db.exec('BEGIN IMMEDIATE;');
  try {
    const booking = db.prepare(`
      SELECT b.*, h.name AS hospital_name, h.city AS city
      FROM Bookings b
      JOIN Hospitals h ON h.id = b.hospital_id
      WHERE b.id = ?
    `).get(id) as unknown as BookingRow | undefined;

    if (!booking) {
      db.exec('ROLLBACK;');
      res.status(404).json({ error: 'NOT_FOUND', message: 'Booking request not found.' });
      return;
    }

    const oldStatus = booking.status;
    if (oldStatus !== newStatus) {
      const { availCol, totalCol } = getBedColumn(booking.bed_category);
      const beds = db.prepare(`SELECT ${availCol} AS avail, ${totalCol} AS total FROM BedAvailability WHERE hospital_id = ?`).get(booking.hospital_id) as { avail: number; total: number };

      if (newStatus === 'Approved' && oldStatus !== 'Approved') {
        if (beds.avail < booking.beds_requested) {
          db.exec('ROLLBACK;');
          res.status(409).json({
            error: 'INSUFFICIENT_BEDS',
            message: `Cannot approve: only ${beds.avail} ${booking.bed_category.toUpperCase()} bed(s) remain at ${booking.hospital_name}.`,
          });
          return;
        }
        db.prepare(`UPDATE BedAvailability SET ${availCol} = ${availCol} - ?, last_updated = ? WHERE hospital_id = ?`).run(
          booking.beds_requested,
          now,
          booking.hospital_id
        );
      } else if (oldStatus === 'Approved' && newStatus !== 'Approved') {
        const restored = Math.min(beds.total, beds.avail + booking.beds_requested);
        db.prepare(`UPDATE BedAvailability SET ${availCol} = ?, last_updated = ? WHERE hospital_id = ?`).run(
          restored,
          now,
          booking.hospital_id
        );
      }

      db.prepare('UPDATE Bookings SET status = ?, updated_at = ? WHERE id = ?').run(newStatus, now, id);
    }

    const updated = db.prepare(`
      SELECT b.*, h.name AS hospital_name, h.city AS city
      FROM Bookings b
      JOIN Hospitals h ON h.id = b.hospital_id
      WHERE b.id = ?
    `).get(id) as unknown as BookingRow;

    db.exec('COMMIT;');
    res.json({
      booking: mapBookingRow(updated, false),
      message: `Booking ${updated.request_id} marked as ${newStatus}.`,
    });
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
});

// Admin: Add hospital
app.post('/api/admin/hospitals', requireAdmin, (req: Request, res: Response) => {
  const b = req.body ?? {};
  const name = typeof b.name === 'string' ? b.name.trim() : '';
  const city = typeof b.city === 'string' ? b.city.trim() : '';
  const state = typeof b.state === 'string' && b.state.trim() ? b.state.trim() : 'Karnataka';
  const area = typeof b.area === 'string' ? b.area.trim() : '';
  const address = typeof b.address === 'string' ? b.address.trim() : '';
  const phone = typeof b.phone === 'string' ? b.phone.trim() : '';
  const email = typeof b.email === 'string' && b.email.trim() ? b.email.trim() : 'desk@bedfinder.example';
  const hospitalType =
    b.hospitalType === 'Government' ||
    b.hospitalType === 'Multi-Specialty' ||
    b.hospitalType === 'Teaching Hospital' ||
    b.hospitalType === 'Emergency Centre'
      ? b.hospitalType
      : 'Multi-Specialty';

  const facilities = Array.isArray(b.facilities)
    ? b.facilities.map((x: unknown) => String(x).trim()).filter(Boolean)
    : typeof b.facilities === 'string'
      ? b.facilities.split(',').map((x: string) => x.trim()).filter(Boolean)
      : ['24/7 Emergency', 'Diagnostic Lab'];

  const gAvail = Number(b.generalAvailable ?? 10);
  const gTotal = Number(b.generalTotal ?? 40);
  const iAvail = Number(b.icuAvailable ?? 2);
  const iTotal = Number(b.icuTotal ?? 10);
  const eAvail = Number(b.emergencyAvailable ?? 3);
  const eTotal = Number(b.emergencyTotal ?? 10);

  if (name.length < 3 || city.length < 2 || address.length < 5 || phone.length < 6) {
    res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Please fill in hospital name, city, address, and contact phone.' });
    return;
  }
  if (
    [gAvail, gTotal, iAvail, iTotal, eAvail, eTotal].some((n) => !Number.isInteger(n) || n < 0) ||
    gAvail > gTotal ||
    iAvail > iTotal ||
    eAvail > eTotal
  ) {
    res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Bed counts must be non-negative integers with available <= total.' });
    return;
  }

  const slug = city.toLowerCase().replace(/[^a-z]/g, '').slice(0, 3) || 'hos';
  const id = `${slug}-${crypto.randomBytes(2).toString('hex')}`;
  const now = new Date().toISOString();

  db.exec('BEGIN IMMEDIATE;');
  try {
    db.prepare(`
      INSERT INTO Hospitals (id, name, city, state, area, address, phone, email, hospital_type, facilities_json, is_demo_data, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
    `).run(id, name, city, state, area || city, address, phone, email, hospitalType, JSON.stringify(facilities), now);

    db.prepare(`
      INSERT INTO BedAvailability (hospital_id, general_available, general_total, icu_available, icu_total, emergency_available, emergency_total, last_updated)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, gAvail, gTotal, iAvail, iTotal, eAvail, eTotal, now);
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  const row = getHospitalRowById(id)!;
  res.status(201).json({ hospital: mapHospitalRow(row), message: 'Hospital added successfully.' });
});

// Admin: Edit hospital details
app.put('/api/admin/hospitals/:id', requireAdmin, (req: Request, res: Response) => {
  const id = String(req.params.id || '').trim();
  const existing = getHospitalRowById(id);
  if (!existing) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Hospital not found.' });
    return;
  }
  const b = req.body ?? {};
  const name = typeof b.name === 'string' && b.name.trim() ? b.name.trim() : existing.name;
  const city = typeof b.city === 'string' && b.city.trim() ? b.city.trim() : existing.city;
  const area = typeof b.area === 'string' && b.area.trim() ? b.area.trim() : existing.area;
  const address = typeof b.address === 'string' && b.address.trim() ? b.address.trim() : existing.address;
  const phone = typeof b.phone === 'string' && b.phone.trim() ? b.phone.trim() : existing.phone;
  const hospitalType =
    b.hospitalType === 'Government' ||
    b.hospitalType === 'Multi-Specialty' ||
    b.hospitalType === 'Teaching Hospital' ||
    b.hospitalType === 'Emergency Centre'
      ? b.hospitalType
      : existing.hospital_type;

  db.prepare(`
    UPDATE Hospitals
    SET name = ?, city = ?, area = ?, address = ?, phone = ?, hospital_type = ?
    WHERE id = ?
  `).run(name, city, area, address, phone, hospitalType, id);

  const updated = getHospitalRowById(id)!;
  res.json({ hospital: mapHospitalRow(updated), message: 'Hospital details updated.' });
});

// Admin: Update bed counts for a hospital
app.put('/api/admin/hospitals/:id/beds', requireAdmin, (req: Request, res: Response) => {
  const id = String(req.params.id || '').trim();
  const existing = getHospitalRowById(id);
  if (!existing) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Hospital not found.' });
    return;
  }

  const b = req.body ?? {};
  const gAvail = Number(b.generalAvailable);
  const gTotal = Number(b.generalTotal);
  const iAvail = Number(b.icuAvailable);
  const iTotal = Number(b.icuTotal);
  const eAvail = Number(b.emergencyAvailable);
  const eTotal = Number(b.emergencyTotal);

  if (
    [gAvail, gTotal, iAvail, iTotal, eAvail, eTotal].some((n) => !Number.isInteger(n) || n < 0 || n > 5000) ||
    gAvail > gTotal ||
    iAvail > iTotal ||
    eAvail > eTotal
  ) {
    res.status(400).json({
      error: 'VALIDATION_ERROR',
      message: 'All bed counts must be whole numbers with available beds not exceeding total beds.',
    });
    return;
  }

  const now = new Date().toISOString();
  db.prepare(`
    UPDATE BedAvailability
    SET general_available = ?, general_total = ?, icu_available = ?, icu_total = ?, emergency_available = ?, emergency_total = ?, last_updated = ?
    WHERE hospital_id = ?
  `).run(gAvail, gTotal, iAvail, iTotal, eAvail, eTotal, now, id);

  const updated = getHospitalRowById(id)!;
  res.json({ hospital: mapHospitalRow(updated), message: 'Bed availability updated.' });
});

// Admin: Delete hospital
app.delete('/api/admin/hospitals/:id', requireAdmin, (req: Request, res: Response) => {
  const id = String(req.params.id || '').trim();
  const result = db.prepare('DELETE FROM Hospitals WHERE id = ?').run(id);
  if (result.changes === 0) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Hospital not found.' });
    return;
  }
  res.json({ message: 'Hospital and related records deleted.' });
});

async function startServer() {
  const isProduction = process.env.NODE_ENV === 'production';
  const PORT = Number(process.env.PORT) || 3000;

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
      plugins: [
        {
          name: 'disable-vite-ws-connect',
          enforce: 'post',
          transform(code: string, id: string) {
            if (id.includes('vite/dist/client/client.mjs') || id === '/@vite/client') {
              return code
                .replace(
                  'transport.connect(createHMRHandler(handleMessage));',
                  '/* HMR WebSocket disabled in single-port preview */'
                )
                .replace(
                  'setupForwardConsoleHandler(transport, forwardConsole);',
                  '/* Forward console disabled with HMR WebSocket */'
                )
                .replace(
                  'else throw new SendBeforeConnectError("send was called before connect");',
                  'else return;'
                );
            }
          },
        },
      ],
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
    console.log(`BedFinder SQLite server running at http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start BedFinder server:', err);
  process.exit(1);
});
