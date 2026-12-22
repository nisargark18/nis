package com.bedfinder.handler;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpHandler;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/**
 * Serves static frontend assets (HTML, CSS, JS) directly from src/main/resources/static/
 * on the same origin as the REST API, avoiding unnecessary CORS issues.
 */
public class StaticFileHandler implements HttpHandler {

    private static final String BASE_PATH = "/static";

    @Override
    public void handle(HttpExchange exchange) throws IOException {
        String reqPath = exchange.getRequestURI().getPath();
        if (reqPath == null || "/".equals(reqPath)) {
            reqPath = "/index.html";
        }

        // Prevent path traversal attempts
        if (reqPath.contains("..") || reqPath.contains("\\")) {
            sendText(exchange, 400, "Invalid path");
            return;
        }

        String resourcePath = BASE_PATH + (reqPath.startsWith("/") ? reqPath : "/" + reqPath);
        try (InputStream is = StaticFileHandler.class.getResourceAsStream(resourcePath)) {
            if (is == null) {
                sendText(exchange, 404, "File not found: " + reqPath);
                return;
            }
            byte[] bytes = is.readAllBytes();
            exchange.getResponseHeaders().set("Content-Type", mimeType(reqPath));
            exchange.sendResponseHeaders(200, bytes.length);
            try (OutputStream os = exchange.getResponseBody()) {
                os.write(bytes);
            }
        }
    }

    private String mimeType(String path) {
        if (path.endsWith(".html")) return "text/html; charset=UTF-8";
        if (path.endsWith(".css")) return "text/css; charset=UTF-8";
        if (path.endsWith(".js")) return "application/javascript; charset=UTF-8";
        if (path.endsWith(".svg")) return "image/svg+xml";
        if (path.endsWith(".png")) return "image/png";
        return "application/octet-stream";
    }

    private void sendText(HttpExchange exchange, int status, String text) throws IOException {
        byte[] bytes = text.getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().set("Content-Type", "text/plain; charset=UTF-8");
        exchange.sendResponseHeaders(status, bytes.length);
        try (OutputStream os = exchange.getResponseBody()) {
            os.write(bytes);
        }
    }
}
