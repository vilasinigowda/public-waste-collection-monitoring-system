import {
  initPageChrome,
  showToast,
  setFieldError,
  clearErrors,
  compressImageToDataUrl,
  captureCurrentGps,
  buildOpenStreetMapUrl,
} from "../ui-utils.js";
import { createComplaint } from "../db-service.js";
import { validateReportForm, escapeHtml } from "../validators.js";

const authGate = document.getElementById("report-auth-gate");
const reportContent = document.getElementById("report-content");
const reportForm = document.getElementById("report-form");
const dateInput = document.getElementById("rep-date");
const wardInput = document.getElementById("rep-ward");
const latInput = document.getElementById("rep-lat");
const lngInput = document.getElementById("rep-lng");
const gpsBtn = document.getElementById("capture-gps-btn");
const gpsStatusText = document.getElementById("gps-status-text");
const descInput = document.getElementById("rep-description");
const descCount = document.getElementById("rep-desc-count");
const imageInput = document.getElementById("rep-image");
const previewWrap = document.getElementById("rep-image-preview-wrap");
const previewImg = document.getElementById("rep-image-preview");
const imageMeta = document.getElementById("rep-image-meta");
const successBanner = document.getElementById("report-success-banner");
const errorBanner = document.getElementById("report-error-banner");

let currentUser = null;
let currentProfile = null;
let compressedImageData = "";

function getTodayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

dateInput.value = getTodayIso();
dateInput.max = getTodayIso();

initPageChrome("report", ({ user, profile }) => {
  if (!user) {
    currentUser = null;
    currentProfile = null;
    authGate.classList.remove("hidden");
    reportContent.classList.add("hidden");
    return;
  }

  currentUser = user;
  currentProfile = profile;
  authGate.classList.add("hidden");
  reportContent.classList.remove("hidden");

  if (!wardInput.value && profile?.ward) {
    wardInput.value = profile.ward;
  }
});

descInput?.addEventListener("input", () => {
  descCount.textContent = `${descInput.value.length} / 1000`;
});

function updateGpsPreviewLink() {
  const lat = Number(latInput.value);
  const lng = Number(lngInput.value);
  if (latInput.value && lngInput.value && !Number.isNaN(lat) && !Number.isNaN(lng)) {
    const mapUrl = buildOpenStreetMapUrl(lat, lng);
    gpsStatusText.innerHTML = `Coordinates set: <strong>${lat}, ${lng}</strong> • <a href="${mapUrl}" target="_blank" rel="noopener noreferrer">Preview on OpenStreetMap</a>`;
  } else {
    gpsStatusText.textContent = "";
  }
}

latInput?.addEventListener("input", updateGpsPreviewLink);
lngInput?.addEventListener("input", updateGpsPreviewLink);

gpsBtn?.addEventListener("click", async () => {
  setFieldError("rep-gps", "");
  gpsBtn.disabled = true;
  gpsBtn.textContent = "Locating...";

  try {
    const coords = await captureCurrentGps();
    latInput.value = coords.latitude;
    lngInput.value = coords.longitude;
    const mapUrl = buildOpenStreetMapUrl(coords.latitude, coords.longitude);
    gpsStatusText.innerHTML = `GPS locked (±${coords.accuracy}m): <strong>${coords.latitude}, ${coords.longitude}</strong> • <a href="${mapUrl}" target="_blank" rel="noopener noreferrer">Preview on OpenStreetMap</a>`;
    showToast("GPS coordinates captured.");
  } catch (error) {
    setFieldError("rep-gps", error.message);
  } finally {
    gpsBtn.disabled = false;
    gpsBtn.textContent = "Capture Current GPS";
  }
});

imageInput?.addEventListener("change", async () => {
  setFieldError("rep-image", "");
  compressedImageData = "";
  previewWrap.classList.add("hidden");
  imageMeta.textContent = "";

  const file = imageInput.files?.[0];
  if (!file) return;

  try {
    imageMeta.textContent = "Compressing image...";
    compressedImageData = await compressImageToDataUrl(file);
    previewImg.src = compressedImageData;
    previewWrap.classList.remove("hidden");
    const approxKb = Math.round((compressedImageData.length * 3) / 4 / 1024);
    imageMeta.textContent = `Ready for upload (~${approxKb} KB compressed JPEG)`;
  } catch (error) {
    setFieldError("rep-image", error.message);
    imageMeta.textContent = "";
  }
});

reportForm?.addEventListener("reset", () => {
  compressedImageData = "";
  previewWrap.classList.add("hidden");
  imageMeta.textContent = "";
  gpsStatusText.textContent = "";
  descCount.textContent = "0 / 1000";
  clearErrors([
    "rep-category",
    "rep-severity",
    "rep-date",
    "rep-ward",
    "rep-location",
    "rep-gps",
    "rep-description",
    "rep-image",
  ]);
  window.setTimeout(() => {
    dateInput.value = getTodayIso();
  }, 0);
});

reportForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!currentUser) return;

  successBanner.classList.add("hidden");
  errorBanner.classList.add("hidden");
  clearErrors([
    "rep-category",
    "rep-severity",
    "rep-date",
    "rep-ward",
    "rep-location",
    "rep-gps",
    "rep-description",
    "rep-image",
  ]);

  const payload = {
    category: document.getElementById("rep-category").value,
    severity: document.getElementById("rep-severity").value,
    reportedDate: dateInput.value,
    ward: wardInput.value,
    locationText: document.getElementById("rep-location").value,
    latitude: latInput.value,
    longitude: lngInput.value,
    description: descInput.value,
    beforeImageData: compressedImageData,
  };

  const validation = validateReportForm(payload, getTodayIso());
  if (!validation.valid) {
    setFieldError("rep-category", validation.errors.category);
    setFieldError("rep-severity", validation.errors.severity);
    setFieldError("rep-date", validation.errors.reportedDate);
    setFieldError("rep-ward", validation.errors.ward);
    setFieldError("rep-location", validation.errors.locationText);
    setFieldError("rep-gps", validation.errors.gps);
    setFieldError("rep-description", validation.errors.description);
    setFieldError("rep-image", validation.errors.image);
    showToast("Please fix the highlighted form errors.", "error");
    return;
  }

  const submitBtn = document.getElementById("rep-submit-btn");
  submitBtn.disabled = true;
  submitBtn.textContent = "Submitting to Firestore...";

  try {
    const created = await createComplaint({
      ...payload,
      citizenUid: currentUser.uid,
      citizenName: currentProfile?.fullName || currentUser.displayName || "Citizen",
    });

    successBanner.innerHTML = `
      <div>
        <strong>Complaint Submitted Successfully!</strong> Your Complaint ID is
        <span class="mono"><strong>${escapeHtml(created.complaintId)}</strong></span>.
        <div style="margin-top: 0.6rem; display: flex; gap: 0.65rem; flex-wrap: wrap;">
          <a class="btn btn-primary btn-sm" href="track-complaint.html?id=${encodeURIComponent(created.complaintId)}">
            Track This Complaint
          </a>
          <a class="btn btn-secondary btn-sm" href="citizen-dashboard.html">
            Go to Citizen Dashboard
          </a>
        </div>
      </div>
    `;
    successBanner.classList.remove("hidden");
    showToast(`Report saved (${created.complaintId}).`);
    reportForm.reset();
    window.scrollTo({ top: 0, behavior: "smooth" });
  } catch (error) {
    errorBanner.textContent = error.message || "Failed to save complaint to Firestore.";
    errorBanner.classList.remove("hidden");
    showToast("Submission failed.", "error");
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = "Submit Garbage Complaint";
  }
});
