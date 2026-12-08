import { initPageChrome, getStatusBadgeHtml } from "../ui-utils.js";
import { getCitizenComplaints, computeComplaintStats } from "../db-service.js";
import {
  escapeHtml,
  formatDisplayDate,
  formatRoleLabel,
  resolveEffectiveRole,
} from "../validators.js";

const authGate = document.getElementById("citizen-auth-gate");
const dashboardContent = document.getElementById("citizen-dashboard-content");
const welcomeText = document.getElementById("citizen-welcome-text");
const statusFilter = document.getElementById("citizen-status-filter");
const refreshBtn = document.getElementById("citizen-refresh-btn");
const loadingEl = document.getElementById("citizen-loading");
const emptyEl = document.getElementById("citizen-empty");
const tableWrap = document.getElementById("citizen-table-wrap");
const tbody = document.getElementById("citizen-complaints-tbody");
const errorBox = document.getElementById("citizen-error-box");

let currentUser = null;
let allComplaints = [];

initPageChrome("citizen", async ({ user, profile }) => {
  if (!user) {
    currentUser = null;
    authGate.classList.remove("hidden");
    dashboardContent.classList.add("hidden");
    return;
  }

  currentUser = user;
  authGate.classList.add("hidden");
  dashboardContent.classList.remove("hidden");

  const name = profile?.fullName || user.displayName || user.email;
  const ward = profile?.ward ? ` • ${profile.ward}` : "";
  const roleLabel = formatRoleLabel(resolveEffectiveRole(user.uid, profile?.role));
  welcomeText.textContent = `Signed in as ${name} (${roleLabel}${ward})`;

  await loadComplaints();
});

async function loadComplaints() {
  if (!currentUser) return;
  errorBox.classList.add("hidden");
  loadingEl.classList.remove("hidden");
  emptyEl.classList.add("hidden");
  tableWrap.classList.add("hidden");

  try {
    allComplaints = await getCitizenComplaints(currentUser.uid);
    updateStats(allComplaints);
    renderTable();
  } catch (error) {
    errorBox.textContent = error.message || "Unable to load complaints from Firestore.";
    errorBox.classList.remove("hidden");
  } finally {
    loadingEl.classList.add("hidden");
  }
}

function updateStats(complaints) {
  const stats = computeComplaintStats(complaints);
  document.getElementById("stat-total").textContent = String(stats.total);
  document.getElementById("stat-pending").textContent = String(stats.pending);
  document.getElementById("stat-active").textContent = String(stats.active);
  document.getElementById("stat-completed").textContent = String(stats.completed);
}

function renderTable() {
  const selectedStatus = statusFilter.value;
  const filtered =
    selectedStatus === "ALL"
      ? allComplaints
      : allComplaints.filter((item) => item.status === selectedStatus);

  if (filtered.length === 0) {
    tableWrap.classList.add("hidden");
    emptyEl.classList.remove("hidden");
    return;
  }

  emptyEl.classList.add("hidden");
  tableWrap.classList.remove("hidden");

  tbody.innerHTML = filtered
    .map(
      (item) => `
      <tr>
        <td><span class="mono"><strong>${escapeHtml(item.complaintId)}</strong></span></td>
        <td>
          <div>${escapeHtml(item.category)}</div>
          <small style="color: var(--text-muted);">Severity: ${escapeHtml(item.severity)}</small>
        </td>
        <td>
          <div>${escapeHtml(item.locationText)}</div>
          <small style="color: var(--text-muted);">${escapeHtml(item.ward)}</small>
        </td>
        <td>${escapeHtml(formatDisplayDate(item.reportedDate))}</td>
        <td>${escapeHtml(item.assignedStaffName || "Not assigned yet")}</td>
        <td>${getStatusBadgeHtml(item.status)}</td>
        <td>
          <a class="btn btn-secondary btn-sm" href="track-complaint.html?id=${encodeURIComponent(item.complaintId)}">
            Track Details
          </a>
        </td>
      </tr>
    `
    )
    .join("");
}

statusFilter?.addEventListener("change", renderTable);
refreshBtn?.addEventListener("click", loadComplaints);
