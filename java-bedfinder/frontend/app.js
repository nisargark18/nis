// Base URL pointing to the Java HttpServer backend running on port 8080
const API_BASE_URL = "http://localhost:8080/api";

const searchForm = document.getElementById("searchForm");
const cityInput = document.getElementById("cityInput");
const searchBtn = document.getElementById("searchBtn");
const clearBtn = document.getElementById("clearBtn");
const refreshBtn = document.getElementById("refreshBtn");
const validationError = document.getElementById("validationError");
const summaryGrid = document.getElementById("summaryGrid");
const statusMessage = document.getElementById("statusMessage");
const hospitalList = document.getElementById("hospitalList");
const lastUpdatedText = document.getElementById("lastUpdatedText");

let currentCity = "";
let currentCategory = "all";

function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = String(text ?? "");
  return div.innerHTML;
}

function getBedStatus(available, total) {
  if (available <= 0) return { label: "Full", className: "status-full" };
  const ratio = total > 0 ? available / total : 0;
  if (ratio <= 0.25 || available <= 2) return { label: "Limited", className: "status-limited" };
  return { label: "Available", className: "status-available" };
}

function validateCity(value) {
  const cleaned = value.trim().replace(/\s+/g, " ");
  if (cleaned.length === 0) return { valid: true, cleaned: "" };
  if (cleaned.length < 2) {
    return { valid: false, error: "Please enter at least 2 characters for the city name." };
  }
  if (cleaned.length > 60) {
    return { valid: false, error: "City name must be 60 characters or fewer." };
  }
  if (!/^[a-zA-Z\s.\-]+$/.test(cleaned)) {
    return { valid: false, error: "City name should only contain letters, spaces, dots, or hyphens." };
  }
  return { valid: true, cleaned };
}

