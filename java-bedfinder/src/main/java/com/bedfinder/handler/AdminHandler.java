package com.bedfinder.handler;

import com.bedfinder.model.Booking;
import com.bedfinder.model.Hospital;
import com.bedfinder.repository.HospitalRepository;
import com.bedfinder.service.AuthService;
import com.bedfinder.service.BookingService;
import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpHandler;

import java.io.IOException;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;

/**
 * Handles administrator authentication (separate role & PBKDF2/env credentials) and hospital/booking management.
 */
public class AdminHandler implements HttpHandler {

    private final HospitalRepository hospitalRepo;
    private final BookingService bookingService;
    private final AuthService authService;

    public AdminHandler(HospitalRepository hospitalRepo, BookingService bookingService, AuthService authService) {
        this.hospitalRepo = hospitalRepo;
        this.bookingService = bookingService;
        this.authService = authService;
    }

    @Override
    public void handle(HttpExchange ex) throws IOException {
        String path = ex.getRequestURI().getPath();
        String method = ex.getRequestMethod().toUpperCase(Locale.ROOT);

        try {
            // Public admin auth endpoints
            if ("/api/admin/status".equals(path)) {
                if (!"GET".equals(method)) {
                    HttpUtil.sendMethodNotAllowed(ex);
                    return;
                }
                handleStatus(ex);
                return;
            }
            if ("/api/admin/setup".equals(path)) {
                if (!"POST".equals(method)) {
                    HttpUtil.sendMethodNotAllowed(ex);
                    return;
                }
                handleSetup(ex);
                return;
            }
            if ("/api/admin/login".equals(path)) {
                if (!"POST".equals(method)) {
                    HttpUtil.sendMethodNotAllowed(ex);
                    return;
                }
                handleLogin(ex);
                return;
            }
            if ("/api/admin/logout".equals(path)) {
                if (!"POST".equals(method)) {
                    HttpUtil.sendMethodNotAllowed(ex);
                    return;
                }
                authService.logoutAdmin(HttpUtil.extractBearerToken(ex));
                Map<String, Object> res = new LinkedHashMap<>();
                res.put("message", "Signed out.");
                HttpUtil.sendJson(ex, 200, res);
                return;
            }

            // Protected admin routes — require valid admin Bearer session
            Optional<AuthService.AdminSession> session = authService.getAdminSession(HttpUtil.extractBearerToken(ex));
            if (session.isEmpty()) {
                HttpUtil.sendError(ex, 401, "UNAUTHORIZED", "Administrator sign-in required.");
                return;
            }

            if ("/api/admin/bookings".equals(path)) {
                if (!"GET".equals(method)) {
                    HttpUtil.sendMethodNotAllowed(ex);
                    return;
                }
                handleListBookings(ex);
                return;
            }

            if (path.startsWith("/api/admin/bookings/")) {
                if (!"PUT".equals(method)) {
                    HttpUtil.sendMethodNotAllowed(ex);
                    return;
                }
                String idStr = path.substring("/api/admin/bookings/".length()).trim();
                handleUpdateBookingStatus(ex, idStr);
                return;
            }

            if ("/api/admin/hospitals".equals(path)) {
                if (!"POST".equals(method)) {
                    HttpUtil.sendMethodNotAllowed(ex);
                    return;
                }
                handleCreateHospital(ex);
                return;
            }

            if (path.startsWith("/api/admin/hospitals/")) {
                String tail = path.substring("/api/admin/hospitals/".length()).trim();
                if (tail.endsWith("/beds")) {
                    if (!"PUT".equals(method)) {
                        HttpUtil.sendMethodNotAllowed(ex);
                        return;
                    }
                    String id = tail.substring(0, tail.length() - "/beds".length()).trim();
                    handleUpdateBeds(ex, id);
                    return;
                }
                if ("PUT".equals(method)) {
                    handleUpdateHospital(ex, tail);
                    return;
                }
                if ("DELETE".equals(method)) {
                    handleDeleteHospital(ex, tail);
                    return;
                }
                HttpUtil.sendMethodNotAllowed(ex);
                return;
            }

            HttpUtil.sendError(ex, 404, "NOT_FOUND", "Admin endpoint not found.");
        } catch (IllegalArgumentException e) {
            String msg = e.getMessage() != null ? e.getMessage() : "Invalid request.";
            boolean notFound = msg.toLowerCase(Locale.ROOT).contains("not found");
            HttpUtil.sendError(ex, notFound ? 404 : 400, notFound ? "NOT_FOUND" : "VALIDATION_ERROR", msg);
        } catch (IllegalStateException e) {
            String msg = e.getMessage() != null ? e.getMessage() : "Conflict.";
            boolean forbidden = msg.toLowerCase(Locale.ROOT).contains("already exists")
                    || msg.toLowerCase(Locale.ROOT).contains("environment secret");
            HttpUtil.sendError(ex, forbidden ? 403 : 409, forbidden ? "FORBIDDEN" : "INSUFFICIENT_BEDS", msg);
        } catch (SQLException e) {
            System.err.println("AdminHandler SQL error: " + e.getMessage());
            HttpUtil.sendError(ex, 500, "DATABASE_ERROR", "A database error occurred.");
        }
    }

