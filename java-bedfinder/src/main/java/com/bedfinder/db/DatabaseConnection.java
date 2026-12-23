package com.bedfinder.db;

import com.google.gson.Gson;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.time.Instant;
import java.util.List;

/**
 * Manages SQLite JDBC connections, schema creation, additive migrations, and demo data seeding.
 */
public class DatabaseConnection {

    private final String jdbcUrl;
    private final Gson gson = new Gson();

    public DatabaseConnection(String dbFilePath) {
        this.jdbcUrl = "jdbc:sqlite:" + dbFilePath;
    }

    public Connection getConnection() throws SQLException {
        Connection conn = DriverManager.getConnection(jdbcUrl);
        try (Statement pragma = conn.createStatement()) {
            pragma.execute("PRAGMA foreign_keys = ON;");
            pragma.execute("PRAGMA busy_timeout = 5000;");
        }
        return conn;
    }

    public void initializeSchemaAndSeed() throws SQLException {
        try (Connection conn = getConnection(); Statement stmt = conn.createStatement()) {
            stmt.execute("""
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
                )
            """);

            stmt.execute("""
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
                )
            """);

            stmt.execute("""
                CREATE TABLE IF NOT EXISTS Bookings (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    request_id TEXT NOT NULL UNIQUE,
                    hospital_id TEXT NOT NULL,
                    user_id INTEGER,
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
                )
            """);

            stmt.execute("""
                CREATE TABLE IF NOT EXISTS AdminUsers (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    username TEXT NOT NULL UNIQUE,
                    password_hash TEXT NOT NULL,
                    role TEXT NOT NULL DEFAULT 'admin',
                    created_at TEXT NOT NULL
                )
            """);

            stmt.execute("""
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
                )
            """);

            // Safe additive migrations for pre-existing database files
            ensureColumnExists(conn, "Bookings", "user_id", "INTEGER");
            ensureColumnExists(conn, "PatientAccounts", "age", "INTEGER");
            ensureColumnExists(conn, "PatientAccounts", "blood_group", "TEXT NOT NULL DEFAULT ''");
            ensureColumnExists(conn, "PatientAccounts", "city", "TEXT NOT NULL DEFAULT ''");
            ensureColumnExists(conn, "PatientAccounts", "emergency_contact", "TEXT NOT NULL DEFAULT ''");
            ensureColumnExists(conn, "PatientAccounts", "saved_lat", "REAL");
            ensureColumnExists(conn, "PatientAccounts", "saved_lng", "REAL");
            ensureColumnExists(conn, "PatientAccounts", "saved_accuracy", "REAL");
            ensureColumnExists(conn, "PatientAccounts", "saved_location_updated_at", "TEXT");

            seedHospitalsIfEmpty(conn);
        }
    }

    private void ensureColumnExists(Connection conn, String table, String column, String definition)
            throws SQLException {
        boolean found = false;
        try (Statement st = conn.createStatement();
             ResultSet rs = st.executeQuery("PRAGMA table_info(" + table + ")")) {
            while (rs.next()) {
                if (column.equalsIgnoreCase(rs.getString("name"))) {
                    found = true;
                    break;
                }
            }
        }
        if (!found) {
            try (Statement alter = conn.createStatement()) {
                alter.execute("ALTER TABLE " + table + " ADD COLUMN " + column + " " + definition);
            }
        }
    }

