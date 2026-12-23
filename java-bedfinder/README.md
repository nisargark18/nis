# BedFinder — Smart Hospital Bed Search & Booking System

> **Demonstration Data Notice:** All hospital names, phone numbers, and bed counts in this project are sample demonstration records for academic learning. Never treat them as real-time medical availability. A newly submitted booking request starts with status **Pending** and is **not** a confirmed hospital reservation until approved by an authorised administrator.

## 1. Project Folder Structure

```text
java-bedfinder/
├── pom.xml
├── README.md
├── database/
│   ├── schema_sqlite.sql
│   ├── schema_mysql.sql
│   └── sample_data.sql
├── c-program/
│   └── hospital_bed_management.c
└── src/
    ├── main/
    │   ├── java/com/bedfinder/
    │   │   ├── MainServer.java
    │   │   ├── db/DatabaseConnection.java
    │   │   ├── model/Hospital.java
    │   │   ├── model/Booking.java
    │   │   ├── model/PatientProfile.java
    │   │   ├── repository/HospitalRepository.java
    │   │   ├── service/HospitalService.java
    │   │   ├── service/BookingService.java
    │   │   ├── service/AuthService.java
    │   │   └── handler/
    │   │       ├── HttpUtil.java
    │   │       ├── HospitalHandler.java
    │   │       ├── BookingHandler.java
    │   │       ├── AuthAndProfileHandler.java
    │   │       ├── AdminHandler.java
    │   │       └── StaticFileHandler.java
    │   └── resources/
    │       └── static/
    │           ├── index.html
    │           ├── styles.css
    │           └── app.js
    └── test/
        └── java/com/bedfinder/
            └── BedFinderServiceTest.java
```

## 2. How the C Module Connects to the Java Backend

The C program (`c-program/hospital_bed_management.c`) **cannot run directly inside HTML/browser JavaScript**. Instead, it runs on the server in one of two ways:

1. **Separate Executable via `ProcessBuilder` (recommended for beginners):**
   Compile `hospital_bed_management.c` into an executable binary and invoke it from Java (`HospitalService.runCModuleSearch()`) using `new ProcessBuilder("./hospital_bed_management", "--city", city)`. Always pass arguments as separate list items (never shell concatenation).
2. **JNI (Java Native Interface):**
   Compile the C functions as a shared library (`.dll` / `.so` / `.dylib`) and declare matching `native` methods inside a Java class.

## 3. Step-by-Step Setup & Terminal Commands

1. **Install JDK 17+, Maven, GCC, and IntelliJ IDEA.**
2. **Compile and test the C program independently:**
   ```bash
   cd java-bedfinder/c-program
   gcc -Wall -Wextra -std=c11 hospital_bed_management.c -o hospital_bed_management
   ./hospital_bed_management --city Bengaluru
   ./hospital_bed_management
   ```
3. **Run the Java JUnit tests (from `java-bedfinder/`):**
   ```bash
   mvn test
   ```
4. **Set an admin password in your environment (never hardcode in code):**
   ```bash
   export BEDFINDER_ADMIN_PASSWORD="ChooseAStrongPassword123"
   ```
   On Windows PowerShell:
   ```powershell
   $env:BEDFINDER_ADMIN_PASSWORD="ChooseAStrongPassword123"
   ```
5. **Optional:** Run `npm run build` in the repo root first so `StaticFileHandler` automatically serves the React + PWA build from `../dist`. Otherwise it serves `src/main/resources/static/`.
6. **Start the Java server (serves both REST API and frontend on `PORT`, default `8080`):**
   ```bash
   mvn compile exec:java
   ```
7. **Open in browser:** `http://localhost:8080`

## 4. REST API Endpoints

| Method | Endpoint | Auth | Purpose |
|--------|----------|------|---------|
| `GET` | `/api/health` | Public | Server & SQLite database health check |
| `GET` | `/api/cities` | Public | City-by-city hospital & bed availability summary |
| `GET` | `/api/hospitals?city=Bengaluru&category=all` | Public | Search hospitals strictly by city & bed category |
| `GET` | `/api/hospitals/{id}` | Public | Full hospital details & facilities |
| `POST` | `/api/hospitals/refresh` | User | Refresh demonstration bed availability |
| `POST` | `/api/auth/phone-login` | Public | Sign in / register with Full Name + Phone Number |
| `GET` | `/api/auth/me` | User | Verify active patient Bearer session |
| `POST` | `/api/auth/logout` | User | Revoke patient session token |
| `GET` | `/api/profile` | User | Fetch own patient profile, saved GPS, and own bed orders |
| `PUT` | `/api/profile` | User | Update patient details (name, age, blood group, city, emergency contact) |
| `PUT` | `/api/profile/gps` | User | Save or clear opted-in GPS coordinates |
| `POST` | `/api/bookings` | User | Submit a `Pending` bed request linked to signed-in patient |
| `GET` | `/api/bookings/{requestId}` | Public | Track request status (phone masked for privacy) |
| `GET` | `/api/admin/status` | Public | Check whether first-run admin setup or login is needed |
| `POST` | `/api/admin/setup` | Public (1x) | Create first PBKDF2-hashed administrator account (locks once claimed) |
| `POST` | `/api/admin/login` | Public | Exchange admin password for Bearer session token |
| `POST` | `/api/admin/logout` | Admin | Revoke administrator session token |
| `GET` | `/api/admin/bookings` | Admin | View all incoming requests (full contact details) |
| `PUT` | `/api/admin/bookings/{id}` | Admin | Approve/Reject inside a SQLite transaction |
| `POST` | `/api/admin/hospitals` | Admin | Add a new hospital |
| `PUT` | `/api/admin/hospitals/{id}` | Admin | Update hospital details |
| `PUT` | `/api/admin/hospitals/{id}/beds` | Admin | Update General, ICU, and Emergency bed counts |
| `DELETE` | `/api/admin/hospitals/{id}` | Admin | Delete hospital record |
