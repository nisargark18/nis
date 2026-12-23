package com.bedfinder.model;

/**
 * Patient profile including optional saved GPS coordinates.
 */
public class PatientProfile {

    public static class SavedLocation {
        private double lat;
        private double lng;
        private double accuracy;
        private String updatedAt;

        public SavedLocation() {}

        public SavedLocation(double lat, double lng, double accuracy, String updatedAt) {
            this.lat = lat;
            this.lng = lng;
            this.accuracy = accuracy;
            this.updatedAt = updatedAt;
        }

        public double getLat() { return lat; }
        public double getLng() { return lng; }
        public double getAccuracy() { return accuracy; }
        public String getUpdatedAt() { return updatedAt; }
    }

    private long id;
    private String fullName;
    private String phone;
    private String role;
    private Integer age;
    private String bloodGroup;
    private String city;
    private String emergencyContact;
    private SavedLocation savedLocation;
    private String createdAt;
    private String lastLoginAt;

    public long getId() { return id; }
    public void setId(long id) { this.id = id; }
    public String getFullName() { return fullName; }
    public void setFullName(String fullName) { this.fullName = fullName; }
    public String getPhone() { return phone; }
    public void setPhone(String phone) { this.phone = phone; }
    public String getRole() { return role; }
    public void setRole(String role) { this.role = role; }
    public Integer getAge() { return age; }
    public void setAge(Integer age) { this.age = age; }
    public String getBloodGroup() { return bloodGroup; }
    public void setBloodGroup(String bloodGroup) { this.bloodGroup = bloodGroup; }
    public String getCity() { return city; }
    public void setCity(String city) { this.city = city; }
    public String getEmergencyContact() { return emergencyContact; }
    public void setEmergencyContact(String emergencyContact) { this.emergencyContact = emergencyContact; }
    public SavedLocation getSavedLocation() { return savedLocation; }
    public void setSavedLocation(SavedLocation savedLocation) { this.savedLocation = savedLocation; }
    public String getCreatedAt() { return createdAt; }
    public void setCreatedAt(String createdAt) { this.createdAt = createdAt; }
    public String getLastLoginAt() { return lastLoginAt; }
    public void setLastLoginAt(String lastLoginAt) { this.lastLoginAt = lastLoginAt; }
}
