import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  ADMIN_UID,
  isAuthorizedAdminUid,
  resolveEffectiveRole,
  validateEmail,
  validatePassword,
  validatePhone,
  validateAuthForm,
  validateComplaintId,
  validateReportForm,
  isValidStatusTransition,
  getNextAllowedStatuses,
  generateComplaintId,
  getRoleDashboardPath,
  escapeHtml,
} from "../js/validators.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

test("validateEmail accepts valid emails and rejects invalid ones", () => {
  assert.equal(validateEmail("citizen@example.com"), "");
  assert.notEqual(validateEmail(""), "");
  assert.notEqual(validateEmail("not-an-email"), "");
  assert.notEqual(validateEmail("a@b"), "");
});

test("validatePassword enforces minimum length", () => {
  assert.equal(validatePassword("secret123"), "");
  assert.notEqual(validatePassword(""), "");
  assert.notEqual(validatePassword("12345"), "");
});

test("validatePhone validates 7 to 15 digit phone numbers", () => {
  assert.equal(validatePhone("+91 9876543210"), "");
  assert.equal(validatePhone("9876543210"), "");
  assert.notEqual(validatePhone("123"), "");
});

test("validateAuthForm validates login and registration with 3 roles", () => {
  const validLogin = validateAuthForm("login", {
    email: "user@example.com",
    password: "password123",
  });
  assert.equal(validLogin.valid, true);

  for (const role of ["citizen", "staff", "admin"]) {
    const validReg = validateAuthForm("register", {
      role,
      fullName: "Asha Rao",
      phone: "9876543210",
      email: "asha@example.com",
      ward: "Ward 4",
      password: "password123",
      confirmPassword: "password123",
    });
    assert.equal(validReg.valid, true, `Role ${role} should validate`);
  }

  const mismatch = validateAuthForm("register", {
    role: "citizen",
    fullName: "Asha Rao",
    phone: "9876543210",
    email: "asha@example.com",
    ward: "Ward 4",
    password: "password123",
    confirmPassword: "password999",
  });
  assert.equal(mismatch.valid, false);
  assert.ok(mismatch.errors.confirmPassword);

  const invalidRole = validateAuthForm("register", {
    role: "superuser",
    fullName: "Asha Rao",
    phone: "9876543210",
    email: "asha@example.com",
    ward: "Ward 4",
    password: "password123",
    confirmPassword: "password123",
  });
  assert.equal(invalidRole.valid, false);
  assert.ok(invalidRole.errors.role);
});

test("validateComplaintId and generateComplaintId match PWMS-YYYY-XXXX format", () => {
  const generated = generateComplaintId(new Date("2026-06-01"));
  assert.match(generated, /^PWMS-2026-[A-Z0-9]{4}$/);
  assert.equal(validateComplaintId(generated), "");
  assert.equal(validateComplaintId("pwms-2026-ab12"), "");
  assert.notEqual(validateComplaintId("INVALID-123"), "");
});

test("validateReportForm validates all required garbage report fields", () => {
  const validPayload = {
    category: "Illegal Dumping",
    severity: "High",
    description: "Large pile of plastic and household garbage blocking footpath.",
    reportedDate: "2026-12-08",
    locationText: "Near Green Park Gate 2, MG Road",
    ward: "Ward 12",
    latitude: "12.971599",
    longitude: "77.594563",
    beforeImageData: "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/",
  };

  assert.equal(validateReportForm(validPayload, "2026-12-08").valid, true);

  const futureDate = validateReportForm(
    { ...validPayload, reportedDate: "2099-01-01" },
    "2026-12-08"
  );
  assert.equal(futureDate.valid, false);
  assert.ok(futureDate.errors.reportedDate);

  const badGps = validateReportForm(
    { ...validPayload, latitude: "120", longitude: "77.5" },
    "2026-12-08"
  );
  assert.equal(badGps.valid, false);
  assert.ok(badGps.errors.gps);

  const missingImg = validateReportForm(
    { ...validPayload, beforeImageData: "" },
    "2026-12-08"
  );
  assert.equal(missingImg.valid, false);
  assert.ok(missingImg.errors.image);
});

test("Status transitions enforce RBAC workflow rules", () => {
  assert.equal(isValidStatusTransition("Pending", "Assigned", "admin"), true);
  assert.equal(isValidStatusTransition("Pending", "Completed", "admin"), false);
  assert.equal(isValidStatusTransition("Assigned", "Completed", "staff"), true);
  assert.equal(isValidStatusTransition("Pending", "Completed", "staff"), false);
  assert.equal(isValidStatusTransition("Pending", "Assigned", "citizen"), false);

  assert.deepEqual(getNextAllowedStatuses("Assigned", "staff"), [
    "Assigned",
    "In Progress",
    "Completed",
  ]);
});

test("Role dashboard paths and HTML escaping behave safely", () => {
  assert.equal(getRoleDashboardPath("citizen"), "citizen-dashboard.html");
  assert.equal(getRoleDashboardPath("admin"), "admin-dashboard.html");
  assert.equal(getRoleDashboardPath("staff"), "admin-dashboard.html");
  assert.equal(escapeHtml('<script>"alert"</script>'), "&lt;script&gt;&quot;alert&quot;&lt;/script&gt;");
});

