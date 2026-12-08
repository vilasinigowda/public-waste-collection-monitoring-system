import {
  initPageChrome,
  setFieldError,
  getStatusBadgeHtml,
  buildOpenStreetMapUrl,
} from "../ui-utils.js";
import { getComplaintById, getCitizenComplaints } from "../db-service.js";
import {
  COMPLAINT_STATUSES,
  validateComplaintId,
  formatDisplayDate,
  escapeHtml,
} from "../validators.js";

const searchForm = document.getElementById("track-search-form");
const idInput = document.getElementById("track-id-input");
const authHint = document.getElementById("track-auth-hint");
const recentSection = document.getElementById("my-recent-complaints");
const recentChips = document.getElementById("my-recent-chips");
const loadingEl = document.getElementById("track-loading");
const errorEl = document.getElementById("track-error");
const resultEl = document.getElementById("track-result");

let activeUser = null;
let pendingQueryId = new URLSearchParams(window.location.search).get("id")?.trim().toUpperCase() || "";

if (pendingQueryId) {
  idInput.value = pendingQueryId;
}

initPageChrome("track", async ({ user }) => {
  activeUser = user;
  if (!user) {
    authHint.classList.remove("hidden");
    recentSection.classList.add("hidden");
    return;
  }

  authHint.classList.add("hidden");
  await loadMyRecentComplaints(user.uid);

  if (pendingQueryId) {
    const idToLoad = pendingQueryId;
    pendingQueryId = "";
    await lookupComplaint(idToLoad);
  }
});

async function loadMyRecentComplaints(uid) {
  try {
    const list = await getCitizenComplaints(uid);
    if (!list.length) {
      recentSection.classList.add("hidden");
      return;
    }

    recentSection.classList.remove("hidden");
    recentChips.innerHTML = list
      .slice(0, 6)
      .map(
        (item) => `
        <button type="button" class="btn btn-secondary btn-sm recent-id-chip" data-id="${escapeHtml(item.complaintId)}">
          <span class="mono">${escapeHtml(item.complaintId)}</span> • ${escapeHtml(item.status)}
        </button>
      `
      )
      .join("");

    recentChips.querySelectorAll(".recent-id-chip").forEach((btn) => {
      btn.addEventListener("click", () => {
        const chosen = btn.dataset.id;
        idInput.value = chosen;
        lookupComplaint(chosen);
      });
    });
  } catch {
    recentSection.classList.add("hidden");
  }
}

async function lookupComplaint(rawId) {
  const cleanId = String(rawId || "").trim().toUpperCase();
  const validationErr = validateComplaintId(cleanId);
  if (validationErr) {
    setFieldError("track-id-input", validationErr);
    return;
  }
  setFieldError("track-id-input", "");

  if (!activeUser) {
    errorEl.textContent = "Please sign in first to retrieve complaint records from Firestore.";
    errorEl.classList.remove("hidden");
    resultEl.classList.add("hidden");
    return;
  }

  errorEl.classList.add("hidden");
  resultEl.classList.add("hidden");
  loadingEl.classList.remove("hidden");

  try {
    const complaint = await getComplaintById(cleanId);
    if (!complaint) {
      errorEl.textContent = `No complaint found with ID "${cleanId}". Check the ID and try again.`;
      errorEl.classList.remove("hidden");
      return;
    }

    renderComplaintResult(complaint);
  } catch (error) {
    errorEl.textContent = error.message || "Unable to fetch complaint details.";
    errorEl.classList.remove("hidden");
  } finally {
    loadingEl.classList.add("hidden");
  }
}

function renderComplaintResult(data) {
  document.getElementById("res-complaint-id").textContent = data.complaintId;
  document.getElementById("res-status-badge").innerHTML = getStatusBadgeHtml(data.status);
  document.getElementById("res-category").textContent = data.category || "—";
  document.getElementById("res-severity").textContent = data.severity || "—";
  document.getElementById("res-date").textContent = formatDisplayDate(data.reportedDate);
  document.getElementById("res-citizen").textContent = data.citizenName || "Citizen";
  document.getElementById("res-description").textContent = data.description || "—";
  document.getElementById("res-ward").textContent = data.ward || "—";
  document.getElementById("res-location").textContent = data.locationText || "—";
  document.getElementById("res-staff").textContent = data.assignedStaffName || "Awaiting Admin Assignment";
  document.getElementById("res-notes").textContent =
    data.resolutionNotes || "No resolution notes added yet.";

  const coordsEl = document.getElementById("res-coords");
  const mapWrap = document.getElementById("res-map-link-wrap");
  if (typeof data.latitude === "number" && typeof data.longitude === "number") {
    coordsEl.textContent = `${data.latitude}, ${data.longitude}`;
    const mapUrl = buildOpenStreetMapUrl(data.latitude, data.longitude);
    mapWrap.innerHTML = ` • <a href="${mapUrl}" target="_blank" rel="noopener noreferrer">Open Map</a>`;
  } else {
    coordsEl.textContent = "—";
    mapWrap.innerHTML = "";
  }

  // Render 4-step status progress bar
  const currentIdx = COMPLAINT_STATUSES.indexOf(data.status);
  const stepper = document.getElementById("res-stepper");
  stepper.innerHTML = COMPLAINT_STATUSES.map((step, idx) => {
    const stateClass = idx < currentIdx ? "done" : idx === currentIdx ? "current" : "";
    return `
      <div class="step-node ${stateClass}">
        <div class="step-dot">${idx <= currentIdx ? "✓" : idx + 1}</div>
        <div class="step-label">${escapeHtml(step)}</div>
      </div>
    `;
  }).join("");

  // Photos
  const beforeEl = document.getElementById("res-before-photo");
  beforeEl.innerHTML = data.beforeImageData
    ? `<img src="${data.beforeImageData}" alt="Reported garbage site photo" />`
    : `<div class="photo-placeholder">No site photo attached.</div>`;

  const proofEl = document.getElementById("res-proof-photo");
  proofEl.innerHTML = data.proofImageData
    ? `<img src="${data.proofImageData}" alt="Cleaning proof photo after cleanup" />`
    : `<div class="photo-placeholder">Cleaning proof photo will appear here once staff/admin uploads completion proof.</div>`;

  resultEl.classList.remove("hidden");
}

searchForm?.addEventListener("submit", (event) => {
  event.preventDefault();
  lookupComplaint(idInput.value);
});
