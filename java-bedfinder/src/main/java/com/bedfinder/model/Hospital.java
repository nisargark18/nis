package com.bedfinder.model;

/**
 * Represents a single hospital record and its bed counts by category.
 * NOTE: All sample records used in BedFinder are demonstration data only.
 */
public class Hospital {

    public static class BedCount {
        private final int available;
        private final int total;

        public BedCount(int available, int total) {
            this.available = available;
            this.total = total;
        }

        public int getAvailable() {
            return available;
        }

        public int getTotal() {
            return total;
        }
    }

    public static class BedCategories {
        private final BedCount general;
        private final BedCount icu;
        private final BedCount emergency;

        public BedCategories(BedCount general, BedCount icu, BedCount emergency) {
            this.general = general;
            this.icu = icu;
            this.emergency = emergency;
        }

        public BedCount getGeneral() {
            return general;
        }

        public BedCount getIcu() {
            return icu;
        }

        public BedCount getEmergency() {
            return emergency;
        }
    }

    private final String id;
    private final String name;
    private final String city;
    private final String state;
    private final String area;
    private final String address;
    private final String phone;
    private final String hospitalType;
    private final BedCategories beds;
    private final int totalAvailable;
    private final int totalCapacity;
    private final String lastUpdated;
    private final boolean isDemoData;

    public Hospital(
            String id,
            String name,
            String city,
            String state,
            String area,
            String address,
            String phone,
            String hospitalType,
            BedCategories beds,
            String lastUpdated
    ) {
        this.id = id;
        this.name = name;
        this.city = city;
        this.state = state;
        this.area = area;
        this.address = address;
        this.phone = phone;
        this.hospitalType = hospitalType;
        this.beds = beds;
        this.totalAvailable = beds.getGeneral().getAvailable()
                + beds.getIcu().getAvailable()
                + beds.getEmergency().getAvailable();
        this.totalCapacity = beds.getGeneral().getTotal()
                + beds.getIcu().getTotal()
                + beds.getEmergency().getTotal();
        this.lastUpdated = lastUpdated;
        this.isDemoData = true;
    }

    public Hospital withUpdatedBeds(BedCategories updatedBeds, String timestamp) {
        return new Hospital(
                this.id,
                this.name,
                this.city,
                this.state,
                this.area,
                this.address,
                this.phone,
                this.hospitalType,
                updatedBeds,
                timestamp
        );
    }

    public String getId() {
        return id;
    }

    public String getName() {
        return name;
    }

    public String getCity() {
        return city;
    }

    public String getState() {
        return state;
    }

    public String getArea() {
        return area;
    }

    public String getAddress() {
        return address;
    }

    public String getPhone() {
        return phone;
    }

    public String getHospitalType() {
        return hospitalType;
    }

    public BedCategories getBeds() {
        return beds;
    }

    public int getTotalAvailable() {
        return totalAvailable;
    }

    public int getTotalCapacity() {
        return totalCapacity;
    }

    public String getLastUpdated() {
        return lastUpdated;
    }

    public boolean isDemoData() {
        return isDemoData;
    }
}
