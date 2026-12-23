package com.bedfinder.repository;

import com.bedfinder.db.DatabaseConnection;
import com.bedfinder.model.Hospital;
import com.google.gson.Gson;
import com.google.gson.reflect.TypeToken;

import java.lang.reflect.Type;
import java.security.SecureRandom;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Optional;

/**
 * JDBC repository for Hospitals and BedAvailability using parameterized queries.
 */
public class HospitalRepository {

    private static final Type STRING_LIST_TYPE = new TypeToken<List<String>>() {}.getType();
    private final DatabaseConnection db;
    private final Gson gson = new Gson();
    private final SecureRandom random = new SecureRandom();

    public HospitalRepository(DatabaseConnection db) {
        this.db = db;
    }

    public List<Hospital> findAll() throws SQLException {
        String sql = """
            SELECT h.*, b.general_available, b.general_total, b.icu_available, b.icu_total,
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
            SELECT h.*, b.general_available, b.general_total, b.icu_available, b.icu_total,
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

    public String getLatestTimestamp() throws SQLException {
        try (Connection conn = db.getConnection();
             Statement st = conn.createStatement();
             ResultSet rs = st.executeQuery("SELECT MAX(last_updated) FROM BedAvailability")) {
            if (rs.next() && rs.getString(1) != null) {
                return rs.getString(1);
            }
        }
        return Instant.now().toString();
    }

    public int countHospitals() throws SQLException {
        try (Connection conn = db.getConnection();
             Statement st = conn.createStatement();
             ResultSet rs = st.executeQuery("SELECT COUNT(*) FROM Hospitals")) {
            return rs.next() ? rs.getInt(1) : 0;
        }
    }

    public int refreshDemoAvailability() throws SQLException {
        List<Hospital> all = findAll();
        String now = Instant.now().toString();
        String updateSql = """
            UPDATE BedAvailability
            SET general_available = ?, icu_available = ?, emergency_available = ?, last_updated = ?
            WHERE hospital_id = ?
        """;
        try (Connection conn = db.getConnection()) {
            conn.setAutoCommit(false);
            try (PreparedStatement ps = conn.prepareStatement(updateSql)) {
                for (Hospital h : all) {
                    int g = clamp(h.getBeds().getGeneral().getAvailable() + random.nextInt(7) - 3, 0, h.getBeds().getGeneral().getTotal());
                    int i = clamp(h.getBeds().getIcu().getAvailable() + random.nextInt(5) - 2, 0, h.getBeds().getIcu().getTotal());
                    int e = clamp(h.getBeds().getEmergency().getAvailable() + random.nextInt(5) - 2, 0, h.getBeds().getEmergency().getTotal());
                    ps.setInt(1, g);
                    ps.setInt(2, i);
                    ps.setInt(3, e);
                    ps.setString(4, now);
                    ps.setString(5, h.getId());
                    ps.addBatch();
                }
                ps.executeBatch();
                conn.commit();
            } catch (SQLException ex) {
                conn.rollback();
                throw ex;
            }
        }
        return all.size();
    }

    public Hospital createHospital(
            String name, String city, String state, String area, String address,
            String phone, String email, String hospitalType, List<String> facilities,
            int gAvail, int gTotal, int iAvail, int iTotal, int eAvail, int eTotal
    ) throws SQLException {
        String slug = city.toLowerCase(Locale.ROOT).replaceAll("[^a-z]", "");
        if (slug.length() > 3) slug = slug.substring(0, 3);
        if (slug.isEmpty()) slug = "hos";
        String id = slug + "-" + String.format("%04x", random.nextInt(0xFFFF));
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
                psH.setString(1, id);
                psH.setString(2, name);
                psH.setString(3, city);
                psH.setString(4, state);
                psH.setString(5, area);
                psH.setString(6, address);
                psH.setString(7, phone);
                psH.setString(8, email);
                psH.setString(9, hospitalType);
                psH.setString(10, gson.toJson(facilities));
                psH.setString(11, now);
                psH.executeUpdate();

                psB.setString(1, id);
                psB.setInt(2, gAvail);
                psB.setInt(3, gTotal);
                psB.setInt(4, iAvail);
                psB.setInt(5, iTotal);
                psB.setInt(6, eAvail);
                psB.setInt(7, eTotal);
                psB.setString(8, now);
                psB.executeUpdate();
                conn.commit();
            } catch (SQLException ex) {
                conn.rollback();
                throw ex;
            }
        }
        return findById(id).orElseThrow();
    }

    public Optional<Hospital> updateHospitalDetails(
            String id, String name, String city, String area, String address, String phone, String hospitalType
    ) throws SQLException {
        Optional<Hospital> existingOpt = findById(id);
        if (existingOpt.isEmpty()) return Optional.empty();
        Hospital existing = existingOpt.get();

        String sql = "UPDATE Hospitals SET name = ?, city = ?, area = ?, address = ?, phone = ?, hospital_type = ? WHERE id = ?";
        try (Connection conn = db.getConnection();
             PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setString(1, name != null && !name.isBlank() ? name : existing.getName());
            ps.setString(2, city != null && !city.isBlank() ? city : existing.getCity());
            ps.setString(3, area != null && !area.isBlank() ? area : existing.getArea());
            ps.setString(4, address != null && !address.isBlank() ? address : existing.getAddress());
            ps.setString(5, phone != null && !phone.isBlank() ? phone : existing.getPhone());
            ps.setString(6, isAllowedType(hospitalType) ? hospitalType : existing.getHospitalType());
            ps.setString(7, id);
            ps.executeUpdate();
        }
        return findById(id);
    }

    public Optional<Hospital> updateBeds(
            String id, int gAvail, int gTotal, int iAvail, int iTotal, int eAvail, int eTotal
    ) throws SQLException {
        if (findById(id).isEmpty()) return Optional.empty();
        String now = Instant.now().toString();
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
            ps.setString(7, now);
            ps.setString(8, id);
            ps.executeUpdate();
        }
        return findById(id);
    }

    public boolean deleteHospital(String id) throws SQLException {
        try (Connection conn = db.getConnection();
             PreparedStatement ps = conn.prepareStatement("DELETE FROM Hospitals WHERE id = ?")) {
            ps.setString(1, id);
            return ps.executeUpdate() > 0;
        }
    }

    private Hospital mapRow(ResultSet rs) throws SQLException {
        Hospital h = new Hospital();
        h.setId(rs.getString("id"));
        h.setName(rs.getString("name"));
        h.setCity(rs.getString("city"));
        h.setState(rs.getString("state"));
        h.setArea(rs.getString("area"));
        h.setAddress(rs.getString("address"));
        h.setPhone(rs.getString("phone"));
        h.setEmail(rs.getString("email"));
        h.setHospitalType(rs.getString("hospital_type"));
        List<String> facilities = gson.fromJson(rs.getString("facilities_json"), STRING_LIST_TYPE);
        h.setFacilities(facilities != null ? facilities : List.of());
        h.setBeds(new Hospital.Beds(
                new Hospital.BedCount(rs.getInt("general_available"), rs.getInt("general_total")),
                new Hospital.BedCount(rs.getInt("icu_available"), rs.getInt("icu_total")),
                new Hospital.BedCount(rs.getInt("emergency_available"), rs.getInt("emergency_total"))
        ));
        h.setLastUpdated(rs.getString("last_updated"));
        h.setDemoData(true);
        return h;
    }

    private boolean isAllowedType(String type) {
        return "Government".equals(type) || "Multi-Specialty".equals(type)
                || "Teaching Hospital".equals(type) || "Emergency Centre".equals(type);
    }

    private int clamp(int value, int min, int max) {
        return Math.max(min, Math.min(max, value));
    }
}
