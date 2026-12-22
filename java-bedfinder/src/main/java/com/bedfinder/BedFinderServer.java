package com.bedfinder;

import com.bedfinder.handler.HospitalHandler;
import com.bedfinder.repository.HospitalRepository;
import com.sun.net.httpserver.HttpServer;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.util.concurrent.Executors;

/**
 * Entry point for the BedFinder Java HTTP backend server.
 * Runs on http://localhost:8080 using Java's built-in HttpServer.
 */
public class BedFinderServer {

    private static final int PORT = 8080;

    public static void main(String[] args) throws IOException {
        HospitalRepository repository = new HospitalRepository();
        HospitalHandler handler = new HospitalHandler(repository);

        HttpServer server = HttpServer.create(new InetSocketAddress(PORT), 0);
        server.createContext("/api/health", handler);
        server.createContext("/api/cities", handler);
        server.createContext("/api/hospitals", handler);
        server.createContext("/api/hospitals/refresh", handler);

        server.setExecutor(Executors.newFixedThreadPool(8));
        server.start();

        System.out.println("===================================================");
        System.out.println("  BedFinder Java Backend is running!");
        System.out.println("  Base URL : http://localhost:" + PORT);
        System.out.println("  Health   : http://localhost:" + PORT + "/api/health");
        System.out.println("  Cities   : http://localhost:" + PORT + "/api/cities");
        System.out.println("  Search   : http://localhost:" + PORT + "/api/hospitals?city=Bengaluru");
        System.out.println("  Refresh  : POST http://localhost:" + PORT + "/api/hospitals/refresh");
        System.out.println("  NOTE: Serving DEMONSTRATION sample data only.");
        System.out.println("===================================================");
    }
}
