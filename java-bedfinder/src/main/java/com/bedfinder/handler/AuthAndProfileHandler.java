package com.bedfinder.handler;

import com.bedfinder.model.Booking;
import com.bedfinder.model.PatientProfile;
import com.bedfinder.service.AuthService;
import com.bedfinder.service.BookingService;
import com.google.gson.JsonObject;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpHandler;

import java.io.IOException;
import java.sql.SQLException;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;

/**
 * Handles Phone+Name patient authentication (/api/auth/*) and My Profile + GPS + orders (/api/profile/*).
 */
public class AuthAndProfileHandler implements HttpHandler {

    private final AuthService authService;
    private final BookingService bookingService;

    public AuthAndProfileHandler(AuthService authService, BookingService bookingService) {
        this.authService = authService;
        this.bookingService = bookingService;
    }

    @Override
    public void handle(HttpExchange ex) throws IOException {
        String path = ex.getRequestURI().getPath();
        String method = ex.getRequestMethod().toUpperCase(Locale.ROOT);

        try {
            switch (path) {
                case "/api/auth/phone-login" -> {
                    if (!"POST".equals(method)) {
                        HttpUtil.sendMethodNotAllowed(ex);
                        return;
                    }
                    handlePhoneLogin(ex);
                }
                case "/api/auth/me" -> {
                    if (!"GET".equals(method)) {
                        HttpUtil.sendMethodNotAllowed(ex);
                        return;
                    }
                    handleMe(ex);
                }
                case "/api/auth/logout" -> {
                    if (!"POST".equals(method)) {
                        HttpUtil.sendMethodNotAllowed(ex);
                        return;
                    }
                    handleLogout(ex);
                }
                case "/api/profile" -> {
                    if ("GET".equals(method)) {
                        handleGetProfile(ex);
                    } else if ("PUT".equals(method)) {
                        handleUpdateProfile(ex);
                    } else {
                        HttpUtil.sendMethodNotAllowed(ex);
                    }
                }
                case "/api/profile/gps" -> {
                    if (!"PUT".equals(method)) {
                        HttpUtil.sendMethodNotAllowed(ex);
                        return;
                    }
                    handleUpdateGps(ex);
                }
                default -> HttpUtil.sendError(ex, 404, "NOT_FOUND", "Endpoint not found.");
            }
        } catch (IllegalArgumentException e) {
            HttpUtil.sendError(ex, 400, "VALIDATION_ERROR", e.getMessage());
        } catch (SQLException e) {
            System.err.println("AuthAndProfileHandler SQL error: " + e.getMessage());
            HttpUtil.sendError(ex, 500, "DATABASE_ERROR", "A database error occurred.");
        }
    }

    private void handlePhoneLogin(HttpExchange ex) throws IOException, SQLException {
        JsonObject body = HttpUtil.parseJsonObject(ex);
        String fullName = HttpUtil.getString(body, "fullName");
        String phone = HttpUtil.getString(body, "phone");

        AuthService.LoginResult result = authService.phoneLogin(fullName, phone);
        PatientProfile p = result.profile();

        Map<String, Object> user = new LinkedHashMap<>();
        user.put("id", p.getId());
        user.put("fullName", p.getFullName());
        user.put("phone", p.getPhone());
        user.put("role", p.getRole());

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("token", result.token());
        res.put("user", user);
        HttpUtil.sendJson(ex, result.isNew() ? 201 : 200, res);
    }

    private void handleMe(HttpExchange ex) throws IOException {
        Optional<AuthService.UserSession> sessionOpt = authService.getUserSession(HttpUtil.extractBearerToken(ex));
        if (sessionOpt.isEmpty()) {
            Map<String, Object> res = new LinkedHashMap<>();
            res.put("authenticated", false);
            res.put("message", "Sign-in required.");
            HttpUtil.sendJson(ex, 401, res);
            return;
        }
        AuthService.UserSession s = sessionOpt.get();
        Map<String, Object> user = new LinkedHashMap<>();
        user.put("id", s.userId());
        user.put("fullName", s.fullName());
        user.put("phone", s.phone());
        user.put("role", s.role());

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("authenticated", true);
        res.put("user", user);
        HttpUtil.sendJson(ex, 200, res);
    }