    private void handleStatus(HttpExchange ex) throws IOException, SQLException {
        Optional<AuthService.AdminSession> session = authService.getAdminSession(HttpUtil.extractBearerToken(ex));
        Map<String, Object> res = new LinkedHashMap<>();
        res.put("setupRequired", authService.isAdminSetupRequired());
        res.put("envPasswordConfigured", authService.isEnvAdminPasswordConfigured());
        res.put("authenticated", session.isPresent());
        res.put("username", session.map(AuthService.AdminSession::username).orElse(null));
        res.put("role", session.map(AuthService.AdminSession::role).orElse(null));
        HttpUtil.sendJson(ex, 200, res);
    }

    private void handleSetup(HttpExchange ex) throws IOException, SQLException {
        JsonObject body = HttpUtil.parseJsonObject(ex);
        String username = HttpUtil.getString(body, "username");
        String password = HttpUtil.getRawString(body, "password");

        String token = authService.setupFirstAdmin(username, password);
        Map<String, Object> res = new LinkedHashMap<>();
        res.put("token", token);
        res.put("username", username.toLowerCase(Locale.ROOT));
        res.put("role", "admin");
        res.put("message", "Administrator account created and signed in.");
        HttpUtil.sendJson(ex, 201, res);
    }

    private void handleLogin(HttpExchange ex) throws IOException, SQLException {
        JsonObject body = HttpUtil.parseJsonObject(ex);
        String username = HttpUtil.getString(body, "username");
        String password = HttpUtil.getRawString(body, "password");

        if (password.isEmpty()) {
            HttpUtil.sendError(ex, 400, "VALIDATION_ERROR", "Password is required.");
            return;
        }

        Optional<String> tokenOpt = authService.loginAdmin(username, password);
        if (tokenOpt.isEmpty()) {
            HttpUtil.sendError(ex, 401, "INVALID_CREDENTIALS", "Invalid username or password.");
            return;
        }
        String resolvedUser = username.isEmpty() ? "admin" : username.toLowerCase(Locale.ROOT);
        Map<String, Object> res = new LinkedHashMap<>();
        res.put("token", tokenOpt.get());
        res.put("username", resolvedUser);
        res.put("role", "admin");
        HttpUtil.sendJson(ex, 200, res);
    }

    private void handleListBookings(HttpExchange ex) throws IOException, SQLException {
        List<Booking> bookings = bookingService.listAllForAdmin();
        Map<String, Object> res = new LinkedHashMap<>();
        res.put("count", bookings.size());
        res.put("bookings", bookings);
        res.put("isDemoData", true);
        HttpUtil.sendJson(ex, 200, res);
    }

    private void handleUpdateBookingStatus(HttpExchange ex, String idStr) throws IOException, SQLException {
        long bookingId;
        try {
            bookingId = Long.parseLong(idStr);
            if (bookingId <= 0) throw new NumberFormatException();
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException("Invalid booking ID.");
        }
        JsonObject body = HttpUtil.parseJsonObject(ex);
        String newStatus = HttpUtil.getString(body, "status");
        Booking updated = bookingService.updateBookingStatus(bookingId, newStatus);

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("booking", updated);
        res.put("message", "Booking " + updated.getRequestId() + " marked as " + newStatus + ".");
        HttpUtil.sendJson(ex, 200, res);
    }

    private void handleCreateHospital(HttpExchange ex) throws IOException, SQLException {
        JsonObject b = HttpUtil.parseJsonObject(ex);
        String name = HttpUtil.getString(b, "name");
        String city = HttpUtil.getString(b, "city");
        String state = HttpUtil.getString(b, "state");
        if (state.isEmpty()) state = "Karnataka";
        String area = HttpUtil.getString(b, "area");
        if (area.isEmpty()) area = city;
        String address = HttpUtil.getString(b, "address");
        String phone = HttpUtil.getString(b, "phone");
        String email = HttpUtil.getString(b, "email");
        if (email.isEmpty()) email = "desk@bedfinder.example";
        String hospitalType = normalizeHospitalType(HttpUtil.getString(b, "hospitalType"));
        List<String> facilities = parseFacilities(b);

        int gAvail = HttpUtil.getRequiredInt(b, "generalAvailable", 10);
        int gTotal = HttpUtil.getRequiredInt(b, "generalTotal", 40);
        int iAvail = HttpUtil.getRequiredInt(b, "icuAvailable", 2);
        int iTotal = HttpUtil.getRequiredInt(b, "icuTotal", 10);
        int eAvail = HttpUtil.getRequiredInt(b, "emergencyAvailable", 3);
        int eTotal = HttpUtil.getRequiredInt(b, "emergencyTotal", 10);

        if (name.length() < 3 || city.length() < 2 || address.length() < 5 || phone.length() < 6) {
            throw new IllegalArgumentException("Please fill in hospital name, city, address, and contact phone.");
        }
        validateBedCounts(gAvail, gTotal, iAvail, iTotal, eAvail, eTotal,
                "Bed counts must be non-negative integers with available <= total.");

        Hospital created = hospitalRepo.createHospital(
                name, city, state, area, address, phone, email, hospitalType, facilities,
                gAvail, gTotal, iAvail, iTotal, eAvail, eTotal
        );

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("hospital", created);
        res.put("message", "Hospital added successfully.");
        HttpUtil.sendJson(ex, 201, res);
    }

