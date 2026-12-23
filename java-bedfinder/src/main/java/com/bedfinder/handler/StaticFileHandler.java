package com.bedfinder.handler;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpHandler;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.Locale;

/**
 * Serves the built frontend (../dist or ./dist) when present, falling back to classpath /static resources.
 * Enforces strict normalized path confinement to prevent directory traversal.
 */
public class StaticFileHandler implements HttpHandler {

    private final Path diskRoot;

    public StaticFileHandler() {
        Path parentDist = Paths.get("..", "dist").toAbsolutePath().normalize();
        Path localDist = Paths.get("dist").toAbsolutePath().normalize();
        if (Files.isDirectory(localDist)) {
            this.diskRoot = localDist;
        } else if (Files.isDirectory(parentDist)) {
            this.diskRoot = parentDist;
        } else {
            this.diskRoot = null;
        }
    }

    @Override
    public void handle(HttpExchange ex) throws IOException {
        String rawPath = ex.getRequestURI().getPath();
        if (rawPath == null || rawPath.isEmpty()) {
            rawPath = "/";
        }
        if (rawPath.startsWith("/api/")) {
            HttpUtil.sendError(ex, 404, "NOT_FOUND", "API endpoint not found.");
            return;
        }
        if (rawPath.contains("\0") || rawPath.contains("..")) {
            HttpUtil.sendError(ex, 400, "INVALID_PATH", "Invalid request path.");
            return;
        }

        String method = ex.getRequestMethod().toUpperCase(Locale.ROOT);
        if (!"GET".equals(method) && !"HEAD".equals(method)) {
            HttpUtil.sendMethodNotAllowed(ex);
            return;
        }

        String rel = rawPath.equals("/") ? "index.html" : rawPath.substring(1);

        // 1. Try disk dist/ bundle with strict base-directory confinement
        if (diskRoot != null) {
            Path resolved = diskRoot.resolve(rel).normalize();
            if (!resolved.startsWith(diskRoot)) {
                HttpUtil.sendError(ex, 403, "FORBIDDEN", "Access denied.");
                return;
            }
            if (Files.isRegularFile(resolved)) {
                sendBytes(ex, method, contentTypeFor(resolved.getFileName().toString()), Files.readAllBytes(resolved));
                return;
            }
            if (!rel.contains(".")) {
                Path fallback = diskRoot.resolve("index.html").normalize();
                if (fallback.startsWith(diskRoot) && Files.isRegularFile(fallback)) {
                    sendBytes(ex, method, "text/html; charset=utf-8", Files.readAllBytes(fallback));
                    return;
                }
            }
        }

        // 2. Fallback to classpath /static/ resources bundled with the Java server
        String resourcePath = "/static/" + rel;
        try (InputStream is = StaticFileHandler.class.getResourceAsStream(resourcePath)) {
            if (is != null) {
                sendBytes(ex, method, contentTypeFor(rel), is.readAllBytes());
                return;
            }
        }
        if (!rel.contains(".")) {
            try (InputStream is = StaticFileHandler.class.getResourceAsStream("/static/index.html")) {
                if (is != null) {
                    sendBytes(ex, method, "text/html; charset=utf-8", is.readAllBytes());
                    return;
                }
            }
        }

        HttpUtil.sendError(ex, 404, "NOT_FOUND", "Static resource not found.");
    }

    private void sendBytes(HttpExchange ex, String method, String contentType, byte[] data) throws IOException {
        ex.getResponseHeaders().set("Content-Type", contentType);
        ex.getResponseHeaders().set("X-Content-Type-Options", "nosniff");
        if ("HEAD".equals(method)) {
            ex.sendResponseHeaders(200, -1);
            ex.close();
            return;
        }
        ex.sendResponseHeaders(200, data.length);
        try (OutputStream os = ex.getResponseBody()) {
            os.write(data);
        }
    }

    private String contentTypeFor(String filename) {
        String lower = filename.toLowerCase(Locale.ROOT);
        if (lower.endsWith(".html")) return "text/html; charset=utf-8";
        if (lower.endsWith(".css")) return "text/css; charset=utf-8";
        if (lower.endsWith(".js") || lower.endsWith(".mjs")) return "application/javascript; charset=utf-8";
        if (lower.endsWith(".json") || lower.endsWith(".webmanifest")) return "application/json; charset=utf-8";
        if (lower.endsWith(".svg")) return "image/svg+xml";
        if (lower.endsWith(".png")) return "image/png";
        if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
        if (lower.endsWith(".webp")) return "image/webp";
        if (lower.endsWith(".ico")) return "image/x-icon";
        if (lower.endsWith(".woff2")) return "font/woff2";
        return "application/octet-stream";
    }
}
