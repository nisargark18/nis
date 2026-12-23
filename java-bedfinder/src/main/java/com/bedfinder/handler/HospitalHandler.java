package com.bedfinder.handler;

import com.bedfinder.model.Hospital;
import com.bedfinder.service.AuthService;
import com.bedfinder.service.BookingService;
import com.bedfinder.service.HospitalService;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpHandler;

import java.io.IOException;
import java.sql.SQLException;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Handles /api/health, /api/cities, /api/hospitals, /api/hospitals/{id}, and /api/hospitals/refresh.
 */
public class HospitalHandler implements HttpHandler {

    private final HospitalService hospitalService;
    private final BookingService bookingService;
    private final AuthService authService;

    public HospitalHandler(HospitalService hospitalService, BookingService bookingService, AuthService authService) {
        this.hospitalService = hospitalService;
        this.bookingService = bookingService;
        this.authService = authService;
    }

    @Override
    public void handle(HttpExchange ex) throws IOException {
        String path = ex.getRequestURI().getPath();
        String method = ex.getRequestMethod().toUpperCase(Locale.ROOT);

        try {
            if ("/api/health".equals(path)) {
                if (!"GET".equals(method)) {
                    HttpUtil.sendMethodNotAllowed(ex);
                    return;
                }
                handleHealth(ex);
                return;
            }

            if ("/api/cities".equals(path)) {
                if (!"GET".equals(method)) {
                    HttpUtil.sendMethodNotAllowed(ex);
                    return;
                }
                handleCities(ex);
                return;
            }

            if ("/api/hospitals/refresh".equals(path)) {
                if (!"POST".equals(method)) {
                    HttpUtil.sendMethodNotAllowed(ex);
                    return;
                }
                handleRefresh(ex);
                return;
            }

            if ("/api/hospitals".equals(path) || "/api/hospitals/".equals(path)) {
                if (!"GET".equals(method)) {
                    HttpUtil.sendMethodNotAllowed(ex);
                    return;
                }
                handleSearch(ex);
                return;
            }

            if (path.startsWith("/api/hospitals/")) {
                if (!"GET".equals(method)) {
                    HttpUtil.sendMethodNotAllowed(ex);
                    return;
                }
                String id = path.substring("/api/hospitals/".length()).trim();
                handleGetById(ex, id);
                return;
            }

            HttpUtil.sendError(ex, 404, "NOT_FOUND", "Endpoint not found.");
        } catch (IllegalArgumentException e) {
            Map<String, Object> body = new LinkedHashMap<>();
            body.put("error", "VALIDATION_ERROR");
            body.put("message", e.getMessage());
            body.put("isDemoData", true);
            HttpUtil.sendJson(ex, 400, body);
        } catch (SQLException e) {
            System.err.println("HospitalHandler SQL error: " + e.getMessage());
            HttpUtil.sendError(ex, 500, "DATABASE_ERROR", "A database error occurred while loading hospitals.");
        }
    }

    private void handleHealth(HttpExchange ex) throws IOException, SQLException {
        Map<String, Object> res = new LinkedHashMap<>();
        res.put("status", "ok");
        res.put("service", "BedFinder API (Java HttpServer + SQLite)");
        res.put("dataMode", "demonstration");
        res.put("database", "SQLite (Hospitals, BedAvailability, Bookings, AdminUsers, PatientAccounts)");
        res.put("hospitalCount", hospitalService.getRepository().countHospitals());
        res.put("bookingCount", bookingService.countBookings());
        res.put("lastUpdated", hospitalService.getRepository().getLatestTimestamp());
        HttpUtil.sendJson(ex, 200, res);
    }

    private void handleCities(HttpExchange ex) throws IOException, SQLException {
        List<Map<String, Object>> cities = hospitalService.getCitiesSummary();
        Map<String, Object> res = new LinkedHashMap<>();
        res.put("count", cities.size());
        res.put("cities", cities);
        res.put("lastUpdated", hospitalService.getRepository().getLatestTimestamp());
        res.put("isDemoData", true);
        HttpUtil.sendJson(ex, 200, res);
    }

