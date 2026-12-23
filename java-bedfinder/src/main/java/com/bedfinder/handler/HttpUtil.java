package com.bedfinder.handler;

import com.google.gson.Gson;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import com.google.gson.JsonSyntaxException;
import com.sun.net.httpserver.HttpExchange;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Shared HTTP, JSON, query-parameter, and Bearer-token utilities for BedFinder handlers.
 */
public final class HttpUtil {

    public static final Gson GSON = new Gson();
    private static final int MAX_BODY_BYTES = 64 * 1024; // 64 KB limit

    private HttpUtil() {}

    public static void sendJson(HttpExchange ex, int status, Object payload) throws IOException {
        byte[] bytes = GSON.toJson(payload).getBytes(StandardCharsets.UTF_8);
        ex.getResponseHeaders().set("Content-Type", "application/json; charset=utf-8");
        ex.getResponseHeaders().set("X-Content-Type-Options", "nosniff");
        ex.getResponseHeaders().set("Cache-Control", "no-store");
        ex.sendResponseHeaders(status, bytes.length);
        try (OutputStream os = ex.getResponseBody()) {
            os.write(bytes);
        }
    }

    public static void sendError(HttpExchange ex, int status, String errorCode, String message) throws IOException {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("error", errorCode);
        body.put("message", message);
        sendJson(ex, status, body);
    }

    public static void sendMethodNotAllowed(HttpExchange ex) throws IOException {
        sendError(ex, 405, "METHOD_NOT_ALLOWED", "HTTP method not allowed for this endpoint.");
    }

    public static String readBody(HttpExchange ex) throws IOException {
        try (InputStream is = ex.getRequestBody();
             ByteArrayOutputStream bos = new ByteArrayOutputStream()) {
            byte[] buf = new byte[4096];
            int total = 0;
            int read;
            while ((read = is.read(buf)) != -1) {
                total += read;
                if (total > MAX_BODY_BYTES) {
                    throw new IllegalArgumentException("Request body exceeds 64 KB limit.");
                }
                bos.write(buf, 0, read);
            }
            return bos.toString(StandardCharsets.UTF_8);
        }
    }

    public static JsonObject parseJsonObject(HttpExchange ex) throws IOException {
        String raw = readBody(ex);
        if (raw == null || raw.isBlank()) {
            return new JsonObject();
        }
        try {
            JsonElement el = JsonParser.parseString(raw);
            if (!el.isJsonObject()) {
                throw new IllegalArgumentException("Expected a JSON object body.");
            }
            return el.getAsJsonObject();
        } catch (JsonSyntaxException e) {
            throw new IllegalArgumentException("Invalid JSON request body.");
        }
    }

    public static Map<String, String> parseQuery(String rawQuery) {
        Map<String, String> params = new LinkedHashMap<>();
        if (rawQuery == null || rawQuery.isBlank()) {
            return params;
        }
        String[] pairs = rawQuery.split("&");
        for (String pair : pairs) {
            int idx = pair.indexOf('=');
            if (idx > 0) {
                String k = URLDecoder.decode(pair.substring(0, idx), StandardCharsets.UTF_8);
                String v = URLDecoder.decode(pair.substring(idx + 1), StandardCharsets.UTF_8);
                params.put(k, v);
            } else if (!pair.isEmpty()) {
                params.put(URLDecoder.decode(pair, StandardCharsets.UTF_8), "");
            }
        }
        return params;
    }

    public static String extractBearerToken(HttpExchange ex) {
        String auth = ex.getRequestHeaders().getFirst("Authorization");
        if (auth == null || !auth.startsWith("Bearer ")) {
            return null;
        }
        String token = auth.substring(7).trim();
        return token.isEmpty() ? null : token;
    }

    public static String getString(JsonObject obj, String key) {
        if (obj == null || !obj.has(key) || obj.get(key).isJsonNull()) {
            return "";
        }
        JsonElement el = obj.get(key);
        return el.isJsonPrimitive() ? el.getAsString().trim() : "";
    }

    public static String getRawString(JsonObject obj, String key) {
        if (obj == null || !obj.has(key) || obj.get(key).isJsonNull()) {
            return "";
        }
        JsonElement el = obj.get(key);
        return el.isJsonPrimitive() ? el.getAsString() : "";
    }

    public static Integer getOptionalInt(JsonObject obj, String key) {
        if (obj == null || !obj.has(key) || obj.get(key).isJsonNull()) {
            return null;
        }
        JsonElement el = obj.get(key);
        if (!el.isJsonPrimitive()) {
            throw new IllegalArgumentException("Field '" + key + "' must be a whole number.");
        }
        String str = el.getAsString().trim();
        if (str.isEmpty()) {
            return null;
        }
        try {
            double d = Double.parseDouble(str);
            if (!Double.isFinite(d) || d != Math.rint(d)) {
                throw new IllegalArgumentException("Field '" + key + "' must be a whole number.");
            }
            return (int) d;
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException("Field '" + key + "' must be a whole number.");
        }
    }

    public static int getRequiredInt(JsonObject obj, String key, int defaultValue) {
        Integer v = getOptionalInt(obj, key);
        return v != null ? v : defaultValue;
    }

    public static Double getOptionalDouble(JsonObject obj, String key) {
        if (obj == null || !obj.has(key) || obj.get(key).isJsonNull()) {
            return null;
        }
        JsonElement el = obj.get(key);
        if (!el.isJsonPrimitive()) {
            throw new IllegalArgumentException("Field '" + key + "' must be a number.");
        }
        try {
            double d = Double.parseDouble(el.getAsString().trim());
            if (!Double.isFinite(d)) {
                throw new IllegalArgumentException("Field '" + key + "' must be a finite number.");
            }
            return d;
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException("Field '" + key + "' must be a number.");
        }
    }

    public static boolean getBoolean(JsonObject obj, String key) {
        if (obj == null || !obj.has(key) || obj.get(key).isJsonNull()) {
            return false;
        }
        JsonElement el = obj.get(key);
        return el.isJsonPrimitive() && el.getAsJsonPrimitive().isBoolean() && el.getAsBoolean();
    }
}