    private void handleUpdateHospital(HttpExchange ex, String id) throws IOException, SQLException {
        JsonObject b = HttpUtil.parseJsonObject(ex);
        Optional<Hospital> updated = hospitalRepo.updateHospitalDetails(
                id,
                HttpUtil.getString(b, "name"),
                HttpUtil.getString(b, "city"),
                HttpUtil.getString(b, "area"),
                HttpUtil.getString(b, "address"),
                HttpUtil.getString(b, "phone"),
                HttpUtil.getString(b, "hospitalType")
        );
        if (updated.isEmpty()) {
            HttpUtil.sendError(ex, 404, "NOT_FOUND", "Hospital not found.");
            return;
        }
        Map<String, Object> res = new LinkedHashMap<>();
        res.put("hospital", updated.get());
        res.put("message", "Hospital details updated.");
        HttpUtil.sendJson(ex, 200, res);
    }

    private void handleUpdateBeds(HttpExchange ex, String id) throws IOException, SQLException {
        JsonObject b = HttpUtil.parseJsonObject(ex);
        Integer gAvail = HttpUtil.getOptionalInt(b, "generalAvailable");
        Integer gTotal = HttpUtil.getOptionalInt(b, "generalTotal");
        Integer iAvail = HttpUtil.getOptionalInt(b, "icuAvailable");
        Integer iTotal = HttpUtil.getOptionalInt(b, "icuTotal");
        Integer eAvail = HttpUtil.getOptionalInt(b, "emergencyAvailable");
        Integer eTotal = HttpUtil.getOptionalInt(b, "emergencyTotal");

        if (gAvail == null || gTotal == null || iAvail == null || iTotal == null || eAvail == null || eTotal == null) {
            throw new IllegalArgumentException("All bed counts must be whole numbers with available beds not exceeding total beds.");
        }
        validateBedCounts(gAvail, gTotal, iAvail, iTotal, eAvail, eTotal,
                "All bed counts must be whole numbers with available beds not exceeding total beds.");

        Optional<Hospital> updated = hospitalRepo.updateBeds(id, gAvail, gTotal, iAvail, iTotal, eAvail, eTotal);
        if (updated.isEmpty()) {
            HttpUtil.sendError(ex, 404, "NOT_FOUND", "Hospital not found.");
            return;
        }
        Map<String, Object> res = new LinkedHashMap<>();
        res.put("hospital", updated.get());
        res.put("message", "Bed availability updated.");
        HttpUtil.sendJson(ex, 200, res);
    }

    private void handleDeleteHospital(HttpExchange ex, String id) throws IOException, SQLException {
        if (!hospitalRepo.deleteHospital(id)) {
            HttpUtil.sendError(ex, 404, "NOT_FOUND", "Hospital not found.");
            return;
        }
        Map<String, Object> res = new LinkedHashMap<>();
        res.put("message", "Hospital deleted.");
        HttpUtil.sendJson(ex, 200, res);
    }

    private void validateBedCounts(
            int gAvail, int gTotal, int iAvail, int iTotal, int eAvail, int eTotal, String errorMsg
    ) {
        int[] all = {gAvail, gTotal, iAvail, iTotal, eAvail, eTotal};
        for (int n : all) {
            if (n < 0 || n > 5000) {
                throw new IllegalArgumentException(errorMsg);
            }
        }
        if (gAvail > gTotal || iAvail > iTotal || eAvail > eTotal) {
            throw new IllegalArgumentException(errorMsg);
        }
    }

    private String normalizeHospitalType(String type) {
        return switch (type) {
            case "Government", "Multi-Specialty", "Teaching Hospital", "Emergency Centre" -> type;
            default -> "Multi-Specialty";
        };
    }

    private List<String> parseFacilities(JsonObject b) {
        if (!b.has("facilities") || b.get("facilities").isJsonNull()) {
            return List.of("24/7 Emergency", "Diagnostic Lab");
        }
        JsonElement el = b.get("facilities");
        if (el.isJsonArray()) {
            List<String> list = new ArrayList<>();
            JsonArray arr = el.getAsJsonArray();
            for (JsonElement item : arr) {
                if (item.isJsonPrimitive()) {
                    String s = item.getAsString().trim();
                    if (!s.isEmpty()) list.add(s);
                }
            }
            return list.isEmpty() ? List.of("24/7 Emergency", "Diagnostic Lab") : list;
        }
        if (el.isJsonPrimitive()) {
            List<String> list = Arrays.stream(el.getAsString().split(","))
                    .map(String::trim)
                    .filter(s -> !s.isEmpty())
                    .toList();
            return list.isEmpty() ? List.of("24/7 Emergency", "Diagnostic Lab") : list;
        }
        return List.of("24/7 Emergency", "Diagnostic Lab");
    }
}
