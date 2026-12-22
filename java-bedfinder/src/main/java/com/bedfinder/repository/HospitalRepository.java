package com.bedfinder.repository;

import com.bedfinder.model.Hospital;
import com.bedfinder.model.Hospital.BedCategories;
import com.bedfinder.model.Hospital.BedCount;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ThreadLocalRandom;

/**
 * Holds sample demonstration hospital records in memory.
 * All methods are synchronized so multiple browser requests stay thread-safe.
 */
public class HospitalRepository {

    public static class SearchResult {
        private final String matchedCity;
        private final List<Hospital> hospitals;

        public SearchResult(String matchedCity, List<Hospital> hospitals) {
            this.matchedCity = matchedCity;
            this.hospitals = hospitals;
        }

        public String getMatchedCity() {
            return matchedCity;
        }

        public List<Hospital> getHospitals() {
            return hospitals;
        }
    }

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

    private final List<Hospital> hospitals = new ArrayList<>();
    private String lastUpdated;

    public HospitalRepository() {
        this.lastUpdated = Instant.now().toString();
        seedDemonstrationData();
    }

    private void seedDemonstrationData() {
        // Bengaluru demonstration records
        hospitals.add(new Hospital("blr-01", "Victoria City Medical Centre", "Bengaluru", "Karnataka",
                "KR Market", "Fort Road, Near KR Market, Bengaluru 560002", "080-5550-1001", "Government",
                new BedCategories(new BedCount(24, 80), new BedCount(5, 18), new BedCount(6, 16)), lastUpdated));

        hospitals.add(new Hospital("blr-02", "Indiranagar Multi-Specialty Hospital", "Bengaluru", "Karnataka",
                "Indiranagar", "100 Feet Road, HAL 2nd Stage, Indiranagar, Bengaluru 560038", "080-5550-1024", "Multi-Specialty",
                new BedCategories(new BedCount(14, 55), new BedCount(2, 14), new BedCount(4, 10)), lastUpdated));

        hospitals.add(new Hospital("blr-03", "Jayanagar Heart & General Hospital", "Bengaluru", "Karnataka",
                "Jayanagar", "4th Block, 11th Main Road, Jayanagar, Bengaluru 560011", "080-5550-1048", "Multi-Specialty",
                new BedCategories(new BedCount(19, 60), new BedCount(4, 12), new BedCount(3, 12)), lastUpdated));

        hospitals.add(new Hospital("blr-04", "Hebbal Trauma & Emergency Centre", "Bengaluru", "Karnataka",
                "Hebbal", "Bellary Road, Opposite Lakefront Park, Hebbal, Bengaluru 560024", "080-5550-1072", "Emergency Centre",
                new BedCategories(new BedCount(11, 40), new BedCount(0, 10), new BedCount(5, 14)), lastUpdated));

        hospitals.add(new Hospital("blr-05", "Shivajinagar Teaching Hospital", "Bengaluru", "Karnataka",
                "Shivajinagar", "Lady Curzon Road, Tasker Town, Bengaluru 560001", "080-5550-1095", "Teaching Hospital",
                new BedCategories(new BedCount(31, 96), new BedCount(6, 20), new BedCount(7, 18)), lastUpdated));

        // Tumakuru demonstration records
        hospitals.add(new Hospital("tmk-01", "Tumakuru District General Hospital", "Tumakuru", "Karnataka",
                "MG Road", "B.H. Road, Near Town Hall Circle, Tumakuru 572101", "0816-555-2001", "Government",
                new BedCategories(new BedCount(22, 70), new BedCount(4, 14), new BedCount(6, 14)), lastUpdated));

        hospitals.add(new Hospital("tmk-02", "Siddaganga Medical & Research Centre", "Tumakuru", "Karnataka",
                "Batawadi", "Old NH-4 Service Road, Batawadi, Tumakuru 572103", "0816-555-2019", "Teaching Hospital",
                new BedCategories(new BedCount(18, 64), new BedCount(3, 12), new BedCount(4, 10)), lastUpdated));

        hospitals.add(new Hospital("tmk-03", "Sri Devi Care Multi-Specialty Hospital", "Tumakuru", "Karnataka",
                "Sira Road", "NH-48 Sira Road, Near Lingapura Gate, Tumakuru 572106", "0816-555-2042", "Multi-Specialty",
                new BedCategories(new BedCount(12, 42), new BedCount(1, 8), new BedCount(2, 8)), lastUpdated));

        hospitals.add(new Hospital("tmk-04", "Saraswathipuram Emergency Clinic", "Tumakuru", "Karnataka",
                "Saraswathipuram", "2nd Cross, Near Kuvempu Nagar Arch, Tumakuru 572105", "0816-555-2066", "Emergency Centre",
                new BedCategories(new BedCount(8, 28), new BedCount(2, 6), new BedCount(3, 8)), lastUpdated));

        // Mysuru demonstration records
        hospitals.add(new Hospital("mys-01", "KR Heritage General Hospital", "Mysuru", "Karnataka",
                "Irwin Road", "Irwin Road, Near City Railway Station, Mysuru 570001", "0821-555-3004", "Government",
                new BedCategories(new BedCount(26, 75), new BedCount(5, 15), new BedCount(4, 12)), lastUpdated));

        hospitals.add(new Hospital("mys-02", "Bannimantap Teaching Medical Centre", "Mysuru", "Karnataka",
                "MG Road", "Agrahara Circle, MG Road, Mysuru 570004", "0821-555-3028", "Teaching Hospital",
                new BedCategories(new BedCount(17, 58), new BedCount(3, 14), new BedCount(5, 12)), lastUpdated));

        hospitals.add(new Hospital("mys-03", "Gokulam Valley Specialty Hospital", "Mysuru", "Karnataka",
                "Gokulam", "3rd Stage, Contour Road, Gokulam, Mysuru 570002", "0821-555-3051", "Multi-Specialty",
                new BedCategories(new BedCount(9, 36), new BedCount(1, 9), new BedCount(2, 8)), lastUpdated));

        // Mangaluru demonstration records
        hospitals.add(new Hospital("mlr-01", "Coastal Civic General Hospital", "Mangaluru", "Karnataka",
                "Hampankatta", "GHS Road, Hampankatta, Mangaluru 575001", "0824-555-4012", "Government",
                new BedCategories(new BedCount(20, 68), new BedCount(4, 12), new BedCount(3, 10)), lastUpdated));

        hospitals.add(new Hospital("mlr-02", "Kankanady Multi-Specialty Institute", "Mangaluru", "Karnataka",
                "Kankanady", "Father Muller Road, Kankanady, Mangaluru 575002", "0824-555-4039", "Multi-Specialty",
                new BedCategories(new BedCount(15, 50), new BedCount(2, 10), new BedCount(4, 10)), lastUpdated));

        // Hubballi demonstration records
        hospitals.add(new Hospital("hbl-01", "North Karnataka Regional Hospital", "Hubballi", "Karnataka",
                "Vidyanagar", "PB Road, Vidyanagar, Hubballi 580021", "0836-555-5010", "Teaching Hospital",
                new BedCategories(new BedCount(29, 85), new BedCount(6, 18), new BedCount(5, 14)), lastUpdated));

        hospitals.add(new Hospital("hbl-02", "Deshpande Nagar Heart & Care", "Hubballi", "Karnataka",
                "Deshpande Nagar", "Station Road, Near Court Circle, Hubballi 580029", "0836-555-5034", "Multi-Specialty",
                new BedCategories(new BedCount(13, 44), new BedCount(2, 10), new BedCount(3, 8)), lastUpdated));
    }

