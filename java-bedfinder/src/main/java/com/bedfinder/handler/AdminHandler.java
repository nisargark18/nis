package com.bedfinder.handler;

import com.bedfinder.model.Booking;
import com.bedfinder.model.Hospital;
import com.bedfinder.model.Hospital.BedCategories;
import com.bedfinder.model.Hospital.BedCount;
import com.bedfinder.repository.HospitalRepository;
import com.bedfinder.service.BookingService;
import com.google.gson.Gson;
import com.google.gson.GsonBuilder;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpHandler;

import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Handles role-protected administrator endpoints:
 *   POST   /api/admin/login
 *   GET    /api/admin/bookings
 *   PUT    /api/admin/bookings/{id}
 *   POST   /api/admin/hospitals
 *   PUT    /api/admin/hospitals/{id}/beds
 *   DELETE /api/admin/hospitals/{id}
 *
 * Reads BEDFINDER_ADMIN_PASSWORD from environment variables (never hardcoded).
 */
public class AdminHandler implements HttpHandler {

    private final HospitalRepository hospitalRepository;
    private final BookingService bookingService;
    private final Gson gson = new GsonBuilder().setPrettyPrinting().create();
    private final Map<String, String> sessions = new ConcurrentHashMap<>();
    private final SecureRandom random = new SecureRandom();

    public AdminHandler(HospitalRepository hospitalRepository, BookingService bookingService) {
        this.hospitalRepository = hospitalRepository;
        this.bookingService = bookingService;
    }

    @Override
    public void handle(HttpExchange exchange) throws IOException {
        String method = exchange.getRequestMethod().toUpperCase(Locale.ROOT);
        String path = exchange.getRequestURI().getPath();

        try {
            if ("/api/admin/login".equals(path) && "POST".equals(method)) {
                handleLogin(exchange);
                return;
            }

            if (!isAuthenticated(exchange)) {
                sendError(exchange, 401, "UNAUTHORIZED", "Admin sign-in required.");
                return;
            }

            if ("/api/admin/bookings".equals(path) && "GET".equals(method)) {
                List<Booking> bookings = bookingService.findAllForAdmin();
                Map<String, Object> body = new LinkedHashMap<>();
                body.put("count", bookings.size());
                body.put("bookings", bookings);
                sendJson(exchange, 200, body);
                return;
            }

            if (path.startsWith("/api/admin/bookings/") && "PUT".equals(method)) {
                long id = Long.parseLong(path.substring("/api/admin/bookings/".length()).trim());
                JsonObject json = readJson(exchange);
                String status = json.get("status").getAsString();
                Booking updated = bookingService.updateBookingStatus(id, status);
                Map<String, Object> body = new LinkedHashMap<>();
                body.put("booking", updated);
                body.put("message", "Booking status updated to " + status + ".");
                sendJson(exchange, 200, body);
                return;
            }

            if ("/api/admin/hospitals".equals(path) && "POST".equals(method)) {
                JsonObject json = readJson(exchange);
                String id = "hos-" + UUID.randomUUID().toString().substring(0, 6);
                BedCategories beds = new BedCategories(
                        new BedCount(json.get("generalAvailable").getAsInt(), json.get("generalTotal").getAsInt()),
                        new BedCount(json.get("icuAvailable").getAsInt(), json.get("icuTotal").getAsInt()),
                        new BedCount(json.get("emergencyAvailable").getAsInt(), json.get("emergencyTotal").getAsInt())
                );
                Hospital hospital = new Hospital(
                        id,
                        json.get("name").getAsString(),
                        json.get("city").getAsString(),
                        "Karnataka",
                        json.has("area") ? json.get("area").getAsString() : json.get("city").getAsString(),
                        json.get("address").getAsString(),
                        json.get("phone").getAsString(),
                        json.has("hospitalType") ? json.get("hospitalType").getAsString() : "Multi-Specialty",
                        beds,
                        Instant.now().toString()
                );
                hospitalRepository.insertHospital(hospital, "desk@bedfinder.example", "[\"24/7 Emergency\"]");
                sendJson(exchange, 201, Map.of("hospital", hospital));
                return;
            }

            if (path.startsWith("/api/admin/hospitals/") && path.endsWith("/beds") && "PUT".equals(method)) {
                String id = path.substring("/api/admin/hospitals/".length(), path.length() - "/beds".length()).trim();
                JsonObject json = readJson(exchange);
                boolean ok = hospitalRepository.updateBeds(
                        id,
                        json.get("generalAvailable").getAsInt(),
                        json.get("generalTotal").getAsInt(),
                        json.get("icuAvailable").getAsInt(),
                        json.get("icuTotal").getAsInt(),
                        json.get("emergencyAvailable").getAsInt(),
                        json.get("emergencyTotal").getAsInt()
                );
                if (!ok) {
                    sendError(exchange, 404, "NOT_FOUND", "Hospital not found.");
                    return;
                }
                sendJson(exchange, 200, Map.of("message", "Bed availability updated."));
                return;
            }

            if (path.startsWith("/api/admin/hospitals/") && "DELETE".equals(method)) {
                String id = path.substring("/api/admin/hospitals/".length()).trim();
                boolean ok = hospitalRepository.deleteHospital(id);
                if (!ok) {
                    sendError(exchange, 404, "NOT_FOUND", "Hospital not found.");
                    return;
                }
                sendJson(exchange, 200, Map.of("message", "Hospital deleted."));
                return;
            }

            sendError(exchange, 404, "NOT_FOUND", "Admin endpoint not found.");
        } catch (IllegalArgumentException ex) {
            sendError(exchange, 400, "VALIDATION_ERROR", ex.getMessage());
        } catch (IllegalStateException ex) {
            sendError(exchange, 409, "CONFLICT", ex.getMessage());
        } catch (Exception ex) {
            sendError(exchange, 500, "INTERNAL_ERROR", "Admin action failed.");
        }
    }

    private void handleLogin(HttpExchange exchange) throws IOException {
        String envPassword = System.getenv("BEDFINDER_ADMIN_PASSWORD");
        if (envPassword == null || envPassword.isBlank()) {
            sendError(exchange, 503, "NOT_CONFIGURED",
                    "Set the BEDFINDER_ADMIN_PASSWORD environment variable before starting MainServer.");
            return;
        }
        JsonObject json = readJson(exchange);
        String candidate = json.has("password") ? json.get("password").getAsString() : "";
        boolean match = MessageDigest.isEqual(
                candidate.getBytes(StandardCharsets.UTF_8),
                envPassword.getBytes(StandardCharsets.UTF_8)
        );
        if (!match) {
            sendError(exchange, 401, "INVALID_CREDENTIALS", "Invalid administrator credentials.");
            return;
        }
        byte[] rawToken = new byte[32];
        random.nextBytes(rawToken);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(rawToken);
        sessions.put(token, "admin");
        sendJson(exchange, 200, Map.of("token", token, "role", "admin"));
    }

    private boolean isAuthenticated(HttpExchange exchange) {
        String auth = exchange.getRequestHeaders().getFirst("Authorization");
        if (auth == null || !auth.startsWith("Bearer ")) return false;
        String token = auth.substring(7).trim();
        return "admin".equals(sessions.get(token));
    }

    private JsonObject readJson(HttpExchange exchange) throws IOException {
        String body = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
        return JsonParser.parseString(body).getAsJsonObject();
    }

    private void sendError(HttpExchange exchange, int code, String err, String msg) throws IOException {
        sendJson(exchange, code, Map.of("error", err, "message", msg));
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
