package com.bedfinder.service;

import com.bedfinder.db.DatabaseConnection;
import com.bedfinder.model.Booking;

import java.security.SecureRandom;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.sql.Types;
import java.time.Instant;
import java.time.Year;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Optional;

/**
 * Manages bed booking requests, ownership linkage, and transactional approve/reject status updates.
 */
public class BookingService {

    private final DatabaseConnection db;
    private final SecureRandom random = new SecureRandom();

    public BookingService(DatabaseConnection db) {
        this.db = db;
    }

    public Booking createRequest(
            String hospitalId, String patientName, int age, String contactNumber,
            String bedCategory, int bedsRequested, String notes
    ) throws SQLException {
        return createRequest(hospitalId, null, patientName, age, contactNumber, bedCategory, bedsRequested, notes);
    }

    public Booking createRequest(
            String hospitalId, Long userId, String patientName, int age, String contactNumber,
            String bedCategory, int bedsRequested, String notes
    ) throws SQLException {
        String hId = hospitalId == null ? "" : hospitalId.trim();
        String name = patientName == null ? "" : patientName.trim().replaceAll("\\s+", " ");
        String contact = contactNumber == null ? "" : contactNumber.trim();
        String category = bedCategory == null ? "" : bedCategory.trim().toLowerCase(Locale.ROOT);
        String cleanNotes = notes == null ? "" : notes.trim();
        if (cleanNotes.length() > 400) cleanNotes = cleanNotes.substring(0, 400);

        if (hId.isEmpty()) throw new IllegalArgumentException("Please select a valid hospital.");
        if (name.length() < 2 || name.length() > 80 || !name.matches("^[a-zA-Z\\s.'\\-]+$")) {
            throw new IllegalArgumentException("Patient name must be 2–80 letters.");
        }
        if (age < 0 || age > 125) {
            throw new IllegalArgumentException("Age must be a whole number between 0 and 125.");
        }
        String digits = contact.replaceAll("\\D", "");
        if (digits.length() < 8 || digits.length() > 15) {
            throw new IllegalArgumentException("Contact number must contain 8 to 15 digits.");
        }
        if (!category.equals("general") && !category.equals("icu") && !category.equals("emergency")) {
            throw new IllegalArgumentException("Bed category must be general, icu, or emergency.");
        }
        if (bedsRequested < 1 || bedsRequested > 5) {
            throw new IllegalArgumentException("Requested beds must be between 1 and 5.");
        }

        String availCol = availableColumnFor(category);
        try (Connection conn = db.getConnection()) {
            String checkSql = "SELECT h.name, b." + availCol + " AS avail FROM Hospitals h JOIN BedAvailability b ON b.hospital_id = h.id WHERE h.id = ?";
            String hospitalName;
            int avail;
            try (PreparedStatement ps = conn.prepareStatement(checkSql)) {
                ps.setString(1, hId);
                try (ResultSet rs = ps.executeQuery()) {
                    if (!rs.next()) {
                        throw new IllegalArgumentException("Selected hospital does not exist.");
                    }
                    hospitalName = rs.getString("name");
                    avail = rs.getInt("avail");
                }
            }
            if (bedsRequested > avail) {
                throw new IllegalStateException("Only " + avail + " " + category.toUpperCase(Locale.ROOT)
                        + " bed(s) currently listed as available at " + hospitalName + " (demonstration data).");
            }

            String requestId = generateRequestId();
            String now = Instant.now().toString();
            String insertSql = """
                INSERT INTO Bookings (request_id, hospital_id, user_id, patient_name, age, contact_number, bed_category, beds_requested, notes, status, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', ?, ?)
            """;
            long createdId;
            try (PreparedStatement ps = conn.prepareStatement(insertSql, Statement.RETURN_GENERATED_KEYS)) {
                ps.setString(1, requestId);
                ps.setString(2, hId);
                if (userId != null) {
                    ps.setLong(3, userId);
                } else {
                    ps.setNull(3, Types.INTEGER);
                }
                ps.setString(4, name);
                ps.setInt(5, age);
                ps.setString(6, contact);
                ps.setString(7, category);
                ps.setInt(8, bedsRequested);
                ps.setString(9, cleanNotes);
                ps.setString(10, now);
                ps.setString(11, now);
                ps.executeUpdate();
                try (ResultSet keys = ps.getGeneratedKeys()) {
                    keys.next();
                    createdId = keys.getLong(1);
                }
            }
            return findById(conn, createdId, false).orElseThrow();
        }
    }

