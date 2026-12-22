package com.bedfinder.service;

import com.bedfinder.db.DatabaseConnection;
import com.bedfinder.model.Booking;

import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.security.spec.InvalidKeySpecException;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.time.Instant;
import java.time.Year;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.PBEKeySpec;

/**
 * Handles transactional bed booking requests and secure admin authentication.
 * Database transactions prevent two concurrent approvals from double-booking the same beds.
 */
public class BookingService {

    private final DatabaseConnection db;
    private final SecureRandom random = new SecureRandom();

    public BookingService(DatabaseConnection db) {
        this.db = db;
    }

    public Booking createRequest(
            String hospitalId,
            String patientName,
            int age,
            String contactNumber,
            String bedCategory,
            int bedsRequested,
            String notes
    ) throws SQLException {
        String cleanName = patientName == null ? "" : patientName.trim();
        String cleanPhone = contactNumber == null ? "" : contactNumber.trim();
        String cat = bedCategory == null ? "" : bedCategory.trim().toLowerCase(Locale.ROOT);
        String cleanNotes = notes == null ? "" : notes.trim();

        if (cleanName.length() < 2) throw new IllegalArgumentException("Patient name must be at least 2 characters.");
        if (age < 0 || age > 125) throw new IllegalArgumentException("Age must be between 0 and 125.");
        if (cleanPhone.replaceAll("\\D", "").length() < 8) throw new IllegalArgumentException("Valid contact number is required.");
        if (!"general".equals(cat) && !"icu".equals(cat) && !"emergency".equals(cat)) {
            throw new IllegalArgumentException("Bed category must be general, icu, or emergency.");
        }
        if (bedsRequested < 1 || bedsRequested > 5) {
            throw new IllegalArgumentException("Requested beds must be between 1 and 5.");
        }

        String availCol = columnFor(cat, true);
        String requestId = "BF-" + Year.now().getValue() + "-"
                + UUID.randomUUID().toString().replace("-", "").substring(0, 6).toUpperCase(Locale.ROOT);
        String now = Instant.now().toString();

        try (Connection conn = db.getConnection()) {
            try (PreparedStatement check = conn.prepareStatement(
                    "SELECT h.name, h.city, b." + availCol + " AS avail FROM Hospitals h JOIN BedAvailability b ON b.hospital_id = h.id WHERE h.id = ?")) {
                check.setString(1, hospitalId);
                try (ResultSet rs = check.executeQuery()) {
                    if (!rs.next()) {
                        throw new IllegalArgumentException("Selected hospital does not exist.");
                    }
                    int avail = rs.getInt("avail");
                    if (bedsRequested > avail) {
                        throw new IllegalStateException("Only " + avail + " " + cat.toUpperCase(Locale.ROOT) + " bed(s) currently available.");
                    }
                }
            }

            try (PreparedStatement insert = conn.prepareStatement("""
                    INSERT INTO Bookings (request_id, hospital_id, patient_name, age, contact_number, bed_category, beds_requested, notes, status, created_at, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Pending', ?, ?)
                    """, Statement.RETURN_GENERATED_KEYS)) {
                insert.setString(1, requestId);
                insert.setString(2, hospitalId);
                insert.setString(3, cleanName);
                insert.setInt(4, age);
                insert.setString(5, cleanPhone);
                insert.setString(6, cat);
                insert.setInt(7, bedsRequested);
                insert.setString(8, cleanNotes);
                insert.setString(9, now);
                insert.setString(10, now);
                insert.executeUpdate();
            }
        }

        return findByRequestId(requestId, true).orElseThrow();
    }

    public Optional<Booking> findByRequestId(String requestId, boolean maskContact) throws SQLException {
        String sql = """
            SELECT b.*, h.name AS hospital_name, h.city AS city
            FROM Bookings b
            JOIN Hospitals h ON h.id = b.hospital_id
            WHERE b.request_id = ?
            """;
        try (Connection conn = db.getConnection();
             PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setString(1, requestId.trim().toUpperCase(Locale.ROOT));
            try (ResultSet rs = ps.executeQuery()) {
                if (rs.next()) {
                    return Optional.of(mapBooking(rs, maskContact));
                }
            }
        }
        return Optional.empty();
    }

