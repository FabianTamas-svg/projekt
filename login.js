const loginForm = document.querySelector("#login-form");
const loginError = document.querySelector("#auth-error");
const isAdminLogin = window.location.pathname === "/admin/login";

if (isAdminLogin) {
  document.querySelector("#login-title").textContent = "Adminisztrátori belépés";
  document.querySelector("#login-description").textContent = "Ez a belépési útvonal kizárólag admin szerepkörű fiókot fogad el.";
}

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  loginError.classList.add("hidden");
  const values = new FormData(loginForm);
  try {
    const { user } = await authRequest("/api/auth/login", {
      email: values.get("email"),
      password: values.get("password")
    });
    if (isAdminLogin && user.role !== "admin") {
      await authRequest("/api/auth/logout", {});
      throw new Error("Ehhez az útvonalhoz adminisztrátori fiók szükséges.");
    }
    const requestedPath = new URLSearchParams(window.location.search).get("next");
    const defaultPath = user.role === "admin" ? "/admin" : "/account";
    window.location.assign(requestedPath === "/admin" && user.role === "admin" ? "/admin" : defaultPath);
  } catch (error) {
    showAuthError(loginError, error);
  }
});