    public Optional<Booking> findByRequestIdMasked(String rawRequestId) throws SQLException {
        String reqId = rawRequestId == null ? "" : rawRequestId.trim().toUpperCase(Locale.ROOT);
        if (!reqId.matches("^BF-\\d{4}-[A-Z0-9]{4,10}$")) {
            throw new IllegalArgumentException("Please enter a valid request ID (for example, BF-2026-A1B2C3).");
        }
        String sql = """
            SELECT b.*, h.name AS hospital_name, h.city AS city
            FROM Bookings b
            JOIN Hospitals h ON h.id = b.hospital_id
            WHERE b.request_id = ?
        """;
        try (Connection conn = db.getConnection();
             PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setString(1, reqId);
            try (ResultSet rs = ps.executeQuery()) {
                if (rs.next()) {
                    return Optional.of(mapRow(rs, true));
                }
            }
        }
        return Optional.empty();
    }

    public List<Booking> listForUser(long userId) throws SQLException {
        String sql = """
            SELECT b.*, h.name AS hospital_name, h.city AS city
            FROM Bookings b
            JOIN Hospitals h ON h.id = b.hospital_id
            WHERE b.user_id = ?
            ORDER BY b.created_at DESC
        """;
        List<Booking> list = new ArrayList<>();
        try (Connection conn = db.getConnection();
             PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setLong(1, userId);
            try (ResultSet rs = ps.executeQuery()) {
                while (rs.next()) {
                    list.add(mapRow(rs, false));
                }
            }
        }
        return list;
    }

    public List<Booking> listAllForAdmin() throws SQLException {
        String sql = """
            SELECT b.*, h.name AS hospital_name, h.city AS city
            FROM Bookings b
            JOIN Hospitals h ON h.id = b.hospital_id
            ORDER BY CASE b.status WHEN 'Pending' THEN 0 WHEN 'Approved' THEN 1 ELSE 2 END, b.created_at DESC
        """;
        List<Booking> list = new ArrayList<>();
        try (Connection conn = db.getConnection();
             PreparedStatement ps = conn.prepareStatement(sql);
             ResultSet rs = ps.executeQuery()) {
            while (rs.next()) {
                list.add(mapRow(rs, false));
            }
        }
        return list;
    }

    public Booking updateBookingStatus(long bookingId, String newStatus) throws SQLException {
        if (!"Approved".equals(newStatus) && !"Rejected".equals(newStatus) && !"Pending".equals(newStatus)) {
            throw new IllegalArgumentException("Status must be Approved, Rejected, or Pending.");
        }
        String now = Instant.now().toString();
        try (Connection conn = db.getConnection()) {
            conn.setAutoCommit(false);
            try {
                Optional<Booking> existingOpt = findById(conn, bookingId, false);
                if (existingOpt.isEmpty()) {
                    conn.rollback();
                    throw new IllegalArgumentException("Booking request not found.");
                }
                Booking booking = existingOpt.get();
                String oldStatus = booking.getStatus();
                if (!oldStatus.equals(newStatus)) {
                    String availCol = availableColumnFor(booking.getBedCategory());
                    String totalCol = totalColumnFor(booking.getBedCategory());
                    int avail;
                    int total;
                    try (PreparedStatement ps = conn.prepareStatement(
                            "SELECT " + availCol + " AS avail, " + totalCol + " AS total FROM BedAvailability WHERE hospital_id = ?")) {
                        ps.setString(1, booking.getHospitalId());
                        try (ResultSet rs = ps.executeQuery()) {
                            rs.next();
                            avail = rs.getInt("avail");
                            total = rs.getInt("total");
                        }
                    }

                    if ("Approved".equals(newStatus)) {
                        if (avail < booking.getBedsRequested()) {
                            conn.rollback();
                            throw new IllegalStateException("Cannot approve: only " + avail + " "
                                    + booking.getBedCategory().toUpperCase(Locale.ROOT) + " bed(s) remain.");
                        }
                        try (PreparedStatement ps = conn.prepareStatement(
                                "UPDATE BedAvailability SET " + availCol + " = " + availCol + " - ?, last_updated = ? WHERE hospital_id = ?")) {
                            ps.setInt(1, booking.getBedsRequested());
                            ps.setString(2, now);
                            ps.setString(3, booking.getHospitalId());
                            ps.executeUpdate();
                        }
                    } else if ("Approved".equals(oldStatus)) {
                        int restored = Math.min(total, avail + booking.getBedsRequested());
                        try (PreparedStatement ps = conn.prepareStatement(
                                "UPDATE BedAvailability SET " + availCol + " = ?, last_updated = ? WHERE hospital_id = ?")) {
                            ps.setInt(1, restored);
                            ps.setString(2, now);
                            ps.setString(3, booking.getHospitalId());
                            ps.executeUpdate();
                        }
                    }

                    try (PreparedStatement ps = conn.prepareStatement("UPDATE Bookings SET status = ?, updated_at = ? WHERE id = ?")) {
                        ps.setString(1, newStatus);
                        ps.setString(2, now);
                        ps.setLong(3, bookingId);
                        ps.executeUpdate();
                    }
                }
                Booking updated = findById(conn, bookingId, false).orElseThrow();
                conn.commit();
                return updated;
            } catch (SQLException | RuntimeException ex) {
                conn.rollback();
                throw ex;
            }
        }
    }