    private void handleLogout(HttpExchange ex) throws IOException {
        authService.logoutUser(HttpUtil.extractBearerToken(ex));
        Map<String, Object> res = new LinkedHashMap<>();
        res.put("message", "Signed out.");
        HttpUtil.sendJson(ex, 200, res);
    }

    private void handleGetProfile(HttpExchange ex) throws IOException, SQLException {
        Optional<AuthService.UserSession> sessionOpt = authService.getUserSession(HttpUtil.extractBearerToken(ex));
        if (sessionOpt.isEmpty()) {
            HttpUtil.sendError(ex, 401, "UNAUTHORIZED", "Please sign in to perform this action.");
            return;
        }
        long userId = sessionOpt.get().userId();
        Optional<PatientProfile> profileOpt = authService.getProfileById(userId);
        if (profileOpt.isEmpty()) {
            HttpUtil.sendError(ex, 404, "NOT_FOUND", "Profile not found.");
            return;
        }
        List<Booking> orders = bookingService.listForUser(userId);
        Map<String, Object> res = new LinkedHashMap<>();
        res.put("profile", profileOpt.get());
        res.put("orders", orders);
        HttpUtil.sendJson(ex, 200, res);
    }

    private void handleUpdateProfile(HttpExchange ex) throws IOException, SQLException {
        String token = HttpUtil.extractBearerToken(ex);
        Optional<AuthService.UserSession> sessionOpt = authService.getUserSession(token);
        if (sessionOpt.isEmpty()) {
            HttpUtil.sendError(ex, 401, "UNAUTHORIZED", "Please sign in to perform this action.");
            return;
        }
        JsonObject body = HttpUtil.parseJsonObject(ex);
        String fullName = HttpUtil.getString(body, "fullName");
        Integer age = HttpUtil.getOptionalInt(body, "age");
        String bloodGroup = HttpUtil.getString(body, "bloodGroup");
        String city = HttpUtil.getString(body, "city");
        String emergencyContact = HttpUtil.getString(body, "emergencyContact");

        PatientProfile updated = authService.updateProfile(
                sessionOpt.get().userId(),
                token,
                fullName,
                age,
                bloodGroup,
                city,
                emergencyContact
        );

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("profile", updated);
        res.put("message", "Patient profile saved.");
        HttpUtil.sendJson(ex, 200, res);
    }

    private void handleUpdateGps(HttpExchange ex) throws IOException, SQLException {
        Optional<AuthService.UserSession> sessionOpt = authService.getUserSession(HttpUtil.extractBearerToken(ex));
        if (sessionOpt.isEmpty()) {
            HttpUtil.sendError(ex, 401, "UNAUTHORIZED", "Please sign in to perform this action.");
            return;
        }
        JsonObject body = HttpUtil.parseJsonObject(ex);
        boolean clear = HttpUtil.getBoolean(body, "clear");

        PatientProfile updated;
        String message;
        if (clear) {
            updated = authService.updateSavedGps(sessionOpt.get().userId(), true, null, null, null);
            message = "Saved GPS location cleared.";
        } else {
            Double lat = HttpUtil.getOptionalDouble(body, "lat");
            Double lng = HttpUtil.getOptionalDouble(body, "lng");
            Double accuracy = HttpUtil.getOptionalDouble(body, "accuracy");
            updated = authService.updateSavedGps(sessionOpt.get().userId(), false, lat, lng, accuracy);
            message = "GPS location saved to your profile.";
        }

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("profile", updated);
        res.put("message", message);
        HttpUtil.sendJson(ex, 200, res);
    }
}
