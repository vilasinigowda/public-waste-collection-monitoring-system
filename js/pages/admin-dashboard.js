import {
  initPageChrome,
  showToast,
  setFieldError,
  getStatusBadgeHtml,
  compressImageToDataUrl,
  buildOpenStreetMapUrl,
} from "../ui-utils.js";
import {
  getAllComplaints,
  getAssignedComplaints,
  getCleaningStaffList,
  assignStaffToComplaint,
  updateComplaintWork,
  computeComplaintStats,
} from "../db-service.js";
import {
  escapeHtml,
  formatDisplayDate,
  getNextAllowedStatuses,
  isValidStatusTransition,
  resolveEffectiveRole,
} from "../validators.js";

const authGate = document.getElementById("admin-auth-gate");
const roleGate = document.getElementById("admin-role-gate");
const adminContent = document.getElementById("admin-content");
const pageTitle = document.getElementById("admin-page-title");
const welcomeSubtitle = document.getElementById("admin-welcome-subtitle");
const staffBanner = document.getElementById("adm-staff-banner");
const searchInput = document.getElementById("adm-search-input");
const statusFilter = document.getElementById("adm-status-filter");
const refreshBtn = document.getElementById("admin-refresh-btn");
const viewAllBtn = document.getElementById("view-all-btn");
const viewCompletedBtn = document.getElementById("view-completed-btn");
const loadingEl = document.getElementById("adm-loading");
const emptyEl = document.getElementById("adm-empty");
const tableWrap = document.getElementById("adm-table-wrap");
const tbody = document.getElementById("adm-complaints-tbody");
const completedMonitor = document.getElementById("adm-completed-monitor");
const completedGrid = document.getElementById("adm-completed-grid");
const errorBox = document.getElementById("adm-error-box");

// Modal elements
const modalBackdrop = document.getElementById("manage-modal-backdrop");
const modalTitle = document.getElementById("manage-modal-title");
const modalSummary = document.getElementById("modal-summary-card");
const modalErrorAlert = document.getElementById("modal-error-alert");
const assignGroup = document.getElementById("modal-assign-group");
const staffSelect = document.getElementById("modal-staff-select");
const statusSelect = document.getElementById("modal-status-select");
const notesInput = document.getElementById("modal-notes");
const proofInput = document.getElementById("modal-proof-input");
const proofPreviewWrap = document.getElementById("modal-proof-preview-wrap");
const proofPreviewImg = document.getElementById("modal-proof-preview");
const proofMeta = document.getElementById("modal-proof-meta");
const manageForm = document.getElementById("manage-complaint-form");

let currentUser = null;
let currentRole = "citizen";
let allComplaints = [];
let staffDirectory = [];
let viewMode = "table"; // 'table' | 'completed'
let activeComplaint = null;
let pendingProofData = "";

initPageChrome("admin", async ({ user, profile, configured }) => {
  if (!configured) {
    authGate.classList.remove("hidden");
    roleGate.classList.add("hidden");
    adminContent.classList.add("hidden");
    return;
  }

  if (!user) {
    currentUser = null;
    window.location.replace("auth.html?mode=login");
    return;
  }

  currentUser = user;
  currentRole = resolveEffectiveRole(user.uid, profile?.role);

  if (currentRole !== "admin" && currentRole !== "staff") {
    authGate.classList.add("hidden");
    roleGate.classList.remove("hidden");
    adminContent.classList.add("hidden");
    showToast("Access denied. Redirecting to Citizen Dashboard.", "error");
    window.location.replace("citizen-dashboard.html");
    return;
  }

  authGate.classList.add("hidden");
  roleGate.classList.add("hidden");
  adminContent.classList.remove("hidden");

  const name = profile?.fullName || user.displayName || user.email;
  if (currentRole === "staff") {
    pageTitle.textContent = "Cleaning Staff Operations";
    welcomeSubtitle.textContent = `Signed in as ${name} (Cleaning Staff) • Update assigned tasks and upload cleanup proof photos.`;
  } else {
    pageTitle.textContent = "Admin Operations Dashboard";
    welcomeSubtitle.textContent = `Signed in as ${name} (Admin) • Assign cleaning staff, update statuses, and monitor completed work.`;
  }

  await loadDashboardData();
});

