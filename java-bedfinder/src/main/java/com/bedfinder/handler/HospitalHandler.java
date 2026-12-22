package com.bedfinder.handler;

import com.bedfinder.model.Hospital;
import com.bedfinder.repository.HospitalRepository;
import com.bedfinder.repository.HospitalRepository.SearchResult;
import com.google.gson.Gson;
import com.google.gson.GsonBuilder;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpHandler;

import java.io.IOException;
import java.io.OutputStream;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * Handles all BedFinder REST API requests:
 *   GET  /api/health
 *   GET  /api/cities
 *   GET  /api/hospitals?city=<name>&category=<all|general|icu|emergency>
 *   POST /api/hospitals/refresh
 */
public class HospitalHandler implements HttpHandler {

    private static final Pattern VALID_CITY_PATTERN = Pattern.compile("^[a-zA-Z\\s.\\-]+$");

    private final HospitalRepository repository;
    private final Gson gson;

    public HospitalHandler(HospitalRepository repository) {
        this.repository = repository;
        this.gson = new GsonBuilder().setPrettyPrinting().create();
    }

    @Override
    public void handle(HttpExchange exchange) throws IOException {
        addCorsHeaders(exchange);

        String method = exchange.getRequestMethod().toUpperCase(Locale.ROOT);
        String path = exchange.getRequestURI().getPath();

        // Handle browser CORS preflight check
        if ("OPTIONS".equals(method)) {
            exchange.sendResponseHeaders(204, -1);
            exchange.close();
            return;
        }

        try {
            if ("/api/health".equals(path) && "GET".equals(method)) {
                handleHealth(exchange);
            } else if ("/api/cities".equals(path) && "GET".equals(method)) {
                handleCities(exchange);
            } else if ("/api/hospitals/refresh".equals(path) && "POST".equals(method)) {
                handleRefresh(exchange);
            } else if ("/api/hospitals".equals(path) && "GET".equals(method)) {
                handleSearchHospitals(exchange);
            } else {
                sendError(exchange, 404, "NOT_FOUND", "Endpoint not found: " + method + " " + path);
            }
        } catch (Exception ex) {
            sendError(exchange, 500, "INTERNAL_ERROR", "Unexpected server error while processing request.");
        }
    }

    private void handleHealth(HttpExchange exchange) throws IOException {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("status", "ok");
        body.put("service", "BedFinder Java HttpServer API");
        body.put("dataMode", "demonstration");
        body.put("hospitalCount", repository.getHospitalCount());
        body.put("lastUpdated", repository.getLastUpdated());
        sendJson(exchange, 200, body);
    }

    private void handleCities(HttpExchange exchange) throws IOException {
        List<Map<String, Object>> cities = repository.getCitySummaries();
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("count", cities.size());
        body.put("cities", cities);
        body.put("lastUpdated", repository.getLastUpdated());
        body.put("isDemoData", true);
        sendJson(exchange, 200, body);
    }

    private void handleRefresh(HttpExchange exchange) throws IOException {
        Map<String, Object> body = repository.refreshAvailability();
        sendJson(exchange, 200, body);
    }

