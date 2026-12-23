package com.bedfinder.service;

import com.bedfinder.db.DatabaseConnection;
import com.bedfinder.model.PatientProfile;

import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.PBEKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.security.spec.InvalidKeySpecException;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.sql.Types;
import java.time.Instant;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Handles in-memory Bearer sessions, Phone+Name patient profiles/GPS, and PBKDF2 admin RBAC.
 */
public class AuthService {

    private static final long SESSION_TTL_MS = 1000L * 60L * 60L * 8L; // 8 hours
    private static final int PBKDF2_ITERATIONS = 120_000;
    private static final int PBKDF2_KEY_BITS = 256;
    private static final List<String> ALLOWED_BLOOD_GROUPS = List.of("", "A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-");

    public record AdminSession(String username, String role, long createdAt) {}
    public record UserSession(long userId, String fullName, String phone, String role, long createdAt) {}
    public record LoginResult(String token, PatientProfile profile, boolean isNew) {}

    private final DatabaseConnection db;
    private final SecureRandom random = new SecureRandom();
    private final Map<String, AdminSession> adminSessions = new ConcurrentHashMap<>();
    private final Map<String, UserSession> userSessions = new ConcurrentHashMap<>();

    public AuthService(DatabaseConnection db) {
        this.db = db;
    }

    // ---- Patient Phone + Name Login & Profile ----

    public LoginResult phoneLogin(String rawFullName, String rawPhone) throws SQLException {
        String fullName = rawFullName == null ? "" : rawFullName.trim().replaceAll("\\s+", " ");
        String phone = rawPhone == null ? "" : rawPhone.trim();
        String phoneDigits = phone.replaceAll("\\D", "");

        if (fullName.length() < 2 || fullName.length() > 80 || !fullName.matches("^[a-zA-Z\\s.'\\-]+$")) {
            throw new IllegalArgumentException("Please enter a valid full name (2–80 letters).");
        }
        if (phoneDigits.length() < 10 || phoneDigits.length() > 15 || !phone.matches("^[0-9+\\s()\\-]+$")) {
            throw new IllegalArgumentException("Please enter a valid phone number (10 to 15 digits).");
        }

        String now = Instant.now().toString();
        long userId;
        String role = "user";
        boolean exists = false;

        try (Connection conn = db.getConnection()) {
            try (PreparedStatement ps = conn.prepareStatement("SELECT id, role FROM PatientAccounts WHERE phone_digits = ?")) {
                ps.setString(1, phoneDigits);
                try (ResultSet rs = ps.executeQuery()) {
                    if (rs.next()) {
                        exists = true;
                        userId = rs.getLong("id");
                        role = rs.getString("role");
                    } else {
                        userId = -1;
                    }
                }
            }

            if (exists) {
                try (PreparedStatement ps = conn.prepareStatement(
                        "UPDATE PatientAccounts SET full_name = ?, phone_display = ?, last_login_at = ? WHERE id = ?")) {
                    ps.setString(1, fullName);
                    ps.setString(2, phone);
                    ps.setString(3, now);
                    ps.setLong(4, userId);
                    ps.executeUpdate();
                }
            } else {
                try (PreparedStatement ps = conn.prepareStatement(
                        "INSERT INTO PatientAccounts (full_name, phone_digits, phone_display, role, created_at, last_login_at) VALUES (?, ?, ?, 'user', ?, ?)",
                        Statement.RETURN_GENERATED_KEYS)) {
                    ps.setString(1, fullName);
                    ps.setString(2, phoneDigits);
                    ps.setString(3, phone);
                    ps.setString(4, now);
                    ps.setString(5, now);
                    ps.executeUpdate();
                    try (ResultSet keys = ps.getGeneratedKeys()) {
                        keys.next();
                        userId = keys.getLong(1);
                    }
                }
            }
        }

        String token = newToken();
        userSessions.put(token, new UserSession(userId, fullName, phone, role, System.currentTimeMillis()));
        PatientProfile profile = getProfileById(userId).orElseThrow();
        return new LoginResult(token, profile, !exists);
    }

