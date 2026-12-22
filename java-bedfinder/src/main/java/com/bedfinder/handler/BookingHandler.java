package com.bedfinder.handler;

import com.bedfinder.model.Booking;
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
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;

/**
 * Handles public patient booking endpoints:
 *   POST /api/bookings
 *   GET  /api/bookings/{requestId}
 */
public class BookingHandler implements HttpHandler {

    private final BookingService service;
    private final Gson gson = new GsonBuilder().setPrettyPrinting().create();

    public BookingHandler(BookingService service) {
        this.service = service;
    }

    @Override
    public void handle(HttpExchange exchange) throws IOException {
        String method = exchange.getRequestMethod().toUpperCase(Locale.ROOT);
        String path = exchange.getRequestURI().getPath();

        try {
            if ("/api/bookings".equals(path) && "POST".equals(method)) {
                String bodyText = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
                JsonObject json = JsonParser.parseString(bodyText).getAsJsonObject();

                Booking created = service.createRequest(
                        getString(json, "hospitalId"),
                        getString(json, "patientName"),
                        json.get("age").getAsInt(),
                        getString(json, "contactNumber"),
                        getString(json, "bedCategory"),
                        json.get("bedsRequested").getAsInt(),
                        json.has("notes") ? json.get("notes").getAsString() : ""
                );

                Map<String, Object> response = new LinkedHashMap<>();
                response.put("booking", created);
                response.put("message", "Request submitted with status Pending. An authorised administrator must verify availability before confirmation.");
                sendJson(exchange, 201, response);
                return;
            }

            if (path.startsWith("/api/bookings/") && "GET".equals(method)) {
                String requestId = path.substring("/api/bookings/".length()).trim();
                Optional<Booking> found = service.findByRequestId(requestId, true);
                if (found.isEmpty()) {
                    sendError(exchange, 404, "NOT_FOUND", "No booking found with ID " + requestId);
                    return;
                }
                Map<String, Object> response = new LinkedHashMap<>();
                response.put("booking", found.get());
                sendJson(exchange, 200, response);
                return;
            }

            sendError(exchange, 404, "NOT_FOUND", "Booking endpoint not found.");
        } catch (IllegalArgumentException ex) {
            sendError(exchange, 400, "VALIDATION_ERROR", ex.getMessage());
        } catch (IllegalStateException ex) {
            sendError(exchange, 409, "INSUFFICIENT_BEDS", ex.getMessage());
        } catch (Exception ex) {
            sendError(exchange, 400, "BAD_REQUEST", "Invalid booking request payload.");
        }
    }

    private String getString(JsonObject obj, String key) {
        if (!obj.has(key) || obj.get(key).isJsonNull()) {
            throw new IllegalArgumentException("Missing required field: " + key);
        }
        return obj.get(key).getAsString();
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