async function loadDashboardData() {
  if (!currentUser) return;
  errorBox.classList.add("hidden");
  loadingEl.classList.remove("hidden");
  emptyEl.classList.add("hidden");
  tableWrap.classList.add("hidden");
  completedMonitor.classList.add("hidden");

  try {
    if (currentRole === "admin") {
      const [complaints, staff] = await Promise.all([
        getAllComplaints(),
        getCleaningStaffList(),
      ]);
      allComplaints = complaints;
      staffDirectory = staff;
      staffBanner.textContent =
        staff.length > 0
          ? `Registered Cleaning Staff available for assignment: ${staff.length}`
          : "No Cleaning Staff accounts registered yet. Register a Cleaning Staff user on the Login/Register page to assign tasks.";
    } else {
      allComplaints = await getAssignedComplaints(currentUser.uid);
      staffDirectory = [];
      staffBanner.textContent = `Showing complaints assigned to your Cleaning Staff account (${allComplaints.length}).`;
    }

    updateStats(allComplaints);
    renderCurrentView();
  } catch (error) {
    errorBox.textContent = error.message || "Unable to load complaints from Firestore.";
    errorBox.classList.remove("hidden");
  } finally {
    loadingEl.classList.add("hidden");
  }
}

function updateStats(complaints) {
  const stats = computeComplaintStats(complaints);
  document.getElementById("adm-stat-total").textContent = String(stats.total);
  document.getElementById("adm-stat-pending").textContent = String(stats.pending);
  document.getElementById("adm-stat-active").textContent = String(stats.active);
  document.getElementById("adm-stat-completed").textContent = String(stats.completed);
}

function getFilteredComplaints() {
  const term = searchInput.value.trim().toLowerCase();
  const statusVal = statusFilter.value;

  return allComplaints.filter((item) => {
    if (viewMode === "completed" && item.status !== "Completed") return false;
    if (viewMode === "table" && statusVal !== "ALL" && item.status !== statusVal) return false;

    if (!term) return true;
    const haystack = [
      item.complaintId,
      item.category,
      item.ward,
      item.locationText,
      item.citizenName,
      item.assignedStaffName,
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(term);
  });
}

function renderCurrentView() {
  const filtered = getFilteredComplaints();

  viewAllBtn.className = `btn btn-sm ${viewMode === "table" ? "btn-primary" : "btn-secondary"}`;
  viewCompletedBtn.className = `btn btn-sm ${viewMode === "completed" ? "btn-primary" : "btn-secondary"}`;

  if (filtered.length === 0) {
    tableWrap.classList.add("hidden");
    completedMonitor.classList.add("hidden");
    emptyEl.classList.remove("hidden");
    return;
  }

  emptyEl.classList.add("hidden");

  if (viewMode === "completed") {
    tableWrap.classList.add("hidden");
    completedMonitor.classList.remove("hidden");
    renderCompletedMonitor(filtered);
  } else {
    completedMonitor.classList.add("hidden");
    tableWrap.classList.remove("hidden");
    renderOperationsTable(filtered);
  }
}

function renderOperationsTable(items) {
  tbody.innerHTML = items
    .map(
      (item) => `
      <tr>
        <td>
          <span class="mono"><strong>${escapeHtml(item.complaintId)}</strong></span>
          <div style="font-size: 0.8rem; color: var(--text-muted);">${escapeHtml(item.citizenName || "Citizen")}</div>
        </td>
        <td>
          <div>${escapeHtml(item.category)}</div>
          <small style="color: var(--text-muted);">Severity: ${escapeHtml(item.severity)}</small>
        </td>
        <td>
          <div>${escapeHtml(item.locationText)}</div>
          <small style="color: var(--text-muted);">${escapeHtml(item.ward)}</small>
        </td>
        <td>${escapeHtml(formatDisplayDate(item.reportedDate))}</td>
        <td>${escapeHtml(item.assignedStaffName || "Unassigned")}</td>
        <td>${getStatusBadgeHtml(item.status)}</td>
        <td>
          <div style="display: flex; gap: 0.45rem; flex-wrap: wrap;">
            <button type="button" class="btn btn-primary btn-sm manage-btn" data-id="${escapeHtml(item.complaintId)}">
              ${currentRole === "admin" ? "Assign / Update" : "Update Work"}
            </button>
            <a class="btn btn-secondary btn-sm" href="track-complaint.html?id=${encodeURIComponent(item.complaintId)}">
              View
            </a>
          </div>
        </td>
      </tr>
    `
    )
    .join("");

  tbody.querySelectorAll(".manage-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = allComplaints.find((c) => c.complaintId === btn.dataset.id);
      if (target) openManageModal(target);
    });
  });
}

