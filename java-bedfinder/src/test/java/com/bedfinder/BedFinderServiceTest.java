package com.bedfinder;

import com.bedfinder.db.DatabaseConnection;
import com.bedfinder.model.Booking;
import com.bedfinder.model.Hospital;
import com.bedfinder.model.PatientProfile;
import com.bedfinder.repository.HospitalRepository;
import com.bedfinder.service.AuthService;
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
    private AuthService authService;

    @BeforeEach
    void setUp() throws Exception {
        DatabaseConnection db = new DatabaseConnection(tempDir.resolve("test.db").toString());
        db.initializeSchemaAndSeed();
        hospitalService = new HospitalService(new HospitalRepository(db));
        bookingService = new BookingService(db);
        authService = new AuthService(db);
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

    @Test
    void phoneLoginCreatesAndReusesPatientAccountAndUpdatesProfileAndGps() throws Exception {
        AuthService.LoginResult first = authService.phoneLogin("Kiran Gowda", "9876543210");
        assertTrue(first.isNew());
        assertTrue(authService.getUserSession(first.token()).isPresent());

        AuthService.LoginResult repeat = authService.phoneLogin("Kiran Gowda", "+91 98765 43210");
        assertFalse(repeat.isNew());
        assertEquals(first.profile().getId(), repeat.profile().getId());

        PatientProfile updated = authService.updateProfile(
                repeat.profile().getId(), repeat.token(), "Kiran Gowda", 34, "O+", "Bengaluru", "9845001122"
        );
        assertEquals(34, updated.getAge());
        assertEquals("O+", updated.getBloodGroup());
        assertEquals("Bengaluru", updated.getCity());

        PatientProfile withGps = authService.updateSavedGps(repeat.profile().getId(), false, 12.9716, 77.5946, 15.0);
        assertNotNull(withGps.getSavedLocation());
        assertEquals(12.9716, withGps.getSavedLocation().getLat(), 0.0001);

        PatientProfile cleared = authService.updateSavedGps(repeat.profile().getId(), true, null, null, null);
        assertNull(cleared.getSavedLocation());

        authService.logoutUser(repeat.token());
        assertTrue(authService.getUserSession(repeat.token()).isEmpty());
    }

    @Test
    void userOrdersAreStrictlyScopedToOwner() throws Exception {
        AuthService.LoginResult patientA = authService.phoneLogin("Ananya Nair", "9000011111");
        AuthService.LoginResult patientB = authService.phoneLogin("Rohan Mehta", "9000022222");

        bookingService.createRequest(
                "blr-01", patientA.profile().getId(), "Ananya Nair", 29, "9000011111", "general", 1, "Ward check"
        );

        assertEquals(1, bookingService.listForUser(patientA.profile().getId()).size());
        assertEquals(0, bookingService.listForUser(patientB.profile().getId()).size());
    }
}
