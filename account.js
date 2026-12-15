const accountError = document.querySelector("#auth-error");

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatPrice(price) {
  return `${new Intl.NumberFormat("hu-HU").format(Number(price) || 0)} Ft`;
}

async function loadAccount() {
  try {
    const { user } = await authRequest("/api/auth/me");
    if (!user) {
      window.location.replace("/login?next=%2Faccount");
      return;
    }
    document.querySelector("#account-greeting").textContent = user.displayName || "Futó";
    document.querySelector("#account-name").textContent = user.displayName;
    document.querySelector("#account-email").textContent = user.email;
    document.querySelector("#account-role").textContent = user.role === "admin" ? "Adminisztrátor" : "Vásárló";
    document.querySelector("#profile-display-name").value = user.displayName || "";
    if (user.role === "admin") document.querySelector("#admin-link").classList.remove("hidden");

    await Promise.all([loadOrders(), loadWishlist()]);
  } catch (error) {
    showAuthError(accountError, error);
  }
}

async function loadOrders() {
  const container = document.querySelector("#account-orders");
  try {
    const { orders } = await authRequest("/api/orders");
    if (!orders || !orders.length) {
      container.innerHTML = '<div class="account-panel"><p>Még nincs leadott rendelésed ezzel a fiókkal. Nézz körül a katalógusban!</p></div>';
      return;
    }
    container.innerHTML = orders.map((order) => `
      <article class="order-card">
        <div class="order-card-head">
          <div>
            <strong>${escapeHtml(order.orderNumber)}</strong>
            <span class="order-date">${new Date(order.createdAt).toLocaleString("hu-HU")}</span>
          </div>
          <span class="status-pill">${escapeHtml(order.status)}</span>
        </div>
        <div class="order-items-list">
          ${order.items.map((item) => `
            <div class="order-item-row">
              <span>${escapeHtml(item.shoeName)} (EU ${item.size}) × ${item.quantity}</span>
              <strong>${formatPrice(item.unitPrice * item.quantity)}</strong>
            </div>
          `).join("")}
        </div>
        <div class="order-card-foot">
          <span>${escapeHtml(order.shippingMethod)} • ${escapeHtml(order.paymentMethod)}</span>
          <strong>Összesen: ${formatPrice(order.total)}</strong>
        </div>
      </article>
    `).join("");
  } catch {
    container.innerHTML = '<div class="account-panel"><p>A rendelések betöltése sikertelen.</p></div>';
  }
}

async function loadWishlist() {
  const container = document.querySelector("#account-wishlist");
  const ids = JSON.parse(localStorage.getItem("stridelab-wishlist") || "[]").map(String);
  if (!ids.length) {
    container.innerHTML = '<p>Jelenleg nincs elmentett kedvenc cipőd. Kattints a szív ikonra a katalógusban!</p>';
    return;
  }
  try {
    const shoes = await fetch("/api/shoes").then((r) => r.json());
    const saved = shoes.filter((s) => ids.includes(String(s.id)));
    if (!saved.length) {
      container.innerHTML = '<p>Nem található elérhető kedvenc modell.</p>';
      return;
    }
    container.innerHTML = saved.map((shoe) => `
      <div class="account-wishlist-item">
        <span><strong>${escapeHtml(shoe.name)}</strong> (${escapeHtml(shoe.brand)})</span>
        <span>${formatPrice(shoe.price)}</span>
      </div>
    `).join("");
  } catch {
    container.innerHTML = '<p>A kedvencek jelenleg nem tölthetők be.</p>';
  }
}

document.querySelector("#profile-form")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const feedback = document.querySelector("#profile-feedback");
  const displayName = document.querySelector("#profile-display-name").value.trim();
  try {
    const response = await fetch("/api/auth/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ displayName })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Sikertelen mentés.");
    document.querySelector("#account-name").textContent = data.user.displayName;
    document.querySelector("#account-greeting").textContent = data.user.displayName;
    feedback.textContent = "A profilnév sikeresen frissítve!";
    feedback.classList.remove("hidden", "is-error");
  } catch (error) {
    feedback.textContent = error.message;
    feedback.classList.remove("hidden");
    feedback.classList.add("is-error");
  }
});

document.querySelector("#logout-button").addEventListener("click", signOut);
loadAccount();
