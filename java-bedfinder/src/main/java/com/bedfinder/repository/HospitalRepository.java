package com.bedfinder.repository;

import com.bedfinder.db.DatabaseConnection;
import com.bedfinder.model.Hospital;
import com.bedfinder.model.Hospital.BedCategories;
import com.bedfinder.model.Hospital.BedCount;

import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.ThreadLocalRandom;

/**
 * JDBC repository for Hospitals and BedAvailability tables.
 * Every query uses PreparedStatement to protect against SQL injection.
 */
public class HospitalRepository {

    private final DatabaseConnection db;

    public HospitalRepository(DatabaseConnection db) {
        this.db = db;
    }

    public List<Hospital> findAll() throws SQLException {
        String sql = """
            SELECT h.id, h.name, h.city, h.state, h.area, h.address, h.phone, h.hospital_type,
                   b.general_available, b.general_total, b.icu_available, b.icu_total,
                   b.emergency_available, b.emergency_total, b.last_updated
            FROM Hospitals h
            JOIN BedAvailability b ON b.hospital_id = h.id
            ORDER BY h.city ASC, h.name ASC
            """;
        List<Hospital> list = new ArrayList<>();
        try (Connection conn = db.getConnection();
             PreparedStatement ps = conn.prepareStatement(sql);
             ResultSet rs = ps.executeQuery()) {
            while (rs.next()) {
                list.add(mapRow(rs));
            }
        }
        return list;
    }

    public Optional<Hospital> findById(String id) throws SQLException {
        String sql = """
            SELECT h.id, h.name, h.city, h.state, h.area, h.address, h.phone, h.hospital_type,
                   b.general_available, b.general_total, b.icu_available, b.icu_total,
                   b.emergency_available, b.emergency_total, b.last_updated
            FROM Hospitals h
            JOIN BedAvailability b ON b.hospital_id = h.id
            WHERE h.id = ?
            """;
        try (Connection conn = db.getConnection();
             PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setString(1, id);
            try (ResultSet rs = ps.executeQuery()) {
                if (rs.next()) {
                    return Optional.of(mapRow(rs));
                }
            }
        }
        return Optional.empty();
    }

    public void insertHospital(Hospital h, String email, String facilitiesJson) throws SQLException {
        String now = Instant.now().toString();
        try (Connection conn = db.getConnection()) {
            conn.setAutoCommit(false);
            try (PreparedStatement psH = conn.prepareStatement("""
                    INSERT INTO Hospitals (id, name, city, state, area, address, phone, email, hospital_type, facilities_json, is_demo_data, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
                    """);
                 PreparedStatement psB = conn.prepareStatement("""
                    INSERT INTO BedAvailability (hospital_id, general_available, general_total, icu_available, icu_total, emergency_available, emergency_total, last_updated)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    """)) {
                psH.setString(1, h.getId());
                psH.setString(2, h.getName());
                psH.setString(3, h.getCity());
                psH.setString(4, h.getState());
                psH.setString(5, h.getArea());
                psH.setString(6, h.getAddress());
                psH.setString(7, h.getPhone());
                psH.setString(8, email);
                psH.setString(9, h.getHospitalType());
                psH.setString(10, facilitiesJson);
                psH.setString(11, now);
                psH.executeUpdate();

                psB.setString(1, h.getId());
                psB.setInt(2, h.getBeds().getGeneral().getAvailable());
                psB.setInt(3, h.getBeds().getGeneral().getTotal());
                psB.setInt(4, h.getBeds().getIcu().getAvailable());
                psB.setInt(5, h.getBeds().getIcu().getTotal());
                psB.setInt(6, h.getBeds().getEmergency().getAvailable());
                psB.setInt(7, h.getBeds().getEmergency().getTotal());
                psB.setString(8, now);
                psB.executeUpdate();

                conn.commit();
            } catch (SQLException ex) {
                conn.rollback();
                throw ex;
            } finally {
                conn.setAutoCommit(true);
            }
        }
    }

    public boolean updateBeds(String id, int gAvail, int gTotal, int iAvail, int iTotal, int eAvail, int eTotal) throws SQLException {
        String sql = """
            UPDATE BedAvailability
            SET general_available = ?, general_total = ?, icu_available = ?, icu_total = ?,
                emergency_available = ?, emergency_total = ?, last_updated = ?
            WHERE hospital_id = ?
            """;
        try (Connection conn = db.getConnection();
             PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setInt(1, gAvail);
            ps.setInt(2, gTotal);
            ps.setInt(3, iAvail);
            ps.setInt(4, iTotal);
            ps.setInt(5, eAvail);
            ps.setInt(6, eTotal);
            ps.setString(7, Instant.now().toString());
            ps.setString(8, id);
            return ps.executeUpdate() > 0;
        }
    }

    public boolean deleteHospital(String id) throws SQLException {
        try (Connection conn = db.getConnection();
             PreparedStatement ps = conn.prepareStatement("DELETE FROM Hospitals WHERE id = ?")) {
            ps.setString(1, id);
            return ps.executeUpdate() > 0;
        }
    }

    public int refreshDemoCounts() throws SQLException {
        List<Hospital> all = findAll();
        String now = Instant.now().toString();
        try (Connection conn = db.getConnection()) {
            conn.setAutoCommit(false);
            try (PreparedStatement ps = conn.prepareStatement("""
                    UPDATE BedAvailability
                    SET general_available = ?, icu_available = ?, emergency_available = ?, last_updated = ?
                    WHERE hospital_id = ?
                    """)) {
                for (Hospital h : all) {
                    int g = jitter(h.getBeds().getGeneral().getAvailable(), h.getBeds().getGeneral().getTotal(), 3);
                    int i = jitter(h.getBeds().getIcu().getAvailable(), h.getBeds().getIcu().getTotal(), 2);
                    int e = jitter(h.getBeds().getEmergency().getAvailable(), h.getBeds().getEmergency().getTotal(), 2);
                    ps.setInt(1, g);
                    ps.setInt(2, i);
                    ps.setInt(3, e);
                    ps.setString(4, now);
                    ps.setString(5, h.getId());
                    ps.executeUpdate();
                }
                conn.commit();
            } catch (SQLException ex) {
                conn.rollback();
                throw ex;
            } finally {
                conn.setAutoCommit(true);
            }
        }
        return all.size();
    }

    private int jitter(int current, int total, int maxStep) {
        int delta = ThreadLocalRandom.current().nextInt(-maxStep, maxStep + 1);
        return Math.max(0, Math.min(total, current + delta));
    }

    private Hospital mapRow(ResultSet rs) throws SQLException {
        BedCategories beds = new BedCategories(
                new BedCount(rs.getInt("general_available"), rs.getInt("general_total")),
                new BedCount(rs.getInt("icu_available"), rs.getInt("icu_total")),
                new BedCount(rs.getInt("emergency_available"), rs.getInt("emergency_total"))
        );
        return new Hospital(
                rs.getString("id"),
                rs.getString("name"),
                rs.getString("city"),
                rs.getString("state"),
                rs.getString("area"),
                rs.getString("address"),
                rs.getString("phone"),
                rs.getString("hospital_type"),
                beds,
                rs.getString("last_updated")
        );
    }
}
