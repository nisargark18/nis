package com.bedfinder;

import com.bedfinder.db.DatabaseConnection;
import com.bedfinder.model.Booking;
import com.bedfinder.model.Hospital;
import com.bedfinder.repository.HospitalRepository;
import com.bedfinder.service.BookingService;
import com.bedfinder.service.HospitalService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.nio.file.Path;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class BedFinderServiceTest {

    @TempDir
    Path tempDir;

    private HospitalService hospitalService;
    private BookingService bookingService;

    @BeforeEach
    void setUp() throws Exception {
        DatabaseConnection db = new DatabaseConnection(tempDir.resolve("test.db").toString());
        db.initializeSchemaAndSeed();
        hospitalService = new HospitalService(new HospitalRepository(db));
        bookingService = new BookingService(db);
    }

    @Test
    void searchBengaluruReturnsOnlyBengaluruHospitals() throws Exception {
        List<Hospital> results = hospitalService.searchByCity("Bengaluru", "all");
        assertFalse(results.isEmpty());
        assertTrue(results.stream().allMatch(h -> h.getCity().equals("Bengaluru")));
    }

    @Test
    void searchUnknownCityReturnsEmptyList() throws Exception {
        List<Hospital> results = hospitalService.searchByCity("Atlantis", "all");
        assertTrue(results.isEmpty());
    }

    @Test
    void invalidShortCityThrowsValidationException() {
        assertThrows(IllegalArgumentException.class, () -> hospitalService.searchByCity("A", "all"));
    }

    @Test
    void bookingStartsPendingAndApprovalDeductsBed() throws Exception {
        Hospital before = hospitalService.getById("tmk-01").orElseThrow();
        int initialIcu = before.getBeds().getIcu().getAvailable();

        Booking created = bookingService.createRequest(
                "tmk-01", "Asha Rao", 42, "9876543210", "icu", 1, "Urgent evaluation"
        );
        assertTrue(created.getRequestId().startsWith("BF-"));
        assertEquals("Pending", created.getStatus());

        Booking approved = bookingService.updateBookingStatus(created.getId(), "Approved");
        assertEquals("Approved", approved.getStatus());

        Hospital after = hospitalService.getById("tmk-01").orElseThrow();
        assertEquals(initialIcu - 1, after.getBeds().getIcu().getAvailable());
    }
}
