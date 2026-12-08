/**
 * Firestore Database Service for Complaints & Cleaning Staff
 */

import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  query,
  where,
  orderBy,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { auth, db, isFirebaseConfigured, emulatorRequested } from "./firebase-config.js";
import {
  generateComplaintId,
  isValidStatusTransition,
  isAuthorizedAdminUid,
} from "./validators.js";

function ensureDbReady() {
  if (!db || (!isFirebaseConfigured() && !emulatorRequested)) {
    throw new Error(
      "Firestore is not configured yet. Add your Firebase config in js/firebase-config.js."
    );
  }
}

function ensureAuthorizedAdmin(actionLabel) {
  if (!isAuthorizedAdminUid(auth?.currentUser?.uid)) {
    throw new Error(`Unauthorized: Only the authorized administrator can ${actionLabel}.`);
  }
}

async function runQueryWithOrderFallback(primaryQuery, fallbackQuery) {
  try {
    return await getDocs(primaryQuery);
  } catch (error) {
    if (error?.code === "failed-precondition") {
      console.warn(
        "Firestore composite index not yet deployed; falling back to client-side sort.",
        error.message
      );
      return await getDocs(fallbackQuery);
    }
    throw error;
  }
}

function sortByCreatedAtDesc(items) {
  return [...items].sort((a, b) => {
    const aMs = a.createdAt?.toMillis ? a.createdAt.toMillis() : new Date(a.reportedDate || 0).getTime();
    const bMs = b.createdAt?.toMillis ? b.createdAt.toMillis() : new Date(b.reportedDate || 0).getTime();
    return bMs - aMs;
  });
}

export async function createComplaint({
  citizenUid,
  citizenName,
  category,
  severity,
  description,
  reportedDate,
  locationText,
  ward,
  latitude,
  longitude,
  beforeImageData,
}) {
  ensureDbReady();

  // Generate an unused human-readable ID (e.g., PWMS-2026-K9M2)
  let complaintId = generateComplaintId();
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const existing = await getDoc(doc(db, "complaints", complaintId));
    if (!existing.exists()) break;
    complaintId = generateComplaintId();
  }

  const record = {
    complaintId,
    citizenUid,
    citizenName: citizenName.trim(),
    category,
    severity,
    description: description.trim(),
    reportedDate,
    locationText: locationText.trim(),
    ward: ward.trim(),
    latitude: Number(latitude),
    longitude: Number(longitude),
    beforeImageData,
    status: "Pending",
    assignedStaffUid: "",
    assignedStaffName: "",
    resolutionNotes: "",
    proofImageData: "",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  await setDoc(doc(db, "complaints", complaintId), record);
  return record;
}

export async function getComplaintById(complaintId) {
  ensureDbReady();
  const cleanId = String(complaintId || "").trim().toUpperCase();
  const snap = await getDoc(doc(db, "complaints", cleanId));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

export async function getCitizenComplaints(citizenUid) {
  ensureDbReady();
  const colRef = collection(db, "complaints");
  const primary = query(colRef, where("citizenUid", "==", citizenUid), orderBy("createdAt", "desc"));
  const fallback = query(colRef, where("citizenUid", "==", citizenUid));
  const snap = await runQueryWithOrderFallback(primary, fallback);
  return sortByCreatedAtDesc(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
}

export async function getAssignedComplaints(staffUid) {
  ensureDbReady();
  const colRef = collection(db, "complaints");
  const primary = query(colRef, where("assignedStaffUid", "==", staffUid), orderBy("createdAt", "desc"));
  const fallback = query(colRef, where("assignedStaffUid", "==", staffUid));
  const snap = await runQueryWithOrderFallback(primary, fallback);
  return sortByCreatedAtDesc(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
}

export async function getAllComplaints() {
  ensureDbReady();
  ensureAuthorizedAdmin("view all complaints");
  const colRef = collection(db, "complaints");
  const primary = query(colRef, orderBy("createdAt", "desc"));
  const snap = await runQueryWithOrderFallback(primary, colRef);
  return sortByCreatedAtDesc(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
}

export async function getCleaningStaffList() {
  ensureDbReady();
  ensureAuthorizedAdmin("access the cleaning staff directory");
  const q = query(collection(db, "staff_directory"), where("active", "==", true));
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (a.fullName || "").localeCompare(b.fullName || ""));
}

export async function assignStaffToComplaint(complaintId, { staffUid, staffName }) {
  ensureDbReady();
  ensureAuthorizedAdmin("assign cleaning staff");
  const ref = doc(db, "complaints", complaintId);
  const currentSnap = await getDoc(ref);
  if (!currentSnap.exists()) {
    throw new Error("Complaint record not found.");
  }

  const current = currentSnap.data();
  const nextStatus = current.status === "Pending" ? "Assigned" : current.status;

  await updateDoc(ref, {
    assignedStaffUid: staffUid,
    assignedStaffName: staffName,
    status: nextStatus,
    assignedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function updateComplaintWork(
  complaintId,
  { status, resolutionNotes = "", proofImageData = "", actorRole = "admin" }
) {
  ensureDbReady();
  if (actorRole === "admin") {
    ensureAuthorizedAdmin("perform administrator complaint updates");
  }
  const ref = doc(db, "complaints", complaintId);
  const currentSnap = await getDoc(ref);
  if (!currentSnap.exists()) {
    throw new Error("Complaint record not found.");
  }

  const current = currentSnap.data();
  if (!isValidStatusTransition(current.status, status, actorRole)) {
    throw new Error(
      `Invalid status transition from "${current.status}" to "${status}" for role "${actorRole}".`
    );
  }

  const updates = {
    status,
    resolutionNotes: resolutionNotes.trim(),
    updatedAt: serverTimestamp(),
  };

  if (proofImageData) {
    updates.proofImageData = proofImageData;
  }

  if (status === "Completed") {
    updates.completedAt = serverTimestamp();
  }

  await updateDoc(ref, updates);
}

export function computeComplaintStats(complaints) {
  const stats = {
    total: complaints.length,
    pending: 0,
    assigned: 0,
    inProgress: 0,
    completed: 0,
    active: 0,
  };

  for (const item of complaints) {
    if (item.status === "Pending") stats.pending += 1;
    else if (item.status === "Assigned") stats.assigned += 1;
    else if (item.status === "In Progress") stats.inProgress += 1;
    else if (item.status === "Completed") stats.completed += 1;
  }

  stats.active = stats.assigned + stats.inProgress;
  return stats;
}
