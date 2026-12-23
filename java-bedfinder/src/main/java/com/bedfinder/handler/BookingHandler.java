package com.bedfinder.handler;

import com.bedfinder.model.Booking;
import com.bedfinder.service.AuthService;
import com.bedfinder.service.BookingService;
import com.google.gson.JsonObject;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpHandler;

import java.io.IOException;
import java.sql.SQLException;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;

/**
 * Handles POST /api/bookings (authenticated user) and GET /api/bookings/{requestId} (masked phone).
 */
public class BookingHandler implements HttpHandler {

    private final BookingService bookingService;
    private final AuthService authService;

    public BookingHandler(BookingService bookingService, AuthService authService) {
        this.bookingService = bookingService;
        this.authService = authService;
    }

    @Override
    public void handle(HttpExchange ex) throws IOException {
        String path = ex.getRequestURI().getPath();
        String method = ex.getRequestMethod().toUpperCase(Locale.ROOT);

        try {
            if ("/api/bookings".equals(path) || "/api/bookings/".equals(path)) {
                if (!"POST".equals(method)) {
                    HttpUtil.sendMethodNotAllowed(ex);
                    return;
                }
                handleCreateBooking(ex);
                return;
            }

            if (path.startsWith("/api/bookings/")) {
                if (!"GET".equals(method)) {
                    HttpUtil.sendMethodNotAllowed(ex);
                    return;
                }
                String requestId = path.substring("/api/bookings/".length()).trim();
                handleTrackBooking(ex, requestId);
                return;
            }

            HttpUtil.sendError(ex, 404, "NOT_FOUND", "Booking endpoint not found.");
        } catch (IllegalArgumentException e) {
            String msg = e.getMessage() != null ? e.getMessage() : "Invalid booking request.";
            int code = msg.toLowerCase(Locale.ROOT).contains("does not exist") ? 404 : 400;
            HttpUtil.sendError(ex, code, code == 404 ? "NOT_FOUND" : "VALIDATION_ERROR", msg);
        } catch (IllegalStateException e) {
            HttpUtil.sendError(ex, 409, "INSUFFICIENT_BEDS", e.getMessage());
        } catch (SQLException e) {
            System.err.println("BookingHandler SQL error: " + e.getMessage());
            HttpUtil.sendError(ex, 500, "DATABASE_ERROR", "A database error occurred while processing the booking.");
        }
    }

    private void handleCreateBooking(HttpExchange ex) throws IOException, SQLException {
        Optional<AuthService.UserSession> sessionOpt = authService.getUserSession(HttpUtil.extractBearerToken(ex));
        if (sessionOpt.isEmpty()) {
            HttpUtil.sendError(ex, 401, "UNAUTHORIZED", "Please sign in to perform this action.");
            return;
        }
        AuthService.UserSession session = sessionOpt.get();

        JsonObject body = HttpUtil.parseJsonObject(ex);
        String hospitalId = HttpUtil.getString(body, "hospitalId");
        String patientName = HttpUtil.getString(body, "patientName");
        Integer age = HttpUtil.getOptionalInt(body, "age");
        String contactNumber = HttpUtil.getString(body, "contactNumber");
        String bedCategory = HttpUtil.getString(body, "bedCategory");
        Integer bedsRequested = HttpUtil.getOptionalInt(body, "bedsRequested");
        String notes = HttpUtil.getString(body, "notes");

        if (age == null) {
            throw new IllegalArgumentException("Age must be a whole number between 0 and 125.");
        }
        if (bedsRequested == null) {
            throw new IllegalArgumentException("Requested beds must be between 1 and 5.");
        }

        Booking created = bookingService.createRequest(
                hospitalId,
                session.userId(),
                patientName,
                age,
                contactNumber,
                bedCategory,
                bedsRequested,
                notes
        );

        // Mask phone in the immediate creation response to mirror the live backend contract.
        String phone = created.getContactNumber();
        if (phone != null) {
            created.setContactNumber(phone.length() > 4
                    ? "*".repeat(Math.max(4, phone.length() - 4)) + phone.substring(phone.length() - 4)
                    : "****");
        }

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("booking", created);
        res.put("message", "Bed request submitted with status Pending. An authorised hospital administrator must verify and approve this request before it is confirmed.");
        res.put("isDemoData", true);
        HttpUtil.sendJson(ex, 201, res);
    }

    private void handleTrackBooking(HttpExchange ex, String rawRequestId) throws IOException, SQLException {
        Optional<Booking> found = bookingService.findByRequestIdMasked(rawRequestId);
        if (found.isEmpty()) {
            HttpUtil.sendError(ex, 404, "NOT_FOUND",
                    "No bed request found with ID \"" + rawRequestId.trim().toUpperCase(Locale.ROOT) + "\".");
            return;
        }
        Map<String, Object> res = new LinkedHashMap<>();
        res.put("booking", found.get());
        res.put("note", "A Pending request is not a confirmed reservation until approved by an authorised administrator.");
        res.put("isDemoData", true);
        HttpUtil.sendJson(ex, 200, res);
    }
}
