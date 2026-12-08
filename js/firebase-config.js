/**
 * Firebase Configuration & Initialization
 *
 * Configured for Firebase project: clean-city-monitor
 */

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getAuth,
  connectAuthEmulator,
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {
  getFirestore,
  connectFirestoreEmulator,
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

export const firebaseConfig = {
  apiKey: "AIzaSyD6KWtEOM4lNiGF-ZUEPzpUysKPt47WBiY",
  authDomain: "clean-city-monitor.firebaseapp.com",
  projectId: "clean-city-monitor",
  storageBucket: "clean-city-monitor.firebasestorage.app",
  messagingSenderId: "537289353994",
  appId: "1:537289353994:web:3a0116395de4bda977a8f3",
  measurementId: "G-B3GW5ZJTRN",
};

/**
 * Set to true (or append ?emulator=1 to the URL) when running
 * the local Firebase Emulator Suite (Auth: 9099, Firestore: 8080).
 */
export const USE_EMULATORS = false;

export function isFirebaseConfigured() {
  const values = Object.values(firebaseConfig);
  return (
    values.every((v) => typeof v === "string" && v.trim().length > 0) &&
    !firebaseConfig.apiKey.includes("YOUR_") &&
    !firebaseConfig.projectId.includes("YOUR_")
  );
}

let app = null;
let auth = null;
let db = null;

const params = new URLSearchParams(window.location.search);
const emulatorRequested = USE_EMULATORS || params.get("emulator") === "1";

if (isFirebaseConfigured() || emulatorRequested) {
  const effectiveConfig = isFirebaseConfigured()
    ? firebaseConfig
    : {
        apiKey: "demo-emulator-key",
        authDomain: "demo-pwms.firebaseapp.com",
        projectId: "demo-pwms",
        storageBucket: "demo-pwms.appspot.com",
        messagingSenderId: "000000000000",
        appId: "1:000000000000:web:demo",
      };

  app = initializeApp(effectiveConfig);
  auth = getAuth(app);
  db = getFirestore(app);

  if (emulatorRequested && window.location.hostname === "localhost") {
    connectAuthEmulator(auth, "http://localhost:9099", { disableWarnings: true });
    connectFirestoreEmulator(db, "localhost", 8080);
  }
}

export { app, auth, db, emulatorRequested };
