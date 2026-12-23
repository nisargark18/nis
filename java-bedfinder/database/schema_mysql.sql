-- BedFinder Relational Database Schema (MySQL 8+)

CREATE DATABASE IF NOT EXISTS bedfinder_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE bedfinder_db;

CREATE TABLE IF NOT EXISTS Hospitals (
    id              VARCHAR(32) PRIMARY KEY,
    name            VARCHAR(150) NOT NULL,
    city            VARCHAR(60) NOT NULL,
    state           VARCHAR(60) NOT NULL DEFAULT 'Karnataka',
    area            VARCHAR(80) NOT NULL,
    address         VARCHAR(255) NOT NULL,
    phone           VARCHAR(30) NOT NULL,
    email           VARCHAR(120) NOT NULL DEFAULT 'desk@bedfinder-demo.local',
    hospital_type   VARCHAR(50) NOT NULL,
    facilities_json TEXT NOT NULL,
    is_demo_data    BOOLEAN NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_hospitals_city (city)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS BedAvailability (
    hospital_id         VARCHAR(32) PRIMARY KEY,
    general_available   INT NOT NULL CHECK (general_available >= 0),
    general_total       INT NOT NULL CHECK (general_total >= 0),
    icu_available       INT NOT NULL CHECK (icu_available >= 0),
    icu_total           INT NOT NULL CHECK (icu_total >= 0),
    emergency_available INT NOT NULL CHECK (emergency_available >= 0),
    emergency_total     INT NOT NULL CHECK (emergency_total >= 0),
    last_updated        TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_bed_hospital
      FOREIGN KEY (hospital_id) REFERENCES Hospitals(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS PatientAccounts (
    id                        BIGINT AUTO_INCREMENT PRIMARY KEY,
    full_name                 VARCHAR(80) NOT NULL,
    phone_digits              VARCHAR(20) NOT NULL UNIQUE,
    phone_display             VARCHAR(25) NOT NULL,
    role                      VARCHAR(20) NOT NULL DEFAULT 'user',
    age                       INT NULL CHECK (age IS NULL OR (age >= 0 AND age <= 125)),
    blood_group               VARCHAR(8) NOT NULL DEFAULT '',
    city                      VARCHAR(60) NOT NULL DEFAULT '',
    emergency_contact         VARCHAR(25) NOT NULL DEFAULT '',
    saved_lat                 DOUBLE NULL,
    saved_lng                 DOUBLE NULL,
    saved_accuracy            DOUBLE NULL,
    saved_location_updated_at TIMESTAMP NULL,
    created_at                TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_login_at             TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS Bookings (
    id              BIGINT AUTO_INCREMENT PRIMARY KEY,
    request_id      VARCHAR(32) NOT NULL UNIQUE,
    hospital_id     VARCHAR(32) NOT NULL,
    user_id         BIGINT NULL,
    patient_name    VARCHAR(100) NOT NULL,
    age             INT NOT NULL CHECK (age >= 0 AND age <= 125),
    contact_number  VARCHAR(25) NOT NULL,
    bed_category    ENUM('general', 'icu', 'emergency') NOT NULL,
    beds_requested  INT NOT NULL CHECK (beds_requested >= 1 AND beds_requested <= 5),
    notes           VARCHAR(400) NOT NULL DEFAULT '',
    status          ENUM('Pending', 'Approved', 'Rejected') NOT NULL DEFAULT 'Pending',
    created_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_bookings_status (status),
    INDEX idx_bookings_user_id (user_id),
    CONSTRAINT fk_booking_hospital
      FOREIGN KEY (hospital_id) REFERENCES Hospitals(id) ON DELETE CASCADE,
    CONSTRAINT fk_booking_patient
      FOREIGN KEY (user_id) REFERENCES PatientAccounts(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS AdminUsers (
    id              BIGINT AUTO_INCREMENT PRIMARY KEY,
    username        VARCHAR(40) NOT NULL UNIQUE,
    password_hash   VARCHAR(255) NOT NULL,
    role            VARCHAR(20) NOT NULL DEFAULT 'admin',
    created_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;
