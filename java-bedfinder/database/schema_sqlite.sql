-- BedFinder Relational Database Schema (SQLite)
-- Enables foreign key enforcement and CHECK constraints.

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS Hospitals (
    id              TEXT PRIMARY KEY,
    name            TEXT NOT NULL,
    city            TEXT NOT NULL,
    state           TEXT NOT NULL DEFAULT 'Karnataka',
    area            TEXT NOT NULL,
    address         TEXT NOT NULL,
    phone           TEXT NOT NULL,
    email           TEXT NOT NULL DEFAULT 'desk@bedfinder-demo.local',
    hospital_type   TEXT NOT NULL,
    facilities_json TEXT NOT NULL DEFAULT '[]',
    is_demo_data    INTEGER NOT NULL DEFAULT 1,
    created_at      TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS BedAvailability (
    hospital_id         TEXT PRIMARY KEY,
    general_available   INTEGER NOT NULL CHECK (general_available >= 0),
    general_total       INTEGER NOT NULL CHECK (general_total >= 0),
    icu_available       INTEGER NOT NULL CHECK (icu_available >= 0),
    icu_total           INTEGER NOT NULL CHECK (icu_total >= 0),
    emergency_available INTEGER NOT NULL CHECK (emergency_available >= 0),
    emergency_total     INTEGER NOT NULL CHECK (emergency_total >= 0),
    last_updated        TEXT NOT NULL,
    FOREIGN KEY (hospital_id) REFERENCES Hospitals(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS Bookings (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    request_id      TEXT NOT NULL UNIQUE,
    hospital_id     TEXT NOT NULL,
    user_id         INTEGER,
    patient_name    TEXT NOT NULL,
    age             INTEGER NOT NULL CHECK (age >= 0 AND age <= 125),
    contact_number  TEXT NOT NULL,
    bed_category    TEXT NOT NULL CHECK (bed_category IN ('general', 'icu', 'emergency')),
    beds_requested  INTEGER NOT NULL CHECK (beds_requested >= 1 AND beds_requested <= 5),
    notes           TEXT NOT NULL DEFAULT '',
    status          TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Rejected')),
    created_at      TEXT NOT NULL,
    updated_at      TEXT NOT NULL,
    FOREIGN KEY (hospital_id) REFERENCES Hospitals(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES PatientAccounts(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS AdminUsers (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    username        TEXT NOT NULL UNIQUE,
    password_hash   TEXT NOT NULL,
    role            TEXT NOT NULL DEFAULT 'admin',
    created_at      TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS PatientAccounts (
    id                        INTEGER PRIMARY KEY AUTOINCREMENT,
    full_name                 TEXT NOT NULL,
    phone_digits              TEXT NOT NULL UNIQUE,
    phone_display             TEXT NOT NULL,
    role                      TEXT NOT NULL DEFAULT 'user',
    age                       INTEGER CHECK (age IS NULL OR (age >= 0 AND age <= 125)),
    blood_group               TEXT NOT NULL DEFAULT '',
    city                      TEXT NOT NULL DEFAULT '',
    emergency_contact         TEXT NOT NULL DEFAULT '',
    saved_lat                 REAL,
    saved_lng                 REAL,
    saved_accuracy            REAL,
    saved_location_updated_at TEXT,
    created_at                TEXT NOT NULL,
    last_login_at             TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_hospitals_city ON Hospitals(city);
CREATE INDEX IF NOT EXISTS idx_bookings_request_id ON Bookings(request_id);
CREATE INDEX IF NOT EXISTS idx_bookings_status ON Bookings(status);
CREATE INDEX IF NOT EXISTS idx_bookings_user_id ON Bookings(user_id);