    private void handleSearchHospitals(HttpExchange exchange) throws IOException {
        Map<String, String> params = parseQueryParams(exchange.getRequestURI().getRawQuery());
        String rawCity = params.getOrDefault("city", "");
        String cleanedCity = rawCity.trim().replaceAll("\\s+", " ");

        // Input validation
        if (!cleanedCity.isEmpty()) {
            if (cleanedCity.length() < 2) {
                sendError(exchange, 400, "VALIDATION_ERROR",
                        "Please enter at least 2 characters for the city name.");
                return;
            }
            if (cleanedCity.length() > 60) {
                sendError(exchange, 400, "VALIDATION_ERROR",
                        "City name must be 60 characters or fewer.");
                return;
            }
            if (!VALID_CITY_PATTERN.matcher(cleanedCity).matches()) {
                sendError(exchange, 400, "VALIDATION_ERROR",
                        "City name should only contain letters, spaces, dots, or hyphens.");
                return;
            }
        }

        String category = normalizeCategory(params.getOrDefault("category", "all"));
        SearchResult result = repository.searchByCity(cleanedCity);
        List<Hospital> matched = result.getHospitals();

        List<Hospital> filtered = new ArrayList<>();
        for (Hospital h : matched) {
            if ("general".equals(category) && h.getBeds().getGeneral().getAvailable() <= 0) continue;
            if ("icu".equals(category) && h.getBeds().getIcu().getAvailable() <= 0) continue;
            if ("emergency".equals(category) && h.getBeds().getEmergency().getAvailable() <= 0) continue;
            filtered.add(h);
        }

        Map<String, Object> summary = buildSummary(matched);
        String message;
        if (matched.isEmpty()) {
            message = "No demonstration hospital records found for \"" + cleanedCity
                    + "\". Try Bengaluru, Tumakuru, Mysuru, Mangaluru, or Hubballi.";
        } else if (filtered.isEmpty()) {
            message = "Found " + matched.size() + " hospital(s) in " + result.getMatchedCity()
                    + ", but none currently have open " + category.toUpperCase(Locale.ROOT)
                    + " beds in this demonstration dataset.";
        } else if (!cleanedCity.isEmpty()) {
            message = "Showing " + filtered.size() + " hospital(s) in "
                    + result.getMatchedCity() + " (demonstration data).";
        } else {
            message = "Showing " + filtered.size() + " hospital(s) across all demonstration cities.";
        }

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("queryCity", cleanedCity);
        body.put("matchedCity", result.getMatchedCity());
        body.put("category", category);
        body.put("count", filtered.size());
        body.put("hospitals", filtered);
        body.put("summary", summary);
        body.put("lastUpdated", repository.getLastUpdated());
        body.put("isDemoData", true);
        body.put("message", message);

        sendJson(exchange, 200, body);
    }

    private Map<String, Object> buildSummary(List<Hospital> list) {
        int general = 0;
        int icu = 0;
        int emergency = 0;
        int total = 0;

        for (Hospital h : list) {
            general += h.getBeds().getGeneral().getAvailable();
            icu += h.getBeds().getIcu().getAvailable();
            emergency += h.getBeds().getEmergency().getAvailable();
            total += h.getTotalAvailable();
        }

        Map<String, Object> summary = new LinkedHashMap<>();
        summary.put("totalHospitals", list.size());
        summary.put("generalAvailable", general);
        summary.put("icuAvailable", icu);
        summary.put("emergencyAvailable", emergency);
        summary.put("totalAvailable", total);
        return summary;
    }

    private String normalizeCategory(String raw) {
        String lower = raw.trim().toLowerCase(Locale.ROOT);
        if ("general".equals(lower) || "icu".equals(lower) || "emergency".equals(lower)) {
            return lower;
        }
        return "all";
    }

    private Map<String, String> parseQueryParams(String rawQuery) {
        Map<String, String> params = new HashMap<>();
        if (rawQuery == null || rawQuery.isBlank()) {
            return params;
        }
        for (String pair : rawQuery.split("&")) {
            int eqIndex = pair.indexOf('=');
            if (eqIndex > 0) {
                String key = URLDecoder.decode(pair.substring(0, eqIndex), StandardCharsets.UTF_8);
                String value = URLDecoder.decode(pair.substring(eqIndex + 1), StandardCharsets.UTF_8);
                params.put(key, value);
            }
        }
        return params;
    }

    private void addCorsHeaders(HttpExchange exchange) {
        exchange.getResponseHeaders().set("Access-Control-Allow-Origin", "*");
        exchange.getResponseHeaders().set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
        exchange.getResponseHeaders().set("Access-Control-Allow-Headers", "Content-Type");
    }

    private void sendError(HttpExchange exchange, int status, String code, String message) throws IOException {
        Map<String, Object> errorBody = new LinkedHashMap<>();
        errorBody.put("error", code);
        errorBody.put("message", message);
        errorBody.put("isDemoData", true);
        sendJson(exchange, status, errorBody);
    }

    private void sendJson(HttpExchange exchange, int statusCode, Object payload) throws IOException {
        byte[] bytes = gson.toJson(payload).getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().set("Content-Type", "application/json; charset=UTF-8");
        exchange.sendResponseHeaders(statusCode, bytes.length);
        try (OutputStream os = exchange.getResponseBody()) {
            os.write(bytes);
        }
    }
}