    private void handleSearch(HttpExchange ex) throws IOException, SQLException {
        Map<String, String> query = HttpUtil.parseQuery(ex.getRequestURI().getRawQuery());
        String rawCity = query.getOrDefault("city", "");
        String rawCategory = query.getOrDefault("category", "all");

        String cleaned = hospitalService.validateCityQuery(rawCity);
        String category = hospitalService.normalizeCategory(rawCategory);
        List<Hospital> matched = hospitalService.searchByCity(cleaned, "all");
        List<Hospital> filtered = "all".equals(category)
                ? matched
                : hospitalService.searchByCity(cleaned, category);

        String matchedCity = "All Cities";
        if (!cleaned.isEmpty()) {
            if (matched.isEmpty()) {
                matchedCity = null;
            } else {
                Set<String> distinct = matched.stream().map(Hospital::getCity).collect(Collectors.toSet());
                matchedCity = distinct.size() == 1
                        ? distinct.iterator().next()
                        : distinct.size() + " matching cities";
            }
        }

        int totalHospitals = matched.size();
        int genAvail = 0;
        int icuAvail = 0;
        int emAvail = 0;
        int totAvail = 0;
        for (Hospital h : matched) {
            genAvail += h.getBeds().getGeneral().getAvailable();
            icuAvail += h.getBeds().getIcu().getAvailable();
            emAvail += h.getBeds().getEmergency().getAvailable();
            totAvail += h.getTotalAvailable();
        }

        Map<String, Object> summary = new LinkedHashMap<>();
        summary.put("totalHospitals", totalHospitals);
        summary.put("generalAvailable", genAvail);
        summary.put("icuAvailable", icuAvail);
        summary.put("emergencyAvailable", emAvail);
        summary.put("totalAvailable", totAvail);

        String message;
        if (matched.isEmpty()) {
            message = "No demonstration hospital records found for \"" + cleaned
                    + "\". Try searching Bengaluru, Tumakuru, Mysuru, Mangaluru, or Hubballi.";
        } else if (filtered.isEmpty()) {
            message = "Found " + matched.size() + " hospital(s) in " + (matchedCity != null ? matchedCity : cleaned)
                    + ", but none currently list open " + category.toUpperCase(Locale.ROOT)
                    + " beds in this demonstration dataset.";
        } else if (!cleaned.isEmpty()) {
            message = "Showing " + filtered.size() + " hospital(s) in "
                    + (matchedCity != null ? matchedCity : cleaned) + " (demonstration data).";
        } else {
            message = "Showing " + filtered.size() + " hospital(s) across all demonstration cities.";
        }

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("queryCity", cleaned);
        res.put("matchedCity", matchedCity);
        res.put("category", category);
        res.put("count", filtered.size());
        res.put("hospitals", filtered);
        res.put("summary", summary);
        res.put("lastUpdated", hospitalService.getRepository().getLatestTimestamp());
        res.put("isDemoData", true);
        res.put("message", message);
        HttpUtil.sendJson(ex, 200, res);
    }

    private void handleGetById(HttpExchange ex, String id) throws IOException, SQLException {
        Optional<Hospital> found = hospitalService.getById(id);
        if (found.isEmpty()) {
            HttpUtil.sendError(ex, 404, "NOT_FOUND", "Hospital record not found.");
            return;
        }
        Map<String, Object> res = new LinkedHashMap<>();
        res.put("hospital", found.get());
        res.put("isDemoData", true);
        HttpUtil.sendJson(ex, 200, res);
    }

    private void handleRefresh(HttpExchange ex) throws IOException, SQLException {
        Optional<AuthService.UserSession> session = authService.getUserSession(HttpUtil.extractBearerToken(ex));
        if (session.isEmpty()) {
            HttpUtil.sendError(ex, 401, "UNAUTHORIZED", "Please sign in to perform this action.");
            return;
        }

        int updated = hospitalService.refreshDemoAvailability();
        int totalAcrossCities = 0;
        for (Hospital h : hospitalService.getRepository().findAll()) {
            totalAcrossCities += h.getTotalAvailable();
        }

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("message", "Demonstration bed availability refreshed.");
        res.put("updatedHospitals", updated);
        res.put("lastUpdated", hospitalService.getRepository().getLatestTimestamp());
        res.put("isDemoData", true);
        res.put("totalAvailableAcrossCities", totalAcrossCities);
        HttpUtil.sendJson(ex, 200, res);
    }
}