    public List<Booking> findAllForAdmin() throws SQLException {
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
                list.add(mapBooking(rs, false));
            }
        }
        return list;
    }

    /**
     * Updates booking status inside an ACID SQLite transaction so two simultaneous
     * approvals cannot reserve the same remaining bed.
     */
    public Booking updateBookingStatus(long bookingId, String newStatus) throws SQLException {
        if (!"Approved".equals(newStatus) && !"Rejected".equals(newStatus) && !"Pending".equals(newStatus)) {
            throw new IllegalArgumentException("Status must be Approved, Rejected, or Pending.");
        }

        String now = Instant.now().toString();
        try (Connection conn = db.getConnection()) {
            conn.setAutoCommit(false);
            try {
                String hospitalId;
                String oldStatus;
                String category;
                int requested;

                try (PreparedStatement ps = conn.prepareStatement(
                        "SELECT hospital_id, status, bed_category, beds_requested FROM Bookings WHERE id = ?")) {
                    ps.setLong(1, bookingId);
                    try (ResultSet rs = ps.executeQuery()) {
                        if (!rs.next()) {
                            throw new IllegalArgumentException("Booking request not found.");
                        }
                        hospitalId = rs.getString("hospital_id");
                        oldStatus = rs.getString("status");
                        category = rs.getString("bed_category");
                        requested = rs.getInt("beds_requested");
                    }
                }

                if (!oldStatus.equals(newStatus)) {
                    String availCol = columnFor(category, true);
                    String totalCol = columnFor(category, false);

                    if ("Approved".equals(newStatus) && !"Approved".equals(oldStatus)) {
                        int avail = 0;
                        try (PreparedStatement bedPs = conn.prepareStatement(
                                "SELECT " + availCol + " FROM BedAvailability WHERE hospital_id = ?")) {
                            bedPs.setString(1, hospitalId);
                            try (ResultSet rs = bedPs.executeQuery()) {
                                if (rs.next()) avail = rs.getInt(1);
                            }
                        }
                        if (avail < requested) {
                            throw new IllegalStateException("Insufficient " + category.toUpperCase(Locale.ROOT) + " beds remaining.");
                        }
                        try (PreparedStatement dec = conn.prepareStatement(
                                "UPDATE BedAvailability SET " + availCol + " = " + availCol + " - ?, last_updated = ? WHERE hospital_id = ?")) {
                            dec.setInt(1, requested);
                            dec.setString(2, now);
                            dec.setString(3, hospitalId);
                            dec.executeUpdate();
                        }
                    } else if ("Approved".equals(oldStatus) && !"Approved".equals(newStatus)) {
                        try (PreparedStatement inc = conn.prepareStatement(
                                "UPDATE BedAvailability SET " + availCol + " = MIN(" + totalCol + ", " + availCol + " + ?), last_updated = ? WHERE hospital_id = ?")) {
                            inc.setInt(1, requested);
                            inc.setString(2, now);
                            inc.setString(3, hospitalId);
                            inc.executeUpdate();
                        }
                    }

                    try (PreparedStatement upd = conn.prepareStatement(
                            "UPDATE Bookings SET status = ?, updated_at = ? WHERE id = ?")) {
                        upd.setString(1, newStatus);
                        upd.setString(2, now);
                        upd.setLong(3, bookingId);
                        upd.executeUpdate();
                    }
                }

                conn.commit();

                try (PreparedStatement get = conn.prepareStatement("""
                        SELECT b.*, h.name AS hospital_name, h.city AS city
                        FROM Bookings b JOIN Hospitals h ON h.id = b.hospital_id WHERE b.id = ?
                        """)) {
                    get.setLong(1, bookingId);
                    try (ResultSet rs = get.executeQuery()) {
                        rs.next();
                        return mapBooking(rs, false);
                    }
                }
            } catch (Exception ex) {
                conn.rollback();
                throw ex;
            } finally {
                conn.setAutoCommit(true);
            }
        }
    }

    public String hashPassword(String password) {
        try {
            byte[] salt = new byte[16];
            random.nextBytes(salt);
            PBEKeySpec spec = new PBEKeySpec(password.toCharArray(), salt, 120_000, 256);
            byte[] hash = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).getEncoded();
            return Base64.getEncoder().encodeToString(salt) + ":" + Base64.getEncoder().encodeToString(hash);
        } catch (NoSuchAlgorithmException | InvalidKeySpecException e) {
            throw new RuntimeException("Failed to hash password", e);
        }
    }

    private String columnFor(String category, boolean available) {
        return switch (category) {
            case "icu" -> available ? "icu_available" : "icu_total";
            case "emergency" -> available ? "emergency_available" : "emergency_total";
            default -> available ? "general_available" : "general_total";
        };
    }

    private Booking mapBooking(ResultSet rs, boolean maskContact) throws SQLException {
        String phone = rs.getString("contact_number");
        if (maskContact && phone.length() > 4) {
            phone = "******" + phone.substring(phone.length() - 4);
        }
        return new Booking(
                rs.getLong("id"),
                rs.getString("request_id"),
                rs.getString("hospital_id"),
                rs.getString("hospital_name"),
                rs.getString("city"),
                rs.getString("patient_name"),
                rs.getInt("age"),
                phone,
                rs.getString("bed_category"),
                rs.getInt("beds_requested"),
                rs.getString("notes"),
                rs.getString("status"),
                rs.getString("created_at"),
                rs.getString("updated_at")
        );
    }
}
