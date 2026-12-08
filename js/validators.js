/**
 * Pure validation, formatting, and workflow helpers.
 * Kept free of DOM/browser globals so functions can be unit-tested in Node.js.
 */

export const VALID_ROLES = ["citizen", "staff", "admin"];

export const ADMIN_UID = "ClGBib5qD8VsmSrMqw7DE2ADTgl2";

export function isAuthorizedAdminUid(uid) {
  return uid === ADMIN_UID;
}

export function resolveEffectiveRole(uid, profileRole) {
  if (isAuthorizedAdminUid(uid)) return "admin";
  if (profileRole === "staff") return "staff";
  return "citizen";
}

export const COMPLAINT_STATUSES = [
  "Pending",
  "Assigned",
  "In Progress",
  "Completed",
];

export const WASTE_CATEGORIES = [
  "Overflowing Public Bin",
  "Illegal Dumping",
  "Uncollected Household Waste",
  "Drainage / Gutter Blockage",
  "Construction Debris",
  "Organic / Market Waste",
];

export const SEVERITY_LEVELS = ["Low", "Medium", "High", "Critical"];

export function validateEmail(email) {
  const value = String(email || "").trim();
  const re = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
  if (!value) return "Email address is required.";
  if (!re.test(value)) return "Enter a valid email address (e.g. name@example.com).";
  if (value.length > 120) return "Email address must be under 120 characters.";
  return "";
}

export function validatePassword(password) {
  const value = String(password || "");
  if (!value) return "Password is required.";
  if (value.length < 6) return "Password must be at least 6 characters long.";
  if (value.length > 100) return "Password must be under 100 characters.";
  return "";
}

export function validatePhone(phone) {
  const value = String(phone || "").trim();
  if (!value) return "Phone number is required.";
  const digits = value.replace(/[\s\-+()]/g, "");
  if (!/^\d{7,15}$/.test(digits)) {
    return "Enter a valid phone number (7 to 15 digits).";
  }
  return "";
}

export function validateFullName(name) {
  const value = String(name || "").trim();
  if (!value) return "Full name is required.";
  if (value.length < 2) return "Full name must be at least 2 characters.";
  if (value.length > 80) return "Full name must be under 80 characters.";
  return "";
}

export function validateAuthForm(mode, payload) {
  const errors = {};
  const emailErr = validateEmail(payload.email);
  if (emailErr) errors.email = emailErr;

  const passErr = validatePassword(payload.password);
  if (passErr) errors.password = passErr;

  if (mode === "register") {
    const nameErr = validateFullName(payload.fullName);
    if (nameErr) errors.fullName = nameErr;

    const phoneErr = validatePhone(payload.phone);
    if (phoneErr) errors.phone = phoneErr;

    if (!VALID_ROLES.includes(payload.role)) {
      errors.role = "Select a valid role (Citizen, Cleaning Staff, or Admin).";
    }

    const ward = String(payload.ward || "").trim();
    if (!ward || ward.length < 2 || ward.length > 60) {
      errors.ward = "Ward / Zone name is required (2–60 characters).";
    }

    if (payload.password !== payload.confirmPassword) {
      errors.confirmPassword = "Passwords do not match.";
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function validateComplaintId(id) {
  const value = String(id || "").trim().toUpperCase();
  if (!value) return "Complaint ID is required.";
  if (!/^PWMS-\d{4}-[A-Z0-9]{4,8}$/.test(value)) {
    return "Use a valid Complaint ID format (e.g. PWMS-2026-A4K9).";
  }
  return "";
}

export function validateReportForm(payload, todayIsoDate) {
  const errors = {};

  if (!WASTE_CATEGORIES.includes(payload.category)) {
    errors.category = "Select a valid waste category.";
  }

  if (!SEVERITY_LEVELS.includes(payload.severity)) {
    errors.severity = "Select a severity level.";
  }

  const description = String(payload.description || "").trim();
  if (description.length < 15) {
    errors.description = "Provide at least 15 characters describing the waste issue.";
  } else if (description.length > 1000) {
    errors.description = "Description cannot exceed 1000 characters.";
  }

  const reportedDate = String(payload.reportedDate || "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(reportedDate)) {
    errors.reportedDate = "Select a valid observation date.";
  } else if (todayIsoDate && reportedDate > todayIsoDate) {
    errors.reportedDate = "Observation date cannot be in the future.";
  }

  const locationText = String(payload.locationText || "").trim();
  if (locationText.length < 5) {
    errors.locationText = "Enter a street address or landmark (at least 5 characters).";
  } else if (locationText.length > 200) {
    errors.locationText = "Location description cannot exceed 200 characters.";
  }

  const ward = String(payload.ward || "").trim();
  if (ward.length < 2 || ward.length > 60) {
    errors.ward = "Ward / Zone is required (2–60 characters).";
  }

  const lat = Number(payload.latitude);
  const lng = Number(payload.longitude);
  if (
    payload.latitude === "" ||
    payload.longitude === "" ||
    payload.latitude === null ||
    payload.longitude === null ||
    Number.isNaN(lat) ||
    Number.isNaN(lng)
  ) {
    errors.gps = "Capture GPS location or enter valid latitude and longitude.";
  } else if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    errors.gps = "Latitude must be -90..90 and longitude must be -180..180.";
  }

  if (!payload.beforeImageData || typeof payload.beforeImageData !== "string") {
    errors.image = "Upload a photo of the garbage site.";
  } else if (!payload.beforeImageData.startsWith("data:image/")) {
    errors.image = "Uploaded file must be a valid image.";
  } else if (payload.beforeImageData.length > 480000) {
    errors.image = "Compressed image is still too large for Firestore. Choose a smaller photo.";
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function isValidStatusTransition(currentStatus, nextStatus, role) {
  if (!COMPLAINT_STATUSES.includes(nextStatus)) return false;
  if (currentStatus === nextStatus) return true;

  if (role === "admin") {
    const allowedMap = {
      Pending: ["Assigned", "In Progress"],
      Assigned: ["In Progress", "Completed"],
      "In Progress": ["Completed"],
      Completed: [],
    };
    return (allowedMap[currentStatus] || []).includes(nextStatus);
  }

  if (role === "staff") {
    const allowedMap = {
      Assigned: ["In Progress", "Completed"],
      "In Progress": ["Completed"],
      Pending: [],
      Completed: [],
    };
    return (allowedMap[currentStatus] || []).includes(nextStatus);
  }

  return false;
}

export function getNextAllowedStatuses(currentStatus, role) {
  return COMPLAINT_STATUSES.filter((status) =>
    isValidStatusTransition(currentStatus, status, role)
  );
}

export function generateComplaintId(date = new Date()) {
  const year = date.getFullYear();
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 4; i += 1) {
    code += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return `PWMS-${year}-${code}`;
}

export function getRoleDashboardPath(role) {
  if (role === "admin" || role === "staff") {
    return "admin-dashboard.html";
  }
  return "citizen-dashboard.html";
}

export function formatRoleLabel(role) {
  if (role === "admin") return "Admin";
  if (role === "staff") return "Cleaning Staff";
  return "Citizen";
}

export function formatDisplayDate(value) {
  if (!value) return "—";
  if (typeof value?.toDate === "function") {
    return value.toDate().toLocaleDateString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return String(value);
  return parsed.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