    public int countBookings() throws SQLException {
        try (Connection conn = db.getConnection();
             Statement st = conn.createStatement();
             ResultSet rs = st.executeQuery("SELECT COUNT(*) FROM Bookings")) {
            return rs.next() ? rs.getInt(1) : 0;
        }
    }

    private Optional<Booking> findById(Connection conn, long id, boolean mask) throws SQLException {
        String sql = """
            SELECT b.*, h.name AS hospital_name, h.city AS city
            FROM Bookings b
            JOIN Hospitals h ON h.id = b.hospital_id
            WHERE b.id = ?
        """;
        try (PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setLong(1, id);
            try (ResultSet rs = ps.executeQuery()) {
                if (rs.next()) {
                    return Optional.of(mapRow(rs, mask));
                }
            }
        }
        return Optional.empty();
    }

    private Booking mapRow(ResultSet rs, boolean maskContact) throws SQLException {
        Booking b = new Booking();
        b.setId(rs.getLong("id"));
        b.setRequestId(rs.getString("request_id"));
        b.setHospitalId(rs.getString("hospital_id"));
        b.setHospitalName(rs.getString("hospital_name"));
        b.setCity(rs.getString("city"));
        long uid = rs.getLong("user_id");
        b.setUserId(rs.wasNull() ? null : uid);
        b.setPatientName(rs.getString("patient_name"));
        b.setAge(rs.getInt("age"));
        String phone = rs.getString("contact_number");
        if (maskContact) {
            phone = phone.length() > 4
                    ? "*".repeat(Math.max(4, phone.length() - 4)) + phone.substring(phone.length() - 4)
                    : "****";
        }
        b.setContactNumber(phone);
        b.setBedCategory(rs.getString("bed_category"));
        b.setBedsRequested(rs.getInt("beds_requested"));
        b.setNotes(rs.getString("notes"));
        b.setStatus(rs.getString("status"));
        b.setCreatedAt(rs.getString("created_at"));
        b.setUpdatedAt(rs.getString("updated_at"));
        return b;
    }

    private String availableColumnFor(String category) {
        return switch (category) {
            case "icu" -> "icu_available";
            case "emergency" -> "emergency_available";
            default -> "general_available";
        };
    }

    private String totalColumnFor(String category) {
        return switch (category) {
            case "icu" -> "icu_total";
            case "emergency" -> "emergency_total";
            default -> "general_total";
        };
    }

    private String generateRequestId() {
        byte[] bytes = new byte[3];
        random.nextBytes(bytes);
        StringBuilder sb = new StringBuilder();
        for (byte by : bytes) {
            sb.append(String.format("%02X", by));
        }
        return "BF-" + Year.now().getValue() + "-" + sb;
    }
}