function formatTime(isoString) {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "Just now";
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

function showValidationError(message) {
  validationError.textContent = message;
  validationError.hidden = false;
}

function clearValidationError() {
  validationError.textContent = "";
  validationError.hidden = true;
}

function renderSummary(summary) {
  summaryGrid.innerHTML = `
    <div class="summary-card">
      <div class="summary-label">Hospitals Listed</div>
      <div class="summary-value">${summary.totalHospitals}</div>
    </div>
    <div class="summary-card">
      <div class="summary-label">General Beds Open</div>
      <div class="summary-value">${summary.generalAvailable}</div>
    </div>
    <div class="summary-card">
      <div class="summary-label">ICU Beds Open</div>
      <div class="summary-value">${summary.icuAvailable}</div>
    </div>
    <div class="summary-card">
      <div class="summary-label">Emergency Beds Open</div>
      <div class="summary-value">${summary.emergencyAvailable}</div>
    </div>
  `;
}

function renderHospitals(hospitals, queryCity) {
  if (!hospitals || hospitals.length === 0) {
    const label = queryCity ? `"${escapeHtml(queryCity)}"` : "this filter";
    hospitalList.innerHTML = `
      <div class="empty-state">
        <h2>No hospitals found</h2>
        <p>No demonstration hospital records matched ${label}. Try searching Bengaluru, Tumakuru, Mysuru, Mangaluru, or Hubballi.</p>
      </div>
    `;
    return;
  }

  hospitalList.innerHTML = hospitals.map((h) => {
    const genStatus = getBedStatus(h.beds.general.available, h.beds.general.total);
    const icuStatus = getBedStatus(h.beds.icu.available, h.beds.icu.total);
    const emStatus = getBedStatus(h.beds.emergency.available, h.beds.emergency.total);

    return `
      <article class="hospital-card">
        <div>
          <div class="hospital-kicker">${escapeHtml(h.hospitalType)} · ${escapeHtml(h.city)}, ${escapeHtml(h.state)}</div>
          <h3 class="hospital-name">${escapeHtml(h.name)}</h3>
        </div>
        <div class="hospital-meta">
          <div>${escapeHtml(h.address)}</div>
          <div>Phone: ${escapeHtml(h.phone)} (demo)</div>
        </div>
        <div class="bed-table">
          <div>
            <div class="bed-item-label">General</div>
            <div class="bed-item-value ${genStatus.className}">${h.beds.general.available}/${h.beds.general.total}</div>
            <div class="bed-item-label">${genStatus.label}</div>
          </div>
          <div>
            <div class="bed-item-label">ICU</div>
            <div class="bed-item-value ${icuStatus.className}">${h.beds.icu.available}/${h.beds.icu.total}</div>
            <div class="bed-item-label">${icuStatus.label}</div>
          </div>
          <div>
            <div class="bed-item-label">Emergency</div>
            <div class="bed-item-value ${emStatus.className}">${h.beds.emergency.available}/${h.beds.emergency.total}</div>
            <div class="bed-item-label">${emStatus.label}</div>
          </div>
        </div>
      </article>
    `;
  }).join("");
}

async function fetchHospitals(city, category) {
  statusMessage.textContent = "Loading demonstration hospital records...";
  searchBtn.disabled = true;

  try {
    const params = new URLSearchParams();
    if (city) params.set("city", city);
    params.set("category", category);

    const response = await fetch(`${API_BASE_URL}/hospitals?${params.toString()}`);
    const data = await response.json();

    if (!response.ok) {
      showValidationError(data.message || "Invalid search input.");
      return;
    }

    clearValidationError();
    renderSummary(data.summary);
    renderHospitals(data.hospitals, city);
    statusMessage.textContent = data.message;
    lastUpdatedText.textContent = `Last updated: ${formatTime(data.lastUpdated)} (Demo Data)`;
  } catch (err) {
    statusMessage.textContent = "";
    summaryGrid.innerHTML = "";
    hospitalList.innerHTML = `
      <div class="empty-state">
        <h2>Unable to connect to Java backend</h2>
        <p>Make sure <code>BedFinderServer</code> is running at <code>http://localhost:8080</code> and try again.</p>
      </div>
    `;
  } finally {
    searchBtn.disabled = false;
  }
}

async function refreshAvailability() {
  refreshBtn.disabled = true;
  refreshBtn.textContent = "Refreshing...";
  try {
    const response = await fetch(`${API_BASE_URL}/hospitals/refresh`, { method: "POST" });
    if (!response.ok) throw new Error("Refresh failed");
    await fetchHospitals(currentCity, currentCategory);
  } catch (err) {
    showValidationError("Could not refresh bed counts. Confirm the Java server is running on port 8080.");
  } finally {
    refreshBtn.disabled = false;
    refreshBtn.textContent = "Refresh Beds";
  }
}

searchForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const check = validateCity(cityInput.value);
  if (!check.valid) {
    showValidationError(check.error);
    return;
  }
  if (!check.cleaned) {
    showValidationError("Please enter a city name such as Bengaluru or Tumakuru, or click All Cities.");
    return;
  }
  currentCity = check.cleaned;
  fetchHospitals(currentCity, currentCategory);
});

clearBtn.addEventListener("click", () => {
  cityInput.value = "";
  currentCity = "";
  clearValidationError();
  fetchHospitals("", currentCategory);
});

refreshBtn.addEventListener("click", refreshAvailability);

document.querySelectorAll(".city-btn").forEach((button) => {
  button.addEventListener("click", () => {
    const city = button.getAttribute("data-city") || "";
    cityInput.value = city;
    currentCity = city;
    clearValidationError();
    fetchHospitals(currentCity, currentCategory);
  });
});

document.querySelectorAll(".tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((t) => t.classList.remove("active"));
    tab.classList.add("active");
    currentCategory = tab.getAttribute("data-category") || "all";
    fetchHospitals(currentCity, currentCategory);
  });
});

// Initial load
fetchHospitals("", "all");
