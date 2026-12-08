import { initPageChrome } from "../ui-utils.js";
import {
  validateComplaintId,
  getRoleDashboardPath,
  resolveEffectiveRole,
  escapeHtml,
} from "../validators.js";

initPageChrome("home", ({ user, profile }) => {
  const heroActions = document.getElementById("hero-actions");
  const homeAdminLink = document.getElementById("home-admin-link");
  const homeAdminRestricted = document.getElementById("home-admin-restricted");

  if (!user) {
    homeAdminLink?.classList.add("hidden");
    homeAdminRestricted?.classList.remove("hidden");
    return;
  }

  const role = resolveEffectiveRole(user.uid, profile?.role);
  const canAccessAdminArea = role === "admin" || role === "staff";
  homeAdminLink?.classList.toggle("hidden", !canAccessAdminArea);
  homeAdminRestricted?.classList.toggle("hidden", canAccessAdminArea);

  if (!heroActions) return;

  const dashboardPath = getRoleDashboardPath(role);
  const name = profile?.fullName || user.displayName || "Account";

  heroActions.innerHTML = `
    <a class="btn btn-hero-light btn-lg" href="${dashboardPath}">
      Go to ${role === "citizen" ? "Citizen" : "Operations"} Dashboard (${escapeHtml(name)})
    </a>
    <a class="btn btn-hero-outline btn-lg" href="report-garbage.html">
      Report Garbage
    </a>
    <a class="btn btn-hero-outline btn-lg" href="track-complaint.html">
      Track Complaint
    </a>
  `;
});

const quickTrackForm = document.getElementById("home-quick-track-form");
const quickTrackInput = document.getElementById("quick-track-id");
const quickTrackError = document.getElementById("quick-track-id-error");

quickTrackForm?.addEventListener("submit", (event) => {
  event.preventDefault();
  const value = quickTrackInput.value.trim().toUpperCase();
  const error = validateComplaintId(value);

  if (error) {
    quickTrackInput.classList.add("is-invalid");
    quickTrackError.textContent = error;
    return;
  }

  quickTrackInput.classList.remove("is-invalid");
  quickTrackError.textContent = "";
  window.location.href = `track-complaint.html?id=${encodeURIComponent(value)}`;
});
