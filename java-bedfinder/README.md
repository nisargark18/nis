# BedFinder — Hospital Bed Availability Finder (Java + Maven + HTML/CSS/JS)

> **Demonstration Data Notice:** All hospital bed counts and phone numbers in this project are sample demonstration data intended for learning and testing. Do **not** rely on them as real-time medical availability.

## 1. Project Folder Structure

```text
java-bedfinder/
├── pom.xml
├── README.md
├── src/
│   └── main/
│       └── java/
│           └── com/
│               └── bedfinder/
│                   ├── BedFinderServer.java
│                   ├── handler/
│                   │   └── HospitalHandler.java
│                   ├── model/
│                   │   └── Hospital.java
│                   └── repository/
│                       └── HospitalRepository.java
└── frontend/
    ├── index.html
    ├── styles.css
    └── app.js
```

## 2. Where to Create Each File in IntelliJ IDEA

1. Open IntelliJ IDEA and click **Open**, then select the `java-bedfinder` folder (or create a new **Maven** project with JDK 17).
2. Right-click `pom.xml` → **Maven** → **Reload Project** so IntelliJ downloads `gson-2.11.0.jar`.
3. Confirm your Java files sit under `src/main/java/com/bedfinder/`:
   - `BedFinderServer.java` in package `com.bedfinder`
   - `Hospital.java` in package `com.bedfinder.model`
   - `HospitalRepository.java` in package `com.bedfinder.repository`
   - `HospitalHandler.java` in package `com.bedfinder.handler`
4. Keep `index.html`, `styles.css`, and `app.js` inside the separate `frontend/` folder.

## 3. REST API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/health` | Checks whether the Java server is running and reports data mode (`demonstration`). |
| `GET` | `/api/cities` | Returns all cities with hospital counts and open bed totals. |
| `GET` | `/api/hospitals?city=Bengaluru&category=all` | Searches hospitals strictly by city (`Bengaluru`, `Tumakuru`, `Mysuru`, `Mangaluru`, `Hubballi`) and optional category (`all`, `general`, `icu`, `emergency`). |
| `POST` | `/api/hospitals/refresh` | Simulates updated demonstration bed availability counts across all hospitals. |

## 4. How to Run the Project

### Step A — Start the Java Backend
- **In IntelliJ IDEA:** Open `BedFinderServer.java` and click the green **Run** triangle next to `main(String[] args)`.
- **Or in Terminal (inside `java-bedfinder/`):**
  ```bash
  mvn compile exec:java
  ```
You should see `BedFinder Java Backend is running!` on `http://localhost:8080`.

### Step B — Open the Frontend
- In IntelliJ IDEA, right-click `frontend/index.html` → **Open In** → **Browser** (or serve `frontend/` with Python: `python3 -m http.server 5500` and open `http://localhost:5500`).

## 5. Testing Steps & Expected Outputs

| Test | Input / Action | Expected Output |
|------|----------------|-----------------|
| Health check | Open `http://localhost:8080/api/health` | HTTP `200` JSON with `"status": "ok"` |
| Bengaluru search | Type `Bengaluru` and click **Search** | Displays 5 Bengaluru hospitals only |
| Tumakuru search | Type `Tumakuru` and click **Search** | Displays 4 Tumakuru hospitals only |
| Alias search | Type `Bangalore` or `Tumkur` | Maps cleanly to Bengaluru / Tumakuru records |
| Unknown city | Type `Atlantis` and click **Search** | Clear `"No hospitals found"` message (no unrelated results) |
| Invalid input | Type `A` or `123$` | HTTP `400` / inline validation error |
| Bed category filter | Click **ICU** or **Emergency** | Shows only hospitals with open beds in that category |
| Refresh beds | Click **Refresh Beds** | Sends `POST /api/hospitals/refresh` and updates bed numbers + timestamp |

## 6. Ideas for Future Improvements

1. Connect `HospitalRepository` to **PostgreSQL** or **MySQL** using JDBC or Hibernate/JPA.
2. Add an **Admin Portal** with login so hospitals can update real bed counts securely.
3. Add **Google Maps / OpenStreetMap** directions and distance sorting.
4. Add pagination, sorting by ICU availability, and automated **JUnit 5** tests.
5. Deploy the backend as a JAR on Render, Railway, or AWS Elastic Beanstalk with HTTPS.
