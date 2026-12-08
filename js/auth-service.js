/**
 * Firebase Authentication Service & Role Profile Management
 */

import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  updateProfile,
  deleteUser,
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {
  doc,
  getDoc,
  setDoc,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import {
  auth,
  db,
  isFirebaseConfigured,
  emulatorRequested,
} from "./firebase-config.js";
import { isAuthorizedAdminUid, resolveEffectiveRole } from "./validators.js";

function ensureFirebaseReady() {
  if (!auth || !db || (!isFirebaseConfigured() && !emulatorRequested)) {
    throw new Error(
      "Firebase is not configured yet. Update js/firebase-config.js with your Firebase project credentials."
    );
  }
}

export function mapAuthError(error) {
  const code = error?.code || "";
  const map = {
    "auth/email-already-in-use":
      "An account with this email already exists. Try logging in instead.",
    "auth/invalid-email": "The email address format is invalid.",
    "auth/weak-password": "Password should be at least 6 characters.",
    "auth/user-not-found": "No account was found with this email address.",
    "auth/wrong-password": "Incorrect password. Please try again.",
    "auth/invalid-credential": "Invalid email or password.",
    "auth/too-many-requests":
      "Too many failed attempts. Wait a moment and try again.",
    "auth/network-request-failed":
      "Network error while contacting Firebase Authentication.",
  };
  return map[code] || error?.message || "Authentication failed.";
}

export async function registerUser({ fullName, email, phone, password, role, ward }) {
  ensureFirebaseReady();

  if (role !== "citizen") {
    throw new Error(
      `Self-registration for the "${role}" role is disabled for security. Register as Citizen; administrator access is restricted to the authorized admin account.`
    );
  }

  const cleanName = fullName.trim();
  const cleanEmail = email.trim().toLowerCase();
  const cleanPhone = phone.trim();
  const cleanWard = ward.trim();

  const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
  await updateProfile(cred.user, { displayName: cleanName });

  const userProfile = {
    uid: cred.user.uid,
    fullName: cleanName,
    email: cleanEmail,
    phone: cleanPhone,
    role: "citizen",
    ward: cleanWard,
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, "users", cred.user.uid), userProfile);
  } catch (error) {
    // Clean up orphaned Auth account if Firestore security rules reject profile creation
    try {
      await deleteUser(cred.user);
    } catch {
      await signOut(auth).catch(() => {});
    }
    throw error;
  }

  return {
    user: cred.user,
    profile: {
      ...userProfile,
      role: resolveEffectiveRole(cred.user.uid, userProfile.role),
    },
  };
}

export async function loginUser({ email, password }) {
  ensureFirebaseReady();
  const cred = await signInWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
  const profile = await fetchUserProfile(cred.user.uid);
  return { user: cred.user, profile };
}

export async function logoutUser() {
  if (!auth) return;
  await signOut(auth);
}

export async function fetchUserProfile(uid) {
  if (!db || !uid) return null;
  const snap = await getDoc(doc(db, "users", uid));
  const data = snap.exists() ? snap.data() : null;

  if (isAuthorizedAdminUid(uid)) {
    const currentUser = auth?.currentUser;
    return {
      uid,
      fullName: data?.fullName || currentUser?.displayName || "Administrator",
      email: data?.email || currentUser?.email || "",
      phone: data?.phone || "",
      ward: data?.ward || "Municipal HQ",
      ...(data || {}),
      role: "admin",
    };
  }

  if (!data) return null;
  return {
    ...data,
    role: resolveEffectiveRole(uid, data.role),
  };
}

export function observeAuthSession(callback) {
  if (!auth) {
    callback({ user: null, profile: null, configured: false });
    return () => {};
  }

  return onAuthStateChanged(auth, async (user) => {
    if (!user) {
      callback({ user: null, profile: null, configured: true });
      return;
    }

    try {
      const profile = await fetchUserProfile(user.uid);
      callback({ user, profile, configured: true });
    } catch (error) {
      console.error("Failed to fetch user profile:", error);
      callback({ user, profile: null, configured: true, profileError: error });
    }
  });
}