    public synchronized SearchResult searchByCity(String cityQuery) {
        String lower = cityQuery.toLowerCase(Locale.ROOT).trim();
        if (lower.isEmpty()) {
            return new SearchResult("All Cities", new ArrayList<>(hospitals));
        }

        // 1. Exact canonical city or known alias match (e.g. "Bangalore" -> "Bengaluru")
        String aliased = CITY_ALIASES.get(lower);
        if (aliased != null) {
            return new SearchResult(aliased, filterExactCity(aliased));
        }

        // 2. Strict city-name partial match (never returns unrelated cities)
        List<Hospital> partial = new ArrayList<>();
        Set<String> matchedCities = new LinkedHashSet<>();
        for (Hospital h : hospitals) {
            if (h.getCity().toLowerCase(Locale.ROOT).contains(lower)) {
                partial.add(h);
                matchedCities.add(h.getCity());
            }
        }
        if (!partial.isEmpty()) {
            String label = matchedCities.size() == 1
                    ? matchedCities.iterator().next()
                    : matchedCities.size() + " matching cities";
            return new SearchResult(label, partial);
        }

        // 3. Alias prefix match (e.g. "bangal" -> "Bengaluru")
        for (Map.Entry<String, String> entry : CITY_ALIASES.entrySet()) {
            if (entry.getKey().startsWith(lower)) {
                String canonical = entry.getValue();
                return new SearchResult(canonical, filterExactCity(canonical));
            }
        }

        return new SearchResult(null, Collections.emptyList());
    }