    private void seedHospitalsIfEmpty(Connection conn) throws SQLException {
        try (Statement countStmt = conn.createStatement();
             ResultSet rs = countStmt.executeQuery("SELECT COUNT(*) FROM Hospitals")) {
            if (rs.next() && rs.getInt(1) > 0) {
                return;
            }
        }

        String now = Instant.now().toString();
        String insertH = """
            INSERT INTO Hospitals (id, name, city, state, area, address, phone, email, hospital_type, facilities_json, is_demo_data, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
        """;
        String insertB = """
            INSERT INTO BedAvailability (hospital_id, general_available, general_total, icu_available, icu_total, emergency_available, emergency_total, last_updated)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """;

        Object[][] seeds = new Object[][]{
            {"blr-01", "Victoria City Medical Centre", "Bengaluru", "Karnataka", "KR Market", "Fort Road, Near KR Market, Bengaluru 560002", "080-5550-1001", "victoria.demo@bedfinder.example", "Government", List.of("24/7 Emergency", "Trauma Unit", "Oxygen Pipeline", "Diagnostic Lab", "Ambulance Bay"), 24, 80, 5, 18, 6, 16},
            {"blr-02", "Indiranagar Multi-Specialty Hospital", "Bengaluru", "Karnataka", "Indiranagar", "100 Feet Road, HAL 2nd Stage, Indiranagar, Bengaluru 560038", "080-5550-1024", "indiranagar.demo@bedfinder.example", "Multi-Specialty", List.of("Cardiac ICU", "CT & MRI Scan", "24/7 Pharmacy", "Surgical Suites", "Blood Bank"), 14, 55, 2, 14, 4, 10},
            {"blr-03", "Jayanagar Heart & General Hospital", "Bengaluru", "Karnataka", "Jayanagar", "4th Block, 11th Main Road, Jayanagar, Bengaluru 560011", "080-5550-1048", "jayanagar.demo@bedfinder.example", "Multi-Specialty", List.of("Cardiology Care", "Ventilator Support", "Dialysis Centre", "Digital X-Ray"), 19, 60, 4, 12, 3, 12},
            {"blr-04", "Hebbal Trauma & Emergency Centre", "Bengaluru", "Karnataka", "Hebbal", "Bellary Road, Opposite Lakefront Park, Hebbal, Bengaluru 560024", "080-5550-1072", "hebbal.demo@bedfinder.example", "Emergency Centre", List.of("Level-1 Trauma", "Triage Desk", "24/7 Ambulance", "Burn Care Unit"), 11, 40, 0, 10, 5, 14},
            {"blr-05", "Shivajinagar Teaching Hospital", "Bengaluru", "Karnataka", "Shivajinagar", "Lady Curzon Road, Tasker Town, Bengaluru 560001", "080-5550-1095", "shivajinagar.demo@bedfinder.example", "Teaching Hospital", List.of("Medical ICU", "Pediatric Wing", "24/7 Lab", "Blood Bank", "Oxygen Plant"), 31, 96, 6, 20, 7, 18},
            {"tmk-01", "Tumakuru District General Hospital", "Tumakuru", "Karnataka", "MG Road", "B.H. Road, Near Town Hall Circle, Tumakuru 572101", "0816-555-2001", "tumakuru.district@bedfinder.example", "Government", List.of("24/7 Emergency", "Maternity Ward", "Oxygen Pipeline", "Diagnostic Lab"), 22, 70, 4, 14, 6, 14},
            {"tmk-02", "Siddaganga Medical & Research Centre", "Tumakuru", "Karnataka", "Batawadi", "Old NH-4 Service Road, Batawadi, Tumakuru 572103", "0816-555-2019", "siddaganga.demo@bedfinder.example", "Teaching Hospital", List.of("Research ICU", "MRI & CT Scan", "24/7 Pharmacy", "Blood Bank", "Ambulance Service"), 18, 64, 3, 12, 4, 10},
            {"tmk-03", "Sri Devi Care Multi-Specialty Hospital", "Tumakuru", "Karnataka", "Sira Road", "NH-48 Sira Road, Near Lingapura Gate, Tumakuru 572106", "0816-555-2042", "sridevi.demo@bedfinder.example", "Multi-Specialty", List.of("Orthopedics", "Surgical ICU", "Digital X-Ray", "Dialysis Unit"), 12, 42, 1, 8, 2, 8},
            {"tmk-04", "Saraswathipuram Emergency Clinic", "Tumakuru", "Karnataka", "Saraswathipuram", "2nd Cross, Near Kuvempu Nagar Arch, Tumakuru 572105", "0816-555-2066", "saraswathi.demo@bedfinder.example", "Emergency Centre", List.of("Rapid Triage", "24/7 Ambulance", "Oxygen Beds", "Minor OT"), 8, 28, 2, 6, 3, 8},
            {"mys-01", "KR Heritage General Hospital", "Mysuru", "Karnataka", "Irwin Road", "Irwin Road, Near City Railway Station, Mysuru 570001", "0821-555-3004", "kr.demo@bedfinder.example", "Government", List.of("24/7 Emergency", "General Medicine", "Blood Bank", "Oxygen Supply"), 26, 75, 5, 15, 4, 12},
            {"mys-02", "Bannimantap Teaching Medical Centre", "Mysuru", "Karnataka", "MG Road", "Agrahara Circle, MG Road, Mysuru 570004", "0821-555-3028", "bannimantap.demo@bedfinder.example", "Teaching Hospital", List.of("Neuro ICU", "CT Scan", "Surgical Suites", "24/7 Lab"), 17, 58, 3, 14, 5, 12},
            {"mys-03", "Gokulam Valley Specialty Hospital", "Mysuru", "Karnataka", "Gokulam", "3rd Stage, Contour Road, Gokulam, Mysuru 570002", "0821-555-3051", "gokulam.demo@bedfinder.example", "Multi-Specialty", List.of("Cardiac Care", "Ventilator Support", "Pharmacy", "Ambulance"), 9, 36, 1, 9, 2, 8},
            {"mlr-01", "Coastal Civic General Hospital", "Mangaluru", "Karnataka", "Hampankatta", "GHS Road, Hampankatta, Mangaluru 575001", "0824-555-4012", "coastal.demo@bedfinder.example", "Government", List.of("24/7 Emergency", "Oxygen Plant", "Blood Bank", "Lab Services"), 20, 68, 4, 12, 3, 10},
            {"mlr-02", "Kankanady Multi-Specialty Institute", "Mangaluru", "Karnataka", "Kankanady", "Father Muller Road, Kankanady, Mangaluru 575002", "0824-555-4039", "kankanady.demo@bedfinder.example", "Multi-Specialty", List.of("Intensive Care", "MRI Scan", "Surgical ICU", "Pharmacy"), 15, 50, 2, 10, 4, 10},
            {"hbl-01", "North Karnataka Regional Hospital", "Hubballi", "Karnataka", "Vidyanagar", "PB Road, Vidyanagar, Hubballi 580021", "0836-555-5010", "nkregional.demo@bedfinder.example", "Teaching Hospital", List.of("Regional Trauma", "Medical ICU", "24/7 Lab", "Blood Bank"), 29, 85, 6, 18, 5, 14},
            {"hbl-02", "Deshpande Nagar Heart & Care", "Hubballi", "Karnataka", "Deshpande Nagar", "Station Road, Near Court Circle, Hubballi 580029", "0836-555-5034", "deshpande.demo@bedfinder.example", "Multi-Specialty", List.of("Cardiology", "Ventilator ICU", "Digital X-Ray", "Pharmacy"), 13, 44, 2, 10, 3, 8}
        };

        boolean prevAuto = conn.getAutoCommit();
        conn.setAutoCommit(false);
        try (PreparedStatement psH = conn.prepareStatement(insertH);
             PreparedStatement psB = conn.prepareStatement(insertB)) {
            for (Object[] s : seeds) {
                psH.setString(1, (String) s[0]);
                psH.setString(2, (String) s[1]);
                psH.setString(3, (String) s[2]);
                psH.setString(4, (String) s[3]);
                psH.setString(5, (String) s[4]);
                psH.setString(6, (String) s[5]);
                psH.setString(7, (String) s[6]);
                psH.setString(8, (String) s[7]);
                psH.setString(9, (String) s[8]);
                psH.setString(10, gson.toJson(s[9]));
                psH.setString(11, now);
                psH.addBatch();

                psB.setString(1, (String) s[0]);
                psB.setInt(2, (Integer) s[10]);
                psB.setInt(3, (Integer) s[11]);
                psB.setInt(4, (Integer) s[12]);
                psB.setInt(5, (Integer) s[13]);
                psB.setInt(6, (Integer) s[14]);
                psB.setInt(7, (Integer) s[15]);
                psB.setString(8, now);
                psB.addBatch();
            }
            psH.executeBatch();
            psB.executeBatch();
            conn.commit();
        } catch (SQLException ex) {
            conn.rollback();
            throw ex;
        } finally {
            conn.setAutoCommit(prevAuto);
        }
    }
}
