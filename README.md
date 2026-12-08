# Public Waste Collection Monitoring System

A responsive student societal web application built with **HTML5**, **CSS3**, **Modular JavaScript (ES Modules)**, **Firebase Authentication**, and **Cloud Firestore**.

It connects citizens, municipal administrators, and cleaning staff to report uncollected garbage with GPS coordinates and photos, assign cleanup crews, track resolution status by Complaint ID, and verify completed work with before-and-after cleaning proof photos.

---

## Pages Implemented

1. **Home Page (`index.html`)** — Project introduction, 4-step monitoring workflow, quick Complaint ID lookup, role portal cards, and dynamic navigation.
2. **Registration & Login (`auth.html`)** — Tabbed Login / Register flows with role selection (**Citizen**, **Cleaning Staff**, **Admin**), client-side form validation, and Firebase Auth + Firestore profile persistence.
3. **Citizen Dashboard (`citizen-dashboard.html`)** — Authenticated summary cards (Total, Pending, Active, Completed), quick actions, status filtering, and personal complaint history.
4. **Report Garbage (`report-garbage.html`)** — Validated complaint form with waste category, severity, observation date, ward/landmark, live browser Geolocation GPS capture (with OpenStreetMap preview), and client-side HTML5 Canvas image compression stored in Firestore.
5. **Track Complaint (`track-complaint.html`)** — Search by Complaint ID (`PWMS-YYYY-XXXX`), 4-stage visual progress stepper, location & GPS map link, assigned staff details, and side-by-side **Reported Garbage Photo** vs. **Cleaning Proof Photo**.
6. **Admin & Staff Dashboard (`admin-dashboard.html`)** — Role-protected operations portal where **Admins** view/filter all complaints, assign registered cleaning staff, update statuses, upload cleaning proof photos, and monitor completed work; **Cleaning Staff** see their assigned tasks and upload completion proof photos.

---

## Project Structure

```text
├── index.html
├── auth.html
├── citizen-dashboard.html
├── report-garbage.html
├── track-complaint.html
├── admin-dashboard.html
├── css/
│   └── styles.css
├── js/
│   ├── firebase-config.js
│   ├── auth-service.js
│   ├── db-service.js
│   ├── ui-utils.js
│   ├── validators.js
│   └── pages/
│       ├── home.js
│       ├── auth-page.js
│       ├── citizen-dashboard.js
│       ├── report-garbage.js
│       ├── track-complaint.js
│       └── admin-dashboard.js
├── firestore.rules
├── firestore.indexes.json
├── firebase.json
├── tests/
│   └── validation.test.mjs
└── README.md
```

---

## How to Run the Project

### 1. Create a Firebase Project
1. Go to the [Firebase Console](https://console.firebase.google.com/) and create a new project (or select an existing project).
2. In **Build > Authentication > Sign-in method**, enable **Email/Password**.
3. In **Build > Firestore Database**, create a Firestore database.
4. Go to **Project Settings > Your apps > Add app (`Web`)**, register the app, and copy the `firebaseConfig` object.

### 2. Configure Firebase in the App
Open `js/firebase-config.js` and replace the placeholder `firebaseConfig` values with your project's credentials:

```javascript
export const firebaseConfig = {
  apiKey: "YOUR_REAL_API_KEY",
  authDomain: "your-project-id.firebaseapp.com",
  projectId: "your-project-id",
  storageBucket: "your-project-id.firebasestorage.app",
  messagingSenderId: "YOUR_MESSAGING_SENDER_ID",
  appId: "YOUR_APP_ID",
};
```

### 3. Deploy Firestore Security Rules & Indexes
Using the Firebase CLI (`npx -y firebase-tools@latest`):

```bash
npx -y firebase-tools@latest login
npx -y firebase-tools@latest use <YOUR_PROJECT_ID>
npx -y firebase-tools@latest deploy --only firestore:rules,firestore:indexes
```

*(Alternatively, copy the contents of `firestore.rules` into **Firebase Console > Firestore Database > Rules** and publish.)*

### 4. Serve Locally (Required for ES Modules)
Because the app uses `<script type="module">`, serve it over HTTP rather than opening `index.html` via `file://`:

- **Option A — Python (built-in):**
  ```bash
  python -m http.server 8000
  ```
  Then open `http://localhost:8000` in your browser.

- **Option B — VS Code Live Server:**
  Right-click `index.html` and choose **Open with Live Server**.

- **Option C — Firebase Hosting / Emulators:**
  ```bash
  npx -y firebase-tools@latest emulators:start
  ```
  Append `?emulator=1` to the URL (e.g., `http://localhost:5000?emulator=1`) or set `USE_EMULATORS = true` in `js/firebase-config.js` to test locally against the Auth (9099) and Firestore (8080) emulators.

---

## Testing End-to-End Flow

1. **Register Users:** On `auth.html?mode=register`, create at least one **Citizen**, one **Cleaning Staff**, and one **Admin** account.
2. **Submit Report:** Sign in as the **Citizen**, open `report-garbage.html`, capture GPS (or enter coordinates), upload a photo, and submit to receive a Complaint ID (`PWMS-YYYY-XXXX`).
3. **Assign & Resolve:** Sign in as **Admin** on `admin-dashboard.html`, open the complaint, assign the registered **Cleaning Staff** member, and save.
4. **Upload Cleaning Proof:** Sign in as **Cleaning Staff** (or **Admin**), update the status to `In Progress` and then `Completed`, attach an after-cleanup photo, and save.
5. **Verify Proof:** Open `track-complaint.html`, enter the Complaint ID, and verify the status stepper, GPS map link, and before/after cleaning proof photos.

### Run Automated Unit & Integrity Tests
```bash
node --test tests/validation.test.mjs
```

---

## Security Rules & Authorized Administrator Access
The included `firestore.rules` file enforces authentication, strict field schemas, size limits on compressed base64 images, immutable ownership fields, and role-based state transitions:
- **Authorized Administrator UID**: Only Firebase Auth UID `ClGBib5qD8VsmSrMqw7DE2ADTgl2` is authorized as Administrator in both `firestore.rules` and the frontend (`ADMIN_UID` in `js/validators.js`).
- **Self-Registration Protection**: Regular users can only create and update their own `users/{uid}` profile with `role == "citizen"` and cannot create, modify, or escalate any `role` field to `"admin"` or `"staff"`.

To provision a **Cleaning Staff** account:
1. Register the staff member as a **Citizen** on `auth.html?mode=register` (this creates their Firebase Auth account and `users/{uid}` document).
2. In **Firebase Console > Firestore Database > `users/{uid}`**, update their `role` field from `"citizen"` to `"staff"`.
3. Add a matching document in `staff_directory/{uid}` with `{ uid, fullName, ward, active: true, createdAt: <Timestamp> }` so they appear in the Admin Dashboard assignment dropdown.



   you can check the live working site here
   https://vilasinigowda.github.io/public-waste-collection-monitoring-system/