    public Optional<UserSession> getUserSession(String token) {
        if (token == null || token.isBlank()) return Optional.empty();
        UserSession s = userSessions.get(token);
        if (s == null) return Optional.empty();
        if (System.currentTimeMillis() - s.createdAt() > SESSION_TTL_MS) {
            userSessions.remove(token);
            return Optional.empty();
        }
        return Optional.of(s);
    }

    public void logoutUser(String token) {
        if (token != null) userSessions.remove(token);
    }

    public Optional<PatientProfile> getProfileById(long userId) throws SQLException {
        try (Connection conn = db.getConnection();
             PreparedStatement ps = conn.prepareStatement("SELECT * FROM PatientAccounts WHERE id = ?")) {
            ps.setLong(1, userId);
            try (ResultSet rs = ps.executeQuery()) {
                if (rs.next()) {
                    return Optional.of(mapProfile(rs));
                }
            }
        }
        return Optional.empty();
    }

    public PatientProfile updateProfile(
            long userId, String token, String rawFullName, Integer age,
            String rawBloodGroup, String rawCity, String rawEmergencyContact
    ) throws SQLException {
        String fullName = rawFullName == null ? "" : rawFullName.trim().replaceAll("\\s+", " ");
        String bloodGroup = rawBloodGroup == null ? "" : rawBloodGroup.trim().toUpperCase(Locale.ROOT);
        String city = rawCity == null ? "" : rawCity.trim().replaceAll("\\s+", " ");
        String emergencyContact = rawEmergencyContact == null ? "" : rawEmergencyContact.trim();

        if (fullName.length() < 2 || fullName.length() > 80 || !fullName.matches("^[a-zA-Z\\s.'\\-]+$")) {
            throw new IllegalArgumentException("Full name must be 2–80 letters.");
        }
        if (age != null && (age < 0 || age > 125)) {
            throw new IllegalArgumentException("Age must be a whole number between 0 and 125.");
        }
        if (!ALLOWED_BLOOD_GROUPS.contains(bloodGroup)) {
            throw new IllegalArgumentException("Please select a valid blood group.");
        }
        if (city.length() > 60 || (!city.isEmpty() && !city.matches("^[a-zA-Z\\s.\\-]+$"))) {
            throw new IllegalArgumentException("City name should contain only letters, spaces, dots, or hyphens.");
        }
        if (!emergencyContact.isEmpty()) {
            String digits = emergencyContact.replaceAll("\\D", "");
            if (digits.length() < 8 || digits.length() > 15 || !emergencyContact.matches("^[0-9+\\s()\\-]+$")) {
                throw new IllegalArgumentException("Emergency contact must contain 8 to 15 digits.");
            }
        }

        try (Connection conn = db.getConnection();
             PreparedStatement ps = conn.prepareStatement(
                     "UPDATE PatientAccounts SET full_name = ?, age = ?, blood_group = ?, city = ?, emergency_contact = ? WHERE id = ?")) {
            ps.setString(1, fullName);
            if (age != null) ps.setInt(2, age);
            else ps.setNull(2, Types.INTEGER);
            ps.setString(3, bloodGroup);
            ps.setString(4, city);
            ps.setString(5, emergencyContact);
            ps.setLong(6, userId);
            ps.executeUpdate();
        }

        UserSession prev = userSessions.get(token);
        if (prev != null) {
            userSessions.put(token, new UserSession(prev.userId(), fullName, prev.phone(), prev.role(), prev.createdAt()));
        }
        return getProfileById(userId).orElseThrow();
    }

