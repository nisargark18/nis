package com.bedfinder;

import com.bedfinder.db.DatabaseConnection;
import com.bedfinder.handler.AdminHandler;
import com.bedfinder.handler.AuthAndProfileHandler;
import com.bedfinder.handler.BookingHandler;
import com.bedfinder.handler.HospitalHandler;
import com.bedfinder.handler.StaticFileHandler;
import com.bedfinder.repository.HospitalRepository;
import com.bedfinder.service.AuthService;
import com.bedfinder.service.BookingService;
import com.bedfinder.service.HospitalService;
import com.sun.net.httpserver.HttpServer;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.sql.SQLException;
import java.util.concurrent.Executors;

/**
 * Main entry point for BedFinder Java HttpServer + SQLite application.
 * Serves the full REST API (/api/*) and the frontend website (/) on PORT (default 8080).
 */
public class MainServer {

    private static int resolvePort() {
        String env = System.getenv("PORT");
        if (env != null && !env.trim().isEmpty()) {
            try {
                int parsed = Integer.parseInt(env.trim());
                if (parsed > 0 && parsed <= 65535) {
                    return parsed;
                }
            } catch (NumberFormatException ignored) {
                // Fall back to default port 8080
            }
        }
        return 8080;
    }

    public static void main(String[] args) throws IOException, SQLException {
        int port = resolvePort();
        String dbPath = System.getenv().getOrDefault("BEDFINDER_DB_PATH", "bedfinder.db");

        DatabaseConnection db = new DatabaseConnection(dbPath);
        db.initializeSchemaAndSeed();

        HospitalRepository hospitalRepo = new HospitalRepository(db);
        HospitalService hospitalService = new HospitalService(hospitalRepo);
        BookingService bookingService = new BookingService(db);
        AuthService authService = new AuthService(db);

        HospitalHandler hospitalHandler = new HospitalHandler(hospitalService, bookingService, authService);
        BookingHandler bookingHandler = new BookingHandler(bookingService, authService);
        AuthAndProfileHandler authAndProfileHandler = new AuthAndProfileHandler(authService, bookingService);
        AdminHandler adminHandler = new AdminHandler(hospitalRepo, bookingService, authService);
        StaticFileHandler staticHandler = new StaticFileHandler();

        HttpServer server = HttpServer.create(new InetSocketAddress(port), 0);
        server.createContext("/api/health", hospitalHandler);
        server.createContext("/api/cities", hospitalHandler);
        server.createContext("/api/hospitals", hospitalHandler);
        server.createContext("/api/bookings", bookingHandler);
        server.createContext("/api/auth", authAndProfileHandler);
        server.createContext("/api/profile", authAndProfileHandler);
        server.createContext("/api/admin", adminHandler);
        server.createContext("/", staticHandler);

        server.setExecutor(Executors.newFixedThreadPool(10));
        server.start();

        System.out.println("=========================================================");
        System.out.println("  BedFinder Full-Stack Java Server is running!");
        System.out.println("  Website  : http://localhost:" + port);
        System.out.println("  API      : http://localhost:" + port + "/api/hospitals?city=Bengaluru");
        System.out.println("  Cities   : http://localhost:" + port + "/api/cities");
        System.out.println("  Database : SQLite (" + dbPath + ")");
        System.out.println("  NOTE: Serving DEMONSTRATION sample data only.");
        System.out.println("=========================================================");
    }
}
