package com.bedfinder.handler;

import com.bedfinder.model.Hospital;
import com.bedfinder.service.HospitalService;
import com.google.gson.Gson;
import com.google.gson.GsonBuilder;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpHandler;

import java.io.IOException;
import java.io.OutputStream;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;

/**
 * Handles hospital search and availability REST API endpoints:
 *   GET  /api/health
 *   GET  /api/hospitals?city=Bengaluru&category=all
 *   GET  /api/hospitals/{id}
 *   POST /api/hospitals/refresh
 */
public class HospitalHandler implements HttpHandler {

    private final HospitalService service;
    private final Gson gson = new GsonBuilder().setPrettyPrinting().create();

    public HospitalHandler(HospitalService service) {
        this.service = service;
    }

    @Override
    public void handle(HttpExchange exchange) throws IOException {
        String method = exchange.getRequestMethod().toUpperCase(Locale.ROOT);
        String path = exchange.getRequestURI().getPath();

        try {
            if ("/api/health".equals(path) && "GET".equals(method)) {
                Map<String, Object> body = new LinkedHashMap<>();
                body.put("status", "ok");
                body.put("service", "BedFinder Java HttpServer");
                body.put("dataMode", "demonstration");
                sendJson(exchange, 200, body);
                return;
            }

            if ("/api/hospitals/refresh".equals(path) && "POST".equals(method)) {
                int updated = service.refreshDemoCounts();
                Map<String, Object> body = new LinkedHashMap<>();
                body.put("message", "Demonstration bed availability refreshed.");
                body.put("updatedHospitals", updated);
                sendJson(exchange, 200, body);
                return;
            }

            if ("/api/hospitals".equals(path) && "GET".equals(method)) {
                Map<String, String> params = parseQuery(exchange.getRequestURI().getRawQuery());
                String city = params.getOrDefault("city", "");
                String category = params.getOrDefault("category", "all");
                List<Hospital> hospitals = service.searchByCity(city, category);

                Map<String, Object> body = new LinkedHashMap<>();
                body.put("queryCity", city.trim());
                body.put("category", category);
                body.put("count", hospitals.size());
                body.put("hospitals", hospitals);
                body.put("isDemoData", true);
                body.put("message", hospitals.isEmpty()
                        ? "No demonstration hospitals found for \"" + city.trim() + "\"."
                        : "Showing " + hospitals.size() + " demonstration hospital(s).");
                sendJson(exchange, 200, body);
                return;
            }

            if (path.startsWith("/api/hospitals/") && "GET".equals(method)) {
                String id = path.substring("/api/hospitals/".length()).trim();
                Optional<Hospital> found = service.getById(id);
                if (found.isEmpty()) {
                    sendError(exchange, 404, "NOT_FOUND", "Hospital not found.");
                    return;
                }
                Map<String, Object> body = new LinkedHashMap<>();
                body.put("hospital", found.get());
                body.put("isDemoData", true);
                sendJson(exchange, 200, body);
                return;
            }

            sendError(exchange, 404, "NOT_FOUND", "Endpoint not found.");
        } catch (IllegalArgumentException ex) {
            sendError(exchange, 400, "VALIDATION_ERROR", ex.getMessage());
        } catch (Exception ex) {
            sendError(exchange, 500, "INTERNAL_ERROR", "Unable to load hospital data.");
        }
    }

    private Map<String, String> parseQuery(String raw) {
        Map<String, String> map = new HashMap<>();
        if (raw == null || raw.isBlank()) return map;
        for (String pair : raw.split("&")) {
            int idx = pair.indexOf('=');
            if (idx > 0) {
                map.put(
                        URLDecoder.decode(pair.substring(0, idx), StandardCharsets.UTF_8),
                        URLDecoder.decode(pair.substring(idx + 1), StandardCharsets.UTF_8)
                );
            }
        }
        return map;
    }

    private void sendError(HttpExchange exchange, int code, String err, String msg) throws IOException {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("error", err);
        body.put("message", msg);
        sendJson(exchange, code, body);
    }

    private void sendJson(HttpExchange exchange, int code, Object payload) throws IOException {
        byte[] bytes = gson.toJson(payload).getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().set("Content-Type", "application/json; charset=UTF-8");
        exchange.sendResponseHeaders(code, bytes.length);
        try (OutputStream os = exchange.getResponseBody()) {
            os.write(bytes);
        }
    }
}
