/**
 * Shared UI helpers: navigation bar, footer, toasts, banners, image compression, and GPS.
 */

import { isFirebaseConfigured, emulatorRequested } from "./firebase-config.js";
import { observeAuthSession, logoutUser } from "./auth-service.js";
import {
  escapeHtml,
  formatRoleLabel,
  getRoleDashboardPath,
  resolveEffectiveRole,
} from "./validators.js";

const NAV_ITEMS = [
  { href: "index.html", label: "Home", key: "home" },
  { href: "citizen-dashboard.html", label: "Citizen Dashboard", key: "citizen" },
  { href: "report-garbage.html", label: "Report Garbage", key: "report" },
  { href: "track-complaint.html", label: "Track Complaint", key: "track" },
  { href: "admin-dashboard.html", label: "Admin Dashboard", key: "admin", restricted: true },
];

export function renderNavbar(activeKey) {
  const header = document.getElementById("site-header");
  if (!header) return;

  const linksHtml = NAV_ITEMS.map((item) => {
    const activeClass = item.key === activeKey ? "active" : "";
    const liAttrs = item.restricted ? `id="nav-admin-item" class="hidden"` : "";
    return `<li ${liAttrs}><a class="nav-link ${activeClass}" href="${item.href}">${escapeHtml(item.label)}</a></li>`;
  }).join("");

  header.innerHTML = `
    <div class="container navbar">
      <a class="brand" href="index.html">
        <span class="brand-icon" aria-hidden="true">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
            <path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/>
            <path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/>
          </svg>
        </span>
        <span class="brand-text">
          CleanCity Monitor
          <span>Public Waste Collection System</span>
        </span>
      </a>

      <button type="button" class="nav-toggle" id="nav-toggle" aria-expanded="false" aria-controls="nav-menu">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
          <line x1="3" y1="6" x2="21" y2="6"/>
          <line x1="3" y1="12" x2="21" y2="12"/>
          <line x1="3" y1="18" x2="21" y2="18"/>
        </svg>
        Menu
      </button>

      <div class="nav-menu" id="nav-menu">
        <ul class="nav-links">${linksHtml}</ul>
        <div class="nav-auth" id="nav-auth-slot">
          <a class="btn btn-secondary btn-sm" href="auth.html?mode=login">Login</a>
          <a class="btn btn-primary btn-sm" href="auth.html?mode=register">Register</a>
        </div>
      </div>
    </div>
  `;

  const toggleBtn = document.getElementById("nav-toggle");
  const navMenu = document.getElementById("nav-menu");
  toggleBtn?.addEventListener("click", () => {
    const isOpen = navMenu.classList.toggle("open");
    toggleBtn.setAttribute("aria-expanded", String(isOpen));
  });
}

export function updateNavbarAuth({ user, profile }) {
  const slot = document.getElementById("nav-auth-slot");
  const navAdminItem = document.getElementById("nav-admin-item");
  const footerAdminLink = document.getElementById("footer-admin-link");

  const effectiveRole = user ? resolveEffectiveRole(user.uid, profile?.role) : null;
  const canAccessAdminArea = effectiveRole === "admin" || effectiveRole === "staff";

  navAdminItem?.classList.toggle("hidden", !canAccessAdminArea);
  footerAdminLink?.classList.toggle("hidden", !canAccessAdminArea);

  if (!slot) return;

  if (!user) {
    slot.innerHTML = `
      <a class="btn btn-secondary btn-sm" href="auth.html?mode=login">Login</a>
      <a class="btn btn-primary btn-sm" href="auth.html?mode=register">Register</a>
    `;
    return;
  }

  const displayName = profile?.fullName || user.displayName || user.email || "User";
  const role = effectiveRole || "citizen";
  const dashboardHref = getRoleDashboardPath(role);

  slot.innerHTML = `
    <a class="user-pill" href="${dashboardHref}" title="Open my dashboard">
      <span>${escapeHtml(displayName)}</span>
      <span class="role-tag">${escapeHtml(formatRoleLabel(role))}</span>
    </a>
    <button type="button" class="btn btn-secondary btn-sm" id="nav-logout-btn">Logout</button>
  `;

  document.getElementById("nav-logout-btn")?.addEventListener("click", async () => {
    await logoutUser();
    showToast("Signed out successfully.");
    window.location.href = "index.html";
  });
}

export function renderFooter() {
  const footer = document.getElementById("site-footer");
  if (!footer) return;

  footer.innerHTML = `
    <div class="container footer-inner">
      <div>
        <strong>Public Waste Collection Monitoring System</strong>
        <div style="font-size: 0.85rem; opacity: 0.8; margin-top: 0.2rem;">
          Student Societal Project • Clean Neighborhoods through Transparent Reporting
        </div>
      </div>
      <div class="footer-links">
        <a href="index.html">Home</a>
        <a href="auth.html">Login / Register</a>
        <a href="citizen-dashboard.html">Citizen Dashboard</a>
        <a href="report-garbage.html">Report Garbage</a>
        <a href="track-complaint.html">Track Complaint</a>
        <a id="footer-admin-link" class="hidden" href="admin-dashboard.html">Admin Dashboard</a>
      </div>
    </div>
  `;
}

