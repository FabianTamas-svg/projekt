const registerForm = document.querySelector("#register-form");
const registerError = document.querySelector("#auth-error");

registerForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  registerError.classList.add("hidden");
  const values = new FormData(registerForm);
  try {
    await authRequest("/api/auth/register", {
      displayName: values.get("displayName"),
      email: values.get("email"),
      password: values.get("password")
    });
    window.location.assign("/account");
  } catch (error) {
    showAuthError(registerError, error);
  }
});