package com.bedfinder.model;

import java.util.ArrayList;
import java.util.List;

/**
 * Hospital record with General, ICU, and Emergency demonstration bed availability.
 */
public class Hospital {

    public static class BedCount {
        private int available;
        private int total;

        public BedCount() {}

        public BedCount(int available, int total) {
            this.available = available;
            this.total = total;
        }

        public int getAvailable() { return available; }
        public void setAvailable(int available) { this.available = available; }
        public int getTotal() { return total; }
        public void setTotal(int total) { this.total = total; }
    }

    public static class Beds {
        private BedCount general;
        private BedCount icu;
        private BedCount emergency;

        public Beds() {}

        public Beds(BedCount general, BedCount icu, BedCount emergency) {
            this.general = general;
            this.icu = icu;
            this.emergency = emergency;
        }

        public BedCount getGeneral() { return general; }
        public void setGeneral(BedCount general) { this.general = general; }
        public BedCount getIcu() { return icu; }
        public void setIcu(BedCount icu) { this.icu = icu; }
        public BedCount getEmergency() { return emergency; }
        public void setEmergency(BedCount emergency) { this.emergency = emergency; }
    }

    private String id;
    private String name;
    private String city;
    private String state;
    private String area;
    private String address;
    private String phone;
    private String email;
    private String hospitalType;
    private List<String> facilities = new ArrayList<>();
    private Beds beds;
    private int totalAvailable;
    private int totalCapacity;
    private String lastUpdated;
    private boolean isDemoData = true;

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getCity() { return city; }
    public void setCity(String city) { this.city = city; }
    public String getState() { return state; }
    public void setState(String state) { this.state = state; }
    public String getArea() { return area; }
    public void setArea(String area) { this.area = area; }
    public String getAddress() { return address; }
    public void setAddress(String address) { this.address = address; }
    public String getPhone() { return phone; }
    public void setPhone(String phone) { this.phone = phone; }
    public String getEmail() { return email; }
    public void setEmail(String email) { this.email = email; }
    public String getHospitalType() { return hospitalType; }
    public void setHospitalType(String hospitalType) { this.hospitalType = hospitalType; }
    public List<String> getFacilities() { return facilities; }
    public void setFacilities(List<String> facilities) { this.facilities = facilities; }
    public Beds getBeds() { return beds; }
    public void setBeds(Beds beds) {
        this.beds = beds;
        if (beds != null && beds.general != null && beds.icu != null && beds.emergency != null) {
            this.totalAvailable = beds.general.available + beds.icu.available + beds.emergency.available;
            this.totalCapacity = beds.general.total + beds.icu.total + beds.emergency.total;
        }
    }
    public int getTotalAvailable() { return totalAvailable; }
    public void setTotalAvailable(int totalAvailable) { this.totalAvailable = totalAvailable; }
    public int getTotalCapacity() { return totalCapacity; }
    public void setTotalCapacity(int totalCapacity) { this.totalCapacity = totalCapacity; }
    public String getLastUpdated() { return lastUpdated; }
    public void setLastUpdated(String lastUpdated) { this.lastUpdated = lastUpdated; }
    public boolean isDemoData() { return isDemoData; }
    public void setDemoData(boolean demoData) { isDemoData = demoData; }
}