export function renderConfigNotice(containerId = "config-notice-slot") {
  const slot = document.getElementById(containerId);
  if (!slot) return;
  if (isFirebaseConfigured() || emulatorRequested) {
    slot.innerHTML = "";
    return;
  }

  slot.innerHTML = `
    <div class="alert alert-warning config-banner" role="alert">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="flex-shrink:0; margin-top:2px;">
        <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
        <line x1="12" y1="9" x2="12" y2="13"/>
        <line x1="12" y1="17" x2="12.01" y2="17"/>
      </svg>
      <div>
        <strong>Firebase Configuration Required:</strong> Add your Firebase project keys in
        <code>js/firebase-config.js</code> (or run with Firebase Emulators via <code>?emulator=1</code>) to enable live Authentication and Firestore database operations.
        See <code>README.md</code> for step-by-step setup.
      </div>
    </div>
  `;
}

export function initPageChrome(activeKey, onSessionReady) {
  renderNavbar(activeKey);
  renderFooter();
  renderConfigNotice();

  return observeAuthSession((session) => {
    updateNavbarAuth(session);
    if (typeof onSessionReady === "function") {
      onSessionReady(session);
    }
  });
}

export function showToast(message, type = "success") {
  let container = document.getElementById("toast-container");
  if (!container) {
    container = document.createElement("div");
    container.id = "toast-container";
    container.className = "toast-container";
    container.setAttribute("aria-live", "polite");
    document.body.appendChild(container);
  }

  const toast = document.createElement("div");
  toast.className = `toast ${type === "error" ? "toast-error" : ""}`;
  toast.textContent = message;
  container.appendChild(toast);

  window.setTimeout(() => {
    toast.remove();
  }, 4200);
}

export function setFieldError(fieldId, message) {
  const input = document.getElementById(fieldId);
  const errorEl = document.getElementById(`${fieldId}-error`);
  if (input) {
    input.classList.toggle("is-invalid", Boolean(message));
  }
  if (errorEl) {
    errorEl.textContent = message || "";
  }
}

export function clearErrors(fieldIds) {
  for (const id of fieldIds) {
    setFieldError(id, "");
  }
}

export function getStatusBadgeHtml(status) {
  const map = {
    Pending: "badge-pending",
    Assigned: "badge-assigned",
    "In Progress": "badge-progress",
    Completed: "badge-completed",
  };
  const cls = map[status] || "badge-pending";
  return `<span class="badge ${cls}">${escapeHtml(status || "Pending")}</span>`;
}

/**
 * Compresses an uploaded image File using HTML5 Canvas so it fits safely
 * inside a Firestore document (< 480 KB base64 string).
 */
export function compressImageToDataUrl(file, { maxWidth = 820, quality = 0.72 } = {}) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith("image/")) {
      reject(new Error("Please select a valid image file (JPG, PNG, or WebP)."));
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      reject(new Error("Selected image is larger than 10 MB."));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Failed to read the selected image file."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Could not decode the selected image."));
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const targetWidth = Math.round(img.width * scale);
        const targetHeight = Math.round(img.height * scale);

        const canvas = document.createElement("canvas");
        canvas.width = targetWidth;
        canvas.height = targetHeight;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

        let dataUrl = canvas.toDataURL("image/jpeg", quality);
        if (dataUrl.length > 450000) {
          dataUrl = canvas.toDataURL("image/jpeg", 0.52);
        }
        resolve(dataUrl);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

export function captureCurrentGps() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("Geolocation is not supported by your browser."));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolve({
          latitude: Number(position.coords.latitude.toFixed(6)),
          longitude: Number(position.coords.longitude.toFixed(6)),
          accuracy: Math.round(position.coords.accuracy),
        });
      },
      (error) => {
        const reasons = {
          1: "Location permission was denied. Enable GPS permission or enter coordinates manually.",
          2: "Location information is currently unavailable.",
          3: "Location request timed out. Try again or enter coordinates manually.",
        };
        reject(new Error(reasons[error.code] || "Unable to fetch GPS location."));
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  });
}

export function buildOpenStreetMapUrl(lat, lng) {
  return `https://www.openstreetmap.org/?mlat=${encodeURIComponent(lat)}&mlon=${encodeURIComponent(lng)}#map=17/${encodeURIComponent(lat)}/${encodeURIComponent(lng)}`;
}