function renderCompletedMonitor(items) {
  completedGrid.innerHTML = items
    .map((item) => {
      const mapUrl = buildOpenStreetMapUrl(item.latitude, item.longitude);
      return `
        <article class="card">
          <div class="section-header" style="margin-bottom: 0.85rem;">
            <div>
              <span class="mono"><strong>${escapeHtml(item.complaintId)}</strong></span>
              <div style="font-size: 0.85rem; color: var(--text-muted);">
                ${escapeHtml(item.ward)} • Cleaned by ${escapeHtml(item.assignedStaffName || "Staff")}
              </div>
            </div>
            ${getStatusBadgeHtml(item.status)}
          </div>
          <p style="margin-bottom: 0.65rem;">
            <strong>Location:</strong> ${escapeHtml(item.locationText)}
            (<a href="${mapUrl}" target="_blank" rel="noopener noreferrer">Map</a>)
          </p>
          <p style="margin-bottom: 0.85rem;">
            <strong>Notes:</strong> ${escapeHtml(item.resolutionNotes || "Cleanup completed.")}
          </p>
          <div class="photo-compare">
            <div class="photo-card">
              <div class="photo-card-head">Before</div>
              <div class="photo-card-body">
                ${
                  item.beforeImageData
                    ? `<img src="${item.beforeImageData}" alt="Before cleanup" style="height: 160px;" />`
                    : `<div class="photo-placeholder" style="height: 160px;">No photo</div>`
                }
              </div>
            </div>
            <div class="photo-card">
              <div class="photo-card-head">After (Proof)</div>
              <div class="photo-card-body">
                ${
                  item.proofImageData
                    ? `<img src="${item.proofImageData}" alt="Cleaning proof" style="height: 160px;" />`
                    : `<div class="photo-placeholder" style="height: 160px;">No proof photo</div>`
                }
              </div>
            </div>
          </div>
        </article>
      `;
    })
    .join("");
}

function openManageModal(complaint) {
  activeComplaint = complaint;
  pendingProofData = complaint.proofImageData || "";
  modalErrorAlert.classList.add("hidden");
  setFieldError("modal-status-select", "");
  setFieldError("modal-notes", "");
  setFieldError("modal-proof", "");

  modalTitle.textContent = `Manage ${complaint.complaintId}`;

  const mapUrl = buildOpenStreetMapUrl(complaint.latitude, complaint.longitude);
  modalSummary.innerHTML = `
    <div style="display: flex; justify-content: space-between; gap: 0.75rem; flex-wrap: wrap;">
      <div>
        <strong>${escapeHtml(complaint.category)}</strong> (${escapeHtml(complaint.severity)})
        <div style="font-size: 0.86rem; color: var(--text-secondary); margin-top: 0.2rem;">
          ${escapeHtml(complaint.locationText)} • ${escapeHtml(complaint.ward)}
          • <a href="${mapUrl}" target="_blank" rel="noopener noreferrer">Open GPS Map</a>
        </div>
      </div>
      ${getStatusBadgeHtml(complaint.status)}
    </div>
    <p style="margin-top: 0.6rem; font-size: 0.88rem;">${escapeHtml(complaint.description)}</p>
  `;

  // Admin staff assignment dropdown
  if (currentRole === "admin") {
    assignGroup.classList.remove("hidden");
    staffSelect.innerHTML =
      `<option value="">-- Select registered cleaning staff --</option>` +
      staffDirectory
        .map(
          (s) =>
            `<option value="${escapeHtml(s.uid)}" ${
              s.uid === complaint.assignedStaffUid ? "selected" : ""
            }>${escapeHtml(s.fullName)} (${escapeHtml(s.ward || "General")})</option>`
        )
        .join("");
  } else {
    assignGroup.classList.add("hidden");
  }

  // Allowed status transitions
  const allowedStatuses = getNextAllowedStatuses(complaint.status, currentRole);
  statusSelect.innerHTML = allowedStatuses
    .map(
      (st) =>
        `<option value="${escapeHtml(st)}" ${st === complaint.status ? "selected" : ""}>${escapeHtml(st)}</option>`
    )
    .join("");

  notesInput.value = complaint.resolutionNotes || "";
  proofInput.value = "";

  if (pendingProofData) {
    proofPreviewImg.src = pendingProofData;
    proofPreviewWrap.classList.remove("hidden");
    proofMeta.textContent = "Existing cleaning proof photo attached (upload a new file to replace).";
  } else {
    proofPreviewWrap.classList.add("hidden");
    proofMeta.textContent = "";
  }

  modalBackdrop.classList.add("open");
}