    private List<Hospital> filterExactCity(String canonicalCity) {
        List<Hospital> matches = new ArrayList<>();
        for (Hospital h : hospitals) {
            if (h.getCity().equalsIgnoreCase(canonicalCity)) {
                matches.add(h);
            }
        }
        return matches;
    }

    public synchronized List<Map<String, Object>> getCitySummaries() {
        Map<String, Map<String, Object>> summaryMap = new LinkedHashMap<>();

        for (Hospital h : hospitals) {
            Map<String, Object> entry = summaryMap.computeIfAbsent(h.getCity(), city -> {
                Map<String, Object> map = new LinkedHashMap<>();
                map.put("city", city);
                map.put("state", h.getState());
                map.put("hospitalCount", 0);
                map.put("generalAvailable", 0);
                map.put("icuAvailable", 0);
                map.put("emergencyAvailable", 0);
                map.put("totalAvailable", 0);
                map.put("aliases", DISPLAY_ALIASES.getOrDefault(city, Collections.emptyList()));
                return map;
            });

            entry.put("hospitalCount", (int) entry.get("hospitalCount") + 1);
            entry.put("generalAvailable", (int) entry.get("generalAvailable") + h.getBeds().getGeneral().getAvailable());
            entry.put("icuAvailable", (int) entry.get("icuAvailable") + h.getBeds().getIcu().getAvailable());
            entry.put("emergencyAvailable", (int) entry.get("emergencyAvailable") + h.getBeds().getEmergency().getAvailable());
            entry.put("totalAvailable", (int) entry.get("totalAvailable") + h.getTotalAvailable());
        }

        List<Map<String, Object>> result = new ArrayList<>(summaryMap.values());
        result.sort((a, b) -> Integer.compare((int) b.get("hospitalCount"), (int) a.get("hospitalCount")));
        return result;
    }

    public synchronized Map<String, Object> refreshAvailability() {
        String now = Instant.now().toString();
        this.lastUpdated = now;
        int totalAvailable = 0;

        for (int i = 0; i < hospitals.size(); i++) {
            Hospital current = hospitals.get(i);
            BedCategories updated = new BedCategories(
                    jitter(current.getBeds().getGeneral(), 4),
                    jitter(current.getBeds().getIcu(), 2),
                    jitter(current.getBeds().getEmergency(), 2)
            );
            Hospital next = current.withUpdatedBeds(updated, now);
            hospitals.set(i, next);
            totalAvailable += next.getTotalAvailable();
        }

        Map<String, Object> response = new LinkedHashMap<>();
        response.put("message", "Demonstration bed availability refreshed.");
        response.put("updatedHospitals", hospitals.size());
        response.put("lastUpdated", now);
        response.put("isDemoData", true);
        response.put("totalAvailableAcrossCities", totalAvailable);
        return response;
    }

    public synchronized int getHospitalCount() {
        return hospitals.size();
    }

    public synchronized String getLastUpdated() {
        return lastUpdated;
    }

    private BedCount jitter(BedCount count, int maxStep) {
        int delta = ThreadLocalRandom.current().nextInt(-maxStep, maxStep + 1);
        int nextAvailable = Math.max(0, Math.min(count.getTotal(), count.getAvailable() + delta));
        return new BedCount(nextAvailable, count.getTotal());
    }
}