test("All 6 HTML pages exist, link to valid assets, and share working navigation", () => {
  const requiredPages = [
    "index.html",
    "auth.html",
    "citizen-dashboard.html",
    "report-garbage.html",
    "track-complaint.html",
    "admin-dashboard.html",
  ];

  for (const page of requiredPages) {
    const fullPath = path.join(rootDir, page);
    assert.equal(fs.existsSync(fullPath), true, `Missing page: ${page}`);
    const html = fs.readFileSync(fullPath, "utf8");
    assert.match(html, /href="css\/styles\.css"/, `${page} must load css/styles.css`);
    assert.match(html, /id="site-header"/, `${page} must include #site-header`);
    assert.match(html, /id="site-footer"/, `${page} must include #site-footer`);

    const scriptMatch = html.match(/<script type="module" src="([^"]+)">/);
    assert.ok(scriptMatch, `${page} must include a module script`);
    const scriptPath = path.join(rootDir, scriptMatch[1]);
    assert.equal(
      fs.existsSync(scriptPath),
      true,
      `Missing script ${scriptMatch[1]} referenced by ${page}`
    );

    // Verify all internal HTML hrefs point to valid pages
    const hrefMatches = [...html.matchAll(/href="([a-z0-9-]+\.html)[^"]*"/g)];
    for (const match of hrefMatches) {
      assert.equal(
        requiredPages.includes(match[1]),
        true,
        `${page} references unknown page ${match[1]}`
      );
    }

    // Verify every static document.getElementById(...) in the page script exists in the HTML
    const scriptSrc = fs.readFileSync(scriptPath, "utf8");
    const idMatches = [...scriptSrc.matchAll(/document\.getElementById\("([^"]+)"\)/g)];
    for (const match of idMatches) {
      const targetId = match[1];
      assert.match(
        html,
        new RegExp(`id="${targetId}"`),
        `${scriptMatch[1]} references #${targetId}, which is missing in ${page}`
      );
    }
  }
});

test("Shared navbar and footer links point only to valid project pages", () => {
  const uiUtilsSrc = fs.readFileSync(path.join(rootDir, "js", "ui-utils.js"), "utf8");
  const validPages = new Set([
    "index.html",
    "auth.html",
    "citizen-dashboard.html",
    "report-garbage.html",
    "track-complaint.html",
    "admin-dashboard.html",
  ]);
  const matches = [...uiUtilsSrc.matchAll(/([a-z0-9-]+\.html)/g)];
  assert.ok(matches.length >= 6);
  for (const match of matches) {
    assert.equal(validPages.has(match[1]), true, `Unexpected page link in ui-utils.js: ${match[1]}`);
  }
});

test("Firestore rules authorize only the verified admin UID and block self-escalation", () => {
  const rules = fs.readFileSync(path.join(rootDir, "firestore.rules"), "utf8");
  assert.match(rules, /request\.auth\.uid == 'ClGBib5qD8VsmSrMqw7DE2ADTgl2'/);
  assert.match(rules, /request\.resource\.data\.role == 'citizen'/);
  assert.match(rules, /resource\.data\.role == 'citizen'/);
  assert.match(rules, /allow delete: if false;/);
});

test("Frontend role checks recognize only the authorized admin UID and hide/redirect unauthorized access", () => {
  assert.equal(ADMIN_UID, "ClGBib5qD8VsmSrMqw7DE2ADTgl2");
  assert.equal(isAuthorizedAdminUid("ClGBib5qD8VsmSrMqw7DE2ADTgl2"), true);
  assert.equal(isAuthorizedAdminUid("some-citizen-uid"), false);

  assert.equal(resolveEffectiveRole("ClGBib5qD8VsmSrMqw7DE2ADTgl2", "citizen"), "admin");
  assert.equal(resolveEffectiveRole("ClGBib5qD8VsmSrMqw7DE2ADTgl2", undefined), "admin");
  assert.equal(resolveEffectiveRole("other-uid", "admin"), "citizen");
  assert.equal(resolveEffectiveRole("other-uid", "staff"), "staff");
  assert.equal(resolveEffectiveRole("other-uid", "citizen"), "citizen");

  const uiUtilsSrc = fs.readFileSync(path.join(rootDir, "js", "ui-utils.js"), "utf8");
  assert.match(uiUtilsSrc, /id="nav-admin-item" class="hidden"/);
  assert.match(uiUtilsSrc, /id="footer-admin-link" class="hidden"/);

  const adminJsSrc = fs.readFileSync(path.join(rootDir, "js", "pages", "admin-dashboard.js"), "utf8");
  assert.match(adminJsSrc, /window\.location\.replace\("citizen-dashboard\.html"\)/);
  assert.match(adminJsSrc, /window\.location\.replace\("auth\.html\?mode=login"\)/);
});

test("Firebase config is populated with real project values and initializes Auth and Firestore", () => {
  const cfg = fs.readFileSync(path.join(rootDir, "js", "firebase-config.js"), "utf8");
  assert.equal(cfg.includes("YOUR_API_KEY"), false);
  assert.equal(cfg.includes("YOUR_PROJECT_ID"), false);
  assert.match(cfg, /projectId:\s*"clean-city-monitor"/);
  assert.match(cfg, /initializeApp\(/);
  assert.match(cfg, /getAuth\(/);
  assert.match(cfg, /getFirestore\(/);
});
