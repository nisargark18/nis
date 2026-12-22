package com.bedfinder.db;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.time.Instant;

/**
 * Manages SQLite JDBC connections and initializes the relational schema.
 * Uses prepared statements everywhere to prevent SQL injection.
 */
public final class DatabaseConnection {

    private final String jdbcUrl;

    public DatabaseConnection(String dbFilePath) {
        this.jdbcUrl = "jdbc:sqlite:" + dbFilePath;
    }

    public Connection getConnection() throws SQLException {
        Connection conn = DriverManager.getConnection(jdbcUrl);
        try (Statement stmt = conn.createStatement()) {
            stmt.execute("PRAGMA foreign_keys = ON;");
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

            int count = 0;
            try (ResultSet rs = stmt.executeQuery("SELECT COUNT(*) FROM Hospitals")) {
                if (rs.next()) {
                    count = rs.getInt(1);
                }
            }

            if (count == 0) {
                seedHospitals(conn);
            }
        }
    }

    private void seedHospitals(Connection conn) throws SQLException {
        String now = Instant.now().toString();
        Object[][] seeds = {
            {"blr-01", "Victoria City Medical Centre", "Bengaluru", "Karnataka", "KR Market", "Fort Road, Near KR Market, Bengaluru 560002", "080-5550-1001", "victoria.demo@bedfinder.example", "Government", "[\"24/7 Emergency\",\"Trauma Unit\",\"Oxygen Pipeline\",\"Diagnostic Lab\"]", 24, 80, 5, 18, 6, 16},
            {"blr-02", "Indiranagar Multi-Specialty Hospital", "Bengaluru", "Karnataka", "Indiranagar", "100 Feet Road, HAL 2nd Stage, Bengaluru 560038", "080-5550-1024", "indiranagar.demo@bedfinder.example", "Multi-Specialty", "[\"Cardiac ICU\",\"CT & MRI Scan\",\"24/7 Pharmacy\",\"Blood Bank\"]", 14, 55, 2, 14, 4, 10},
            {"blr-03", "Jayanagar Heart & General Hospital", "Bengaluru", "Karnataka", "Jayanagar", "4th Block, 11th Main Road, Bengaluru 560011", "080-5550-1048", "jayanagar.demo@bedfinder.example", "Multi-Specialty", "[\"Cardiology Care\",\"Ventilator Support\",\"Dialysis Centre\"]", 19, 60, 4, 12, 3, 12},
            {"tmk-01", "Tumakuru District General Hospital", "Tumakuru", "Karnataka", "MG Road", "B.H. Road, Near Town Hall Circle, Tumakuru 572101", "0816-555-2001", "tumakuru.district@bedfinder.example", "Government", "[\"24/7 Emergency\",\"Maternity Ward\",\"Oxygen Pipeline\"]", 22, 70, 4, 14, 6, 14},
            {"tmk-02", "Siddaganga Medical & Research Centre", "Tumakuru", "Karnataka", "Batawadi", "Old NH-4 Service Road, Batawadi, Tumakuru 572103", "0816-555-2019", "siddaganga.demo@bedfinder.example", "Teaching Hospital", "[\"Research ICU\",\"MRI & CT Scan\",\"Blood Bank\"]", 18, 64, 3, 12, 4, 10},
            {"mys-01", "KR Heritage General Hospital", "Mysuru", "Karnataka", "Irwin Road", "Irwin Road, Near City Railway Station, Mysuru 570001", "0821-555-3004", "kr.demo@bedfinder.example", "Government", "[\"24/7 Emergency\",\"General Medicine\",\"Blood Bank\"]", 26, 75, 5, 15, 4, 12},
            {"mys-02", "Bannimantap Teaching Medical Centre", "Mysuru", "Karnataka", "MG Road", "Agrahara Circle, MG Road, Mysuru 570004", "0821-555-3028", "bannimantap.demo@bedfinder.example", "Teaching Hospital", "[\"Neuro ICU\",\"CT Scan\",\"24/7 Lab\"]", 17, 58, 3, 14, 5, 12}
        };

        conn.setAutoCommit(false);
        try (PreparedStatement insertHospital = conn.prepareStatement("""
                INSERT INTO Hospitals (id, name, city, state, area, address, phone, email, hospital_type, facilities_json, is_demo_data, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
                """);
             PreparedStatement insertBeds = conn.prepareStatement("""
                INSERT INTO BedAvailability (hospital_id, general_available, general_total, icu_available, icu_total, emergency_available, emergency_total, last_updated)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """)) {
            for (Object[] s : seeds) {
                insertHospital.setString(1, (String) s[0]);
                insertHospital.setString(2, (String) s[1]);
                insertHospital.setString(3, (String) s[2]);
                insertHospital.setString(4, (String) s[3]);
                insertHospital.setString(5, (String) s[4]);
                insertHospital.setString(6, (String) s[5]);
                insertHospital.setString(7, (String) s[6]);
                insertHospital.setString(8, (String) s[7]);
                insertHospital.setString(9, (String) s[8]);
                insertHospital.setString(10, (String) s[9]);
                insertHospital.setString(11, now);
                insertHospital.executeUpdate();

                insertBeds.setString(1, (String) s[0]);
                insertBeds.setInt(2, (Integer) s[10]);
                insertBeds.setInt(3, (Integer) s[11]);
                insertBeds.setInt(4, (Integer) s[12]);
                insertBeds.setInt(5, (Integer) s[13]);
                insertBeds.setInt(6, (Integer) s[14]);
                insertBeds.setInt(7, (Integer) s[15]);
                insertBeds.setString(8, now);
                insertBeds.executeUpdate();
            }
            conn.commit();
        } catch (SQLException ex) {
            conn.rollback();
            throw ex;
        } finally {
            conn.setAutoCommit(true);
        }
    }
}
