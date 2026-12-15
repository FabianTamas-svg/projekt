async function authRequest(path, payload) {
  const response = await fetch(path, {
    method: payload ? "POST" : "GET",
    headers: payload ? { "Content-Type": "application/json" } : undefined,
    body: payload ? JSON.stringify(payload) : undefined,
    credentials: "same-origin"
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || "A kérés nem sikerült.");
  return result;
}

function showAuthError(element, error) {
  element.textContent = error.message;
  element.classList.remove("hidden");
}

async function signOut() {
  await authRequest("/api/auth/logout", {});
  window.location.assign("/");
}