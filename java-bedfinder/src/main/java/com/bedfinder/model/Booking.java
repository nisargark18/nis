package com.bedfinder.model;

/**
 * Represents a patient bed request submitted through BedFinder.
 * A newly submitted booking always starts with status "Pending".
 */
public class Booking {
    private final long id;
    private final String requestId;
    private final String hospitalId;
    private final String hospitalName;
    private final String city;
    private final String patientName;
    private final int age;
    private final String contactNumber;
    private final String bedCategory;
    private final int bedsRequested;
    private final String notes;
    private final String status;
    private final String createdAt;
    private final String updatedAt;

    public Booking(
            long id,
            String requestId,
            String hospitalId,
            String hospitalName,
            String city,
            String patientName,
            int age,
            String contactNumber,
            String bedCategory,
            int bedsRequested,
            String notes,
            String status,
            String createdAt,
            String updatedAt
    ) {
        this.id = id;
        this.requestId = requestId;
        this.hospitalId = hospitalId;
        this.hospitalName = hospitalName;
        this.city = city;
        this.patientName = patientName;
        this.age = age;
        this.contactNumber = contactNumber;
        this.bedCategory = bedCategory;
        this.bedsRequested = bedsRequested;
        this.notes = notes;
        this.status = status;
        this.createdAt = createdAt;
        this.updatedAt = updatedAt;
    }

    public long getId() { return id; }
    public String getRequestId() { return requestId; }
    public String getHospitalId() { return hospitalId; }
    public String getHospitalName() { return hospitalName; }
    public String getCity() { return city; }
    public String getPatientName() { return patientName; }
    public int getAge() { return age; }
    public String getContactNumber() { return contactNumber; }
    public String getBedCategory() { return bedCategory; }
    public int getBedsRequested() { return bedsRequested; }
    public String getNotes() { return notes; }
    public String getStatus() { return status; }
    public String getCreatedAt() { return createdAt; }
    public String getUpdatedAt() { return updatedAt; }
}