    public PatientProfile updateSavedGps(long userId, boolean clear, Double lat, Double lng, Double accuracy)
            throws SQLException {
        if (clear) {
            try (Connection conn = db.getConnection();
                 PreparedStatement ps = conn.prepareStatement(
                         "UPDATE PatientAccounts SET saved_lat = NULL, saved_lng = NULL, saved_accuracy = NULL, saved_location_updated_at = NULL WHERE id = ?")) {
                ps.setLong(1, userId);
                ps.executeUpdate();
            }
            return getProfileById(userId).orElseThrow();
        }

        double acc = accuracy != null ? accuracy : 0.0;
        if (lat == null || lng == null || !Double.isFinite(lat) || lat < -90 || lat > 90
                || !Double.isFinite(lng) || lng < -180 || lng > 180
                || !Double.isFinite(acc) || acc < 0) {
            throw new IllegalArgumentException("Invalid GPS coordinates.");
        }

        String now = Instant.now().toString();
        try (Connection conn = db.getConnection();
             PreparedStatement ps = conn.prepareStatement(
                     "UPDATE PatientAccounts SET saved_lat = ?, saved_lng = ?, saved_accuracy = ?, saved_location_updated_at = ? WHERE id = ?")) {
            ps.setDouble(1, lat);
            ps.setDouble(2, lng);
            ps.setDouble(3, acc);
            ps.setString(4, now);
            ps.setLong(5, userId);
            ps.executeUpdate();
        }
        return getProfileById(userId).orElseThrow();
    }

    // ---- Admin Auth (Separate Role & Credentials) ----

    public boolean isEnvAdminPasswordConfigured() {
        String env = System.getenv("BEDFINDER_ADMIN_PASSWORD");
        return env != null && !env.trim().isEmpty();
    }

    public boolean isAdminSetupRequired() throws SQLException {
        if (isEnvAdminPasswordConfigured()) return false;
        try (Connection conn = db.getConnection();
             Statement st = conn.createStatement();
             ResultSet rs = st.executeQuery("SELECT COUNT(*) FROM AdminUsers")) {
            return rs.next() && rs.getInt(1) == 0;
        }
    }

    public String setupFirstAdmin(String rawUsername, String password) throws SQLException {
        if (isEnvAdminPasswordConfigured()) {
            throw new IllegalStateException("Admin password is configured via environment secret.");
        }
        String username = rawUsername == null ? "" : rawUsername.trim().toLowerCase(Locale.ROOT);
        if (username.length() < 3 || username.length() > 32 || !username.matches("^[a-z0-9._-]+$")) {
            throw new IllegalArgumentException("Username must be 3–32 lowercase letters, numbers, dots, or hyphens.");
        }
        if (password == null || password.length() < 8 || password.length() > 128) {
            throw new IllegalArgumentException("Password must be at least 8 characters long.");
        }

        String hash = hashPassword(password);
        try (Connection conn = db.getConnection()) {
            conn.setAutoCommit(false);
            try {
                try (Statement st = conn.createStatement();
                     ResultSet rs = st.executeQuery("SELECT COUNT(*) FROM AdminUsers")) {
                    if (rs.next() && rs.getInt(1) > 0) {
                        conn.rollback();
                        throw new IllegalStateException("An administrator account already exists.");
                    }
                }
                try (PreparedStatement ps = conn.prepareStatement(
                        "INSERT INTO AdminUsers (username, password_hash, role, created_at) VALUES (?, ?, 'admin', ?)")) {
                    ps.setString(1, username);
                    ps.setString(2, hash);
                    ps.setString(3, Instant.now().toString());
                    ps.executeUpdate();
                }
                conn.commit();
            } catch (SQLException ex) {
                conn.rollback();
                throw ex;
            }
        }

        String token = newToken();
        adminSessions.put(token, new AdminSession(username, "admin", System.currentTimeMillis()));
        return token;
    }

