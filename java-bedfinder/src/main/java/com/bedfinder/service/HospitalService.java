package com.bedfinder.service;

import com.bedfinder.model.Hospital;
import com.bedfinder.repository.HospitalRepository;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Pattern;

/**
 * Business logic for hospital search, validation, and optional C-module integration.
 */
public class HospitalService {

    private static final Pattern VALID_CITY = Pattern.compile("^[a-zA-Z\\s.\\-]+$");

    private static final Map<String, String> CITY_ALIASES = Map.ofEntries(
            Map.entry("bengaluru", "Bengaluru"),
            Map.entry("bangalore", "Bengaluru"),
            Map.entry("tumakuru", "Tumakuru"),
            Map.entry("tumkur", "Tumakuru"),
            Map.entry("mysuru", "Mysuru"),
            Map.entry("mysore", "Mysuru"),
            Map.entry("mangaluru", "Mangaluru"),
            Map.entry("mangalore", "Mangaluru"),
            Map.entry("hubballi", "Hubballi"),
            Map.entry("hubli", "Hubballi")
    );

    private final HospitalRepository repository;

    public HospitalService(HospitalRepository repository) {
        this.repository = repository;
    }

    public String validateCity(String rawCity) {
        String cleaned = rawCity == null ? "" : rawCity.trim().replaceAll("\\s+", " ");
        if (cleaned.isEmpty()) return "";
        if (cleaned.length() < 2) {
            throw new IllegalArgumentException("Please enter at least 2 characters for the city name.");
        }
        if (cleaned.length() > 60) {
            throw new IllegalArgumentException("City name must be 60 characters or fewer.");
        }
        if (!VALID_CITY.matcher(cleaned).matches()) {
            throw new IllegalArgumentException("City name should only contain letters, spaces, dots, or hyphens.");
        }
        return cleaned;
    }

    public List<Hospital> searchByCity(String rawCity, String category) throws SQLException {
        String cleaned = validateCity(rawCity);
        String lower = cleaned.toLowerCase(Locale.ROOT);
        String canonical = CITY_ALIASES.getOrDefault(lower, cleaned);

        List<Hospital> all = repository.findAll();
        List<Hospital> matched = new ArrayList<>();
        for (Hospital h : all) {
            if (lower.isEmpty()
                    || h.getCity().equalsIgnoreCase(canonical)
                    || h.getCity().toLowerCase(Locale.ROOT).contains(lower)) {
                if ("general".equalsIgnoreCase(category) && h.getBeds().getGeneral().getAvailable() <= 0) continue;
                if ("icu".equalsIgnoreCase(category) && h.getBeds().getIcu().getAvailable() <= 0) continue;
                if ("emergency".equalsIgnoreCase(category) && h.getBeds().getEmergency().getAvailable() <= 0) continue;
                matched.add(h);
            }
        }
        return matched;
    }

    public Optional<Hospital> getById(String id) throws SQLException {
        return repository.findById(id);
    }

    public int refreshDemoCounts() throws SQLException {
        return repository.refreshDemoCounts();
    }

    /**
     * Example bridge showing how Java invokes the compiled C binary via ProcessBuilder.
     * Note: Uses an explicit argument list (no shell string concatenation) to prevent command injection.
     */
    public String runCModuleSearch(String executablePath, String city) throws IOException, InterruptedException {
        String safeCity = validateCity(city);
        ProcessBuilder pb = new ProcessBuilder(executablePath, "--city", safeCity);
        pb.redirectErrorStream(true);
        Process process = pb.start();
        StringBuilder output = new StringBuilder();
        try (BufferedReader reader = new BufferedReader(
                new InputStreamReader(process.getInputStream(), StandardCharsets.UTF_8))) {
            String line;
            while ((line = reader.readLine()) != null) {
                output.append(line).append('\n');
            }
        }
        process.waitFor();
        return output.toString();
    }
}
