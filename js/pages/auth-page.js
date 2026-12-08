import { initPageChrome, showToast, setFieldError, clearErrors } from "../ui-utils.js";
import { loginUser, registerUser, mapAuthError } from "../auth-service.js";
import {
  validateAuthForm,
  getRoleDashboardPath,
  resolveEffectiveRole,
} from "../validators.js";

const tabLogin = document.getElementById("tab-login");
const tabRegister = document.getElementById("tab-register");
const loginForm = document.getElementById("login-form");
const registerForm = document.getElementById("register-form");
const authTitle = document.getElementById("auth-page-title");
const authSubtitle = document.getElementById("auth-page-subtitle");
const authAlert = document.getElementById("auth-alert");

let isSubmitting = false;

initPageChrome("auth", ({ user, profile }) => {
  if (user && !isSubmitting) {
    const role = resolveEffectiveRole(user.uid, profile?.role);
    window.location.href = getRoleDashboardPath(role);
  }
});

function showAuthAlert(message) {
  if (!message) {
    authAlert.classList.add("hidden");
    authAlert.textContent = "";
    return;
  }
  authAlert.textContent = message;
  authAlert.classList.remove("hidden");
}

function setMode(mode) {
  const isRegister = mode === "register";
  tabLogin.classList.toggle("active", !isRegister);
  tabRegister.classList.toggle("active", isRegister);
  tabLogin.setAttribute("aria-selected", String(!isRegister));
  tabRegister.setAttribute("aria-selected", String(isRegister));

  loginForm.classList.toggle("hidden", isRegister);
  registerForm.classList.toggle("hidden", !isRegister);

  authTitle.textContent = isRegister ? "Create an Account" : "Sign In to Your Account";
  authSubtitle.textContent = isRegister
    ? "Register as a Citizen, Cleaning Staff member, or Municipal Admin."
    : "Access your Citizen, Cleaning Staff, or Administrator portal.";
  showAuthAlert("");
}

const initialMode = new URLSearchParams(window.location.search).get("mode");
setMode(initialMode === "register" ? "register" : "login");

tabLogin?.addEventListener("click", () => setMode("login"));
tabRegister?.addEventListener("click", () => setMode("register"));

loginForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  showAuthAlert("");
  clearErrors(["login-email", "login-password"]);

  const email = document.getElementById("login-email").value;
  const password = document.getElementById("login-password").value;

  const validation = validateAuthForm("login", { email, password });
  if (!validation.valid) {
    if (validation.errors.email) setFieldError("login-email", validation.errors.email);
    if (validation.errors.password) setFieldError("login-password", validation.errors.password);
    return;
  }

  const submitBtn = document.getElementById("login-submit-btn");
  isSubmitting = true;
  submitBtn.disabled = true;
  submitBtn.textContent = "Signing in...";

  try {
    const { user, profile } = await loginUser({ email, password });
    showToast("Signed in successfully.");
    window.location.href = getRoleDashboardPath(resolveEffectiveRole(user.uid, profile?.role));
  } catch (error) {
    showAuthAlert(mapAuthError(error));
    isSubmitting = false;
    submitBtn.disabled = false;
    submitBtn.textContent = "Sign In";
  }
});

registerForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  showAuthAlert("");
  clearErrors([
    "reg-fullname",
    "reg-phone",
    "reg-email",
    "reg-ward",
    "reg-password",
    "reg-confirm-password",
    "reg-role",
  ]);

  const roleInput = registerForm.querySelector('input[name="role"]:checked');
  const payload = {
    role: roleInput?.value || "",
    fullName: document.getElementById("reg-fullname").value,
    phone: document.getElementById("reg-phone").value,
    email: document.getElementById("reg-email").value,
    ward: document.getElementById("reg-ward").value,
    password: document.getElementById("reg-password").value,
    confirmPassword: document.getElementById("reg-confirm-password").value,
  };

  const validation = validateAuthForm("register", payload);
  if (!validation.valid) {
    setFieldError("reg-fullname", validation.errors.fullName);
    setFieldError("reg-phone", validation.errors.phone);
    setFieldError("reg-email", validation.errors.email);
    setFieldError("reg-ward", validation.errors.ward);
    setFieldError("reg-password", validation.errors.password);
    setFieldError("reg-confirm-password", validation.errors.confirmPassword);
    setFieldError("reg-role", validation.errors.role);
    return;
  }

  const submitBtn = document.getElementById("register-submit-btn");
  isSubmitting = true;
  submitBtn.disabled = true;
  submitBtn.textContent = "Creating account...";

  try {
    const { profile } = await registerUser(payload);
    showToast("Account created successfully!");
    window.location.href = getRoleDashboardPath(profile.role);
  } catch (error) {
    showAuthAlert(mapAuthError(error));
    isSubmitting = false;
    submitBtn.disabled = false;
    submitBtn.textContent = "Create Account";
  }
});