    public Optional<String> loginAdmin(String rawUsername, String password) throws SQLException {
        if (password == null || password.isEmpty()) return Optional.empty();
        String username = rawUsername == null ? "" : rawUsername.trim().toLowerCase(Locale.ROOT);
        String envPass = System.getenv("BEDFINDER_ADMIN_PASSWORD");
        if (envPass != null && !envPass.trim().isEmpty()) {
            boolean ok = MessageDigest.isEqual(
                    password.getBytes(StandardCharsets.UTF_8),
                    envPass.trim().getBytes(StandardCharsets.UTF_8)
            );
            if (!ok) return Optional.empty();
            String token = newToken();
            adminSessions.put(token, new AdminSession(username.isEmpty() ? "admin" : username, "admin", System.currentTimeMillis()));
            return Optional.of(token);
        }

        try (Connection conn = db.getConnection();
             PreparedStatement ps = conn.prepareStatement("SELECT username, password_hash, role FROM AdminUsers WHERE username = ?")) {
            ps.setString(1, username);
            try (ResultSet rs = ps.executeQuery()) {
                if (!rs.next()) return Optional.empty();
                String stored = rs.getString("password_hash");
                if (!verifyPassword(password, stored)) return Optional.empty();
                String token = newToken();
                adminSessions.put(token, new AdminSession(rs.getString("username"), rs.getString("role"), System.currentTimeMillis()));
                return Optional.of(token);
            }
        }
    }

    public Optional<AdminSession> getAdminSession(String token) {
        if (token == null || token.isBlank()) return Optional.empty();
        AdminSession s = adminSessions.get(token);
        if (s == null) return Optional.empty();
        if (System.currentTimeMillis() - s.createdAt() > SESSION_TTL_MS) {
            adminSessions.remove(token);
            return Optional.empty();
        }
        return Optional.of(s);
    }

    public void logoutAdmin(String token) {
        if (token != null) adminSessions.remove(token);
    }

    private PatientProfile mapProfile(ResultSet rs) throws SQLException {
        PatientProfile p = new PatientProfile();
        p.setId(rs.getLong("id"));
        p.setFullName(rs.getString("full_name"));
        p.setPhone(rs.getString("phone_display"));
        p.setRole(rs.getString("role"));
        int age = rs.getInt("age");
        p.setAge(rs.wasNull() ? null : age);
        p.setBloodGroup(rs.getString("blood_group"));
        p.setCity(rs.getString("city"));
        p.setEmergencyContact(rs.getString("emergency_contact"));
        double lat = rs.getDouble("saved_lat");
        boolean latNull = rs.wasNull();
        double lng = rs.getDouble("saved_lng");
        boolean lngNull = rs.wasNull();
        if (!latNull && !lngNull) {
            double acc = rs.getDouble("saved_accuracy");
            p.setSavedLocation(new PatientProfile.SavedLocation(
                    lat, lng, rs.wasNull() ? 0.0 : acc, rs.getString("saved_location_updated_at")
            ));
        }
        p.setCreatedAt(rs.getString("created_at"));
        p.setLastLoginAt(rs.getString("last_login_at"));
        return p;
    }

    private String hashPassword(String password) {
        byte[] salt = new byte[16];
        random.nextBytes(salt);
        byte[] derived = pbkdf2(password, salt);
        HexFormat hex = HexFormat.of();
        return hex.formatHex(salt) + ":" + hex.formatHex(derived);
    }

    private boolean verifyPassword(String password, String storedHash) {
        if (storedHash == null) return false;
        String[] parts = storedHash.split(":");
        if (parts.length != 2) return false;
        HexFormat hex = HexFormat.of();
        byte[] salt = hex.parseHex(parts[0]);
        byte[] expected = hex.parseHex(parts[1]);
        byte[] actual = pbkdf2(password, salt);
        return MessageDigest.isEqual(expected, actual);
    }

    private byte[] pbkdf2(String password, byte[] salt) {
        try {
            PBEKeySpec spec = new PBEKeySpec(password.toCharArray(), salt, PBKDF2_ITERATIONS, PBKDF2_KEY_BITS);
            return SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).getEncoded();
        } catch (NoSuchAlgorithmException | InvalidKeySpecException e) {
            throw new IllegalStateException("Password hashing unavailable", e);
        }
    }

    private String newToken() {
        byte[] bytes = new byte[32];
        random.nextBytes(bytes);
        return HexFormat.of().formatHex(bytes);
    }
}
