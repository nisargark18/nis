package com.bedfinder;

import com.bedfinder.db.DatabaseConnection;
import com.bedfinder.handler.AdminHandler;
import com.bedfinder.handler.BookingHandler;
import com.bedfinder.handler.HospitalHandler;
import com.bedfinder.handler.StaticFileHandler;
import com.bedfinder.repository.HospitalRepository;
import com.bedfinder.service.BookingService;
import com.bedfinder.service.HospitalService;
import com.sun.net.httpserver.HttpServer;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.sql.SQLException;
import java.util.concurrent.Executors;

/**
 * Main entry point for BedFinder Java HttpServer + SQLite application.
 * Serves both the REST API (/api/*) and the frontend website (/) on port 8080.
 */
public class MainServer {

    private static final int PORT = 8080;

    public static void main(String[] args) throws IOException, SQLException {
        DatabaseConnection db = new DatabaseConnection("bedfinder.db");
        db.initializeSchemaAndSeed();

        HospitalRepository hospitalRepo = new HospitalRepository(db);
        HospitalService hospitalService = new HospitalService(hospitalRepo);
        BookingService bookingService = new BookingService(db);

        HospitalHandler hospitalHandler = new HospitalHandler(hospitalService);
        BookingHandler bookingHandler = new BookingHandler(bookingService);
        AdminHandler adminHandler = new AdminHandler(hospitalRepo, bookingService);
        StaticFileHandler staticHandler = new StaticFileHandler();

        HttpServer server = HttpServer.create(new InetSocketAddress(PORT), 0);
        server.createContext("/api/health", hospitalHandler);
        server.createContext("/api/hospitals", hospitalHandler);
        server.createContext("/api/bookings", bookingHandler);
        server.createContext("/api/admin", adminHandler);
        server.createContext("/", staticHandler);

        server.setExecutor(Executors.newFixedThreadPool(10));
        server.start();

        System.out.println("=========================================================");
        System.out.println("  BedFinder Full-Stack Java Server is running!");
        System.out.println("  Website  : http://localhost:" + PORT);
        System.out.println("  API      : http://localhost:" + PORT + "/api/hospitals?city=Bengaluru");
        System.out.println("  Database : SQLite (bedfinder.db)");
        System.out.println("  NOTE: Serving DEMONSTRATION sample data only.");
        System.out.println("=========================================================");
    }
}
