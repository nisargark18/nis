package com.bedfinder.service;

import com.bedfinder.model.Hospital;
import com.bedfinder.repository.HospitalRepository;

import java.sql.SQLException;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;

/**
 * Business logic for strict city-based hospital search, aliases, category filtering, and summaries.
 */
public class HospitalService {

    private static final Map<String, String> CITY_ALIASES = Map.ofEntries(
            Map.entry("bengaluru", "Bengaluru"),
            Map.entry("bangalore", "Bengaluru"),
            Map.entry("blr", "Bengaluru"),
            Map.entry("tumakuru", "Tumakuru"),
            Map.entry("tumkur", "Tumakuru"),
            Map.entry("mysuru", "Mysuru"),
            Map.entry("mysore", "Mysuru"),
            Map.entry("mangaluru", "Mangaluru"),
            Map.entry("mangalore", "Mangaluru"),
            Map.entry("hubballi", "Hubballi"),
            Map.entry("hubli", "Hubballi")
    );

    private static final Map<String, List<String>> DISPLAY_ALIASES = Map.of(
            "Bengaluru", List.of("Bangalore", "BLR"),
            "Tumakuru", List.of("Tumkur"),
            "Mysuru", List.of("Mysore"),
            "Mangaluru", List.of("Mangalore"),
            "Hubballi", List.of("Hubli")
    );

    private final HospitalRepository repository;

    public HospitalService(HospitalRepository repository) {
        this.repository = repository;
    }

    public HospitalRepository getRepository() {
        return repository;
    }

    public String validateCityQuery(String rawCity) {
        String cleaned = rawCity == null ? "" : rawCity.trim().replaceAll("\\s+", " ");
        if (cleaned.isEmpty()) return "";
        if (cleaned.length() < 2) {
            throw new IllegalArgumentException("Please enter at least 2 characters for the city name.");
        }
        if (cleaned.length() > 60) {
            throw new IllegalArgumentException("City name must be 60 characters or fewer.");
        }
        if (!cleaned.matches("^[a-zA-Z\\s.\\-]+$")) {
            throw new IllegalArgumentException("City name should only contain letters, spaces, dots, or hyphens.");
        }
        return cleaned;
    }

    public String normalizeCategory(String raw) {
        String v = raw == null ? "all" : raw.trim().toLowerCase(Locale.ROOT);
        if (v.equals("general") || v.equals("icu") || v.equals("emergency")) {
            return v;
        }
        return "all";
    }

    public List<Hospital> searchByCity(String rawCity, String rawCategory) throws SQLException {
        String cleaned = validateCityQuery(rawCity);
        String category = normalizeCategory(rawCategory);
        List<Hospital> all = repository.findAll();

        List<Hospital> matched = filterStrictlyByCity(all, cleaned);
        if (category.equals("all")) {
            return matched;
        }
        return matched.stream()
                .filter(h -> availableForCategory(h, category) > 0)
                .toList();
    }

    public List<Hospital> filterStrictlyByCity(List<Hospital> all, String cleanedCity) {
        if (cleanedCity.isEmpty()) return all;
        String lower = cleanedCity.toLowerCase(Locale.ROOT);
        String aliased = CITY_ALIASES.get(lower);
        if (aliased != null) {
            return all.stream().filter(h -> h.getCity().equalsIgnoreCase(aliased)).toList();
        }
        List<Hospital> partial = all.stream()
                .filter(h -> h.getCity().toLowerCase(Locale.ROOT).contains(lower))
                .toList();
        if (!partial.isEmpty()) {
            return partial;
        }
        for (Map.Entry<String, String> entry : CITY_ALIASES.entrySet()) {
            if (entry.getKey().startsWith(lower)) {
                String canonical = entry.getValue();
                return all.stream().filter(h -> h.getCity().equals(canonical)).toList();
            }
        }
        return List.of();
    }

    public Optional<Hospital> getById(String id) throws SQLException {
        return repository.findById(id);
    }

    public int refreshDemoAvailability() throws SQLException {
        return repository.refreshDemoAvailability();
    }

    public List<Map<String, Object>> getCitiesSummary() throws SQLException {
        List<Hospital> all = repository.findAll();
        Map<String, Map<String, Object>> map = new LinkedHashMap<>();
        for (Hospital h : all) {
            Map<String, Object> cur = map.computeIfAbsent(h.getCity(), city -> {
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("city", city);
                m.put("state", h.getState());
                m.put("hospitalCount", 0);
                m.put("generalAvailable", 0);
                m.put("icuAvailable", 0);
                m.put("emergencyAvailable", 0);
                m.put("totalAvailable", 0);
                m.put("aliases", DISPLAY_ALIASES.getOrDefault(city, List.of()));
                return m;
            });
            cur.put("hospitalCount", ((Integer) cur.get("hospitalCount")) + 1);
            cur.put("generalAvailable", ((Integer) cur.get("generalAvailable")) + h.getBeds().getGeneral().getAvailable());
            cur.put("icuAvailable", ((Integer) cur.get("icuAvailable")) + h.getBeds().getIcu().getAvailable());
            cur.put("emergencyAvailable", ((Integer) cur.get("emergencyAvailable")) + h.getBeds().getEmergency().getAvailable());
            cur.put("totalAvailable", ((Integer) cur.get("totalAvailable")) + h.getTotalAvailable());
        }
        List<Map<String, Object>> result = new ArrayList<>(map.values());
        result.sort(Comparator.comparingInt((Map<String, Object> m) -> (Integer) m.get("hospitalCount")).reversed());
        return result;
    }

    private int availableForCategory(Hospital h, String category) {
        return switch (category) {
            case "icu" -> h.getBeds().getIcu().getAvailable();
            case "emergency" -> h.getBeds().getEmergency().getAvailable();
            default -> h.getBeds().getGeneral().getAvailable();
        };
    }
}
