// Same-origin Fetch API client served directly by Java MainServer (no CORS needed)
let adminToken = "";

const esc = (v) => {
  const d = document.createElement("div");
  d.textContent = String(v ?? "");
  return d.innerHTML;
};

async function loadHospitals(city = "") {
  const listEl = document.getElementById("hospitalList");
  const errEl = document.getElementById("searchError");
  errEl.hidden = true;

  try {
    const query = city ? `?city=${encodeURIComponent(city)}` : "";
    const res = await fetch(`/api/hospitals${query}`);
    const data = await res.json();
    if (!res.ok) {
      errEl.textContent = data.message || "Invalid city name.";
      errEl.hidden = false;
      return;
    }
    if (!data.hospitals.length) {
      listEl.innerHTML = `<div class="card"><strong>No hospitals found</strong><p>${esc(data.message)}</p></div>`;
      return;
    }
    listEl.innerHTML = data.hospitals.map((h) => `
      <article class="card">
        <div><small>${esc(h.hospitalType)} · ${esc(h.city)}</small></div>
        <h3>${esc(h.name)}</h3>
        <p>${esc(h.address)}<br/>Phone: ${esc(h.phone)} (demo)</p>
        <p><strong>General:</strong> ${h.beds.general.available}/${h.beds.general.total} ·
           <strong>ICU:</strong> ${h.beds.icu.available}/${h.beds.icu.total} ·
           <strong>Emergency:</strong> ${h.beds.emergency.available}/${h.beds.emergency.total}</p>
        <button class="btn btn-primary" onclick="openBooking('${esc(h.id)}', '${esc(h.name)}')">Request Bed</button>
      </article>
    `).join("");
  } catch {
    errEl.textContent = "Could not reach the BedFinder Java server.";
    errEl.hidden = false;
  }
}

window.openBooking = (id, name) => {
  document.getElementById("bookingHospitalId").value = id;
  document.getElementById("bookingHospitalTitle").textContent = `Request Bed — ${name}`;
  document.getElementById("bookingDialog").showModal();
};

document.getElementById("cancelBookingBtn").addEventListener("click", () => {
  document.getElementById("bookingDialog").close();
});

document.getElementById("searchForm").addEventListener("submit", (e) => {
  e.preventDefault();
  loadHospitals(document.getElementById("cityInput").value.trim());
});

document.getElementById("allCitiesBtn").addEventListener("click", () => {
  document.getElementById("cityInput").value = "";
  loadHospitals("");
});

document.getElementById("refreshBtn").addEventListener("click", async () => {
  await fetch("/api/hospitals/refresh", { method: "POST" });
  loadHospitals(document.getElementById("cityInput").value.trim());
});

document.getElementById("bookingForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const payload = {
    hospitalId: document.getElementById("bookingHospitalId").value,
    patientName: document.getElementById("patientName").value.trim(),
    age: Number(document.getElementById("patientAge").value),
    contactNumber: document.getElementById("contactNumber").value.trim(),
    bedCategory: document.getElementById("bedCategory").value,
    bedsRequested: Number(document.getElementById("bedsRequested").value),
    notes: document.getElementById("bookingNotes").value.trim(),
  };
  const res = await fetch("/api/bookings", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  document.getElementById("bookingDialog").close();
  const box = document.getElementById("trackResult");
  box.hidden = false;
  box.innerHTML = res.ok
    ? `<strong>Request Submitted!</strong> ID: <code>${esc(data.booking.requestId)}</code> · Status: <strong>${esc(data.booking.status)}</strong>`
    : `<span class="error-text">${esc(data.message)}</span>`;
});

document.getElementById("trackForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const id = document.getElementById("requestIdInput").value.trim();
  const res = await fetch(`/api/bookings/${encodeURIComponent(id)}`);
  const data = await res.json();
  const box = document.getElementById("trackResult");
  box.hidden = false;
  box.innerHTML = res.ok
    ? `<strong>${esc(data.booking.requestId)}</strong> — ${esc(data.booking.hospitalName)} (${esc(data.booking.bedCategory)}) · Status: <strong>${esc(data.booking.status)}</strong>`
    : `<span class="error-text">${esc(data.message)}</span>`;
});

document.getElementById("adminLoginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const res = await fetch("/api/admin/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password: document.getElementById("adminPassword").value }),
  });
  const data = await res.json();
  const box = document.getElementById("adminBookings");
  box.hidden = false;
  if (!res.ok) {
    box.innerHTML = `<span class="error-text">${esc(data.message)}</span>`;
    return;
  }
  adminToken = data.token;
  const listRes = await fetch("/api/admin/bookings", {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  const listData = await listRes.json();
  box.innerHTML = listData.bookings.length
    ? listData.bookings.map((b) => `<div><strong>${esc(b.requestId)}</strong> · ${esc(b.patientName)} · ${esc(b.status)}</div>`).join("")
    : "No bed requests submitted yet.";
});

loadHospitals("");