function closeManageModal() {
  modalBackdrop.classList.remove("open");
  activeComplaint = null;
}

document.getElementById("modal-close-btn")?.addEventListener("click", closeManageModal);
document.getElementById("modal-cancel-btn")?.addEventListener("click", closeManageModal);
modalBackdrop?.addEventListener("click", (event) => {
  if (event.target === modalBackdrop) closeManageModal();
});

proofInput?.addEventListener("change", async () => {
  setFieldError("modal-proof", "");
  const file = proofInput.files?.[0];
  if (!file) return;

  try {
    proofMeta.textContent = "Compressing cleaning proof photo...";
    pendingProofData = await compressImageToDataUrl(file);
    proofPreviewImg.src = pendingProofData;
    proofPreviewWrap.classList.remove("hidden");
    const kb = Math.round((pendingProofData.length * 3) / 4 / 1024);
    proofMeta.textContent = `Proof photo ready (~${kb} KB compressed JPEG)`;
  } catch (error) {
    setFieldError("modal-proof", error.message);
    proofMeta.textContent = "";
  }
});

manageForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!activeComplaint) return;

  modalErrorAlert.classList.add("hidden");
  setFieldError("modal-status-select", "");
  setFieldError("modal-notes", "");
  setFieldError("modal-proof", "");

  let targetStatus = statusSelect.value;
  const notes = notesInput.value.trim();
  const chosenStaffUid = staffSelect.value;

  if (notes.length > 1000) {
    setFieldError("modal-notes", "Resolution notes cannot exceed 1000 characters.");
    return;
  }

  if (targetStatus === "Completed" && !pendingProofData) {
    setFieldError(
      "modal-proof",
      "Upload a cleaning proof photo before marking the complaint as Completed."
    );
    return;
  }

  if (!isValidStatusTransition(activeComplaint.status, targetStatus, currentRole)) {
    setFieldError("modal-status-select", "Invalid status transition.");
    return;
  }

  const saveBtn = document.getElementById("modal-save-btn");
  saveBtn.disabled = true;
  saveBtn.textContent = "Saving...";

  try {
    // 1. Handle Admin Staff Assignment if selected/changed
    if (
      currentRole === "admin" &&
      chosenStaffUid &&
      chosenStaffUid !== activeComplaint.assignedStaffUid
    ) {
      const staffObj = staffDirectory.find((s) => s.uid === chosenStaffUid);
      await assignStaffToComplaint(activeComplaint.complaintId, {
        staffUid: chosenStaffUid,
        staffName: staffObj?.fullName || "Cleaning Staff",
      });
      if (targetStatus === "Pending") {
        targetStatus = "Assigned";
      }
    }

    // 2. Update Status, Notes & Proof Photo
    const effectivePreviousStatus =
      currentRole === "admin" &&
      chosenStaffUid &&
      activeComplaint.status === "Pending"
        ? "Assigned"
        : activeComplaint.status;

    const statusChanged = targetStatus !== effectivePreviousStatus;
    const notesChanged = notes !== (activeComplaint.resolutionNotes || "");
    const proofChanged = pendingProofData !== (activeComplaint.proofImageData || "");

    if (statusChanged || notesChanged || proofChanged) {
      await updateComplaintWork(activeComplaint.complaintId, {
        status: targetStatus,
        resolutionNotes: notes,
        proofImageData: pendingProofData,
        actorRole: currentRole,
      });
    }

    showToast(`Complaint ${activeComplaint.complaintId} updated.`);
    closeManageModal();
    await loadDashboardData();
  } catch (error) {
    modalErrorAlert.textContent = error.message || "Failed to update complaint.";
    modalErrorAlert.classList.remove("hidden");
  } finally {
    saveBtn.disabled = false;
    saveBtn.textContent = "Save Updates";
  }
});

searchInput?.addEventListener("input", renderCurrentView);
statusFilter?.addEventListener("change", renderCurrentView);
refreshBtn?.addEventListener("click", loadDashboardData);
viewAllBtn?.addEventListener("click", () => {
  viewMode = "table";
  renderCurrentView();
});
viewCompletedBtn?.addEventListener("click", () => {
  viewMode = "completed";
  renderCurrentView();
});
