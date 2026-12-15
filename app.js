const fallbackShoes = [
  {
    id: "1",
    sku: "SL-NK-PG41",
    name: "Nike Pegasus 41",
    brand: "Nike",
    category: "Futócipő",
    gender: "Unisex",
    description: "Légáteresztő hálós felsőrész és kettős Air Zoom egység a dinamikus, mindennapi aszfaltos edzésekhez.",
    price: 32990,
    oldPrice: 35990,
    stock: 18,
    sizes: [38, 39, 40, 41, 42, 43, 44, 45],
    surface: "Aszfalt",
    weightG: 268,
    dropMm: 10,
    cushioning: "Reszponzív",
    badge: "Bestseller",
    rating: 4.9,
    reviewCount: 42,
    image: "https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=900&q=80"
  },
  {
    id: 2,
    sku: "SL-AD-UB22",
    name: "Adidas Ultraboost 22",
    brand: "Adidas",
    category: "Futócipő",
    gender: "Unisex",
    description: "Kiemelkedő energia-visszanyerés BOOST középtalppal és stabil saroktámasszal a hosszabb városi távokra.",
    price: 44990,
    oldPrice: 49990,
    stock: 12,
    sizes: [39, 40, 41, 42, 43, 44, 45],
    surface: "Aszfalt",
    weightG: 310,
    dropMm: 10,
    cushioning: "Maximális",
    badge: "Akció",
    rating: 4.8,
    reviewCount: 31,
    image: "https://images.unsplash.com/photo-1608231387042-66d1773070a5?auto=format&fit=crop&w=900&q=80"
  },
  {
    id: "3",
    sku: "SL-HK-CL09",
    name: "Hoka Clifton 9",
    brand: "Hoka",
    category: "Futócipő",
    gender: "Unisex",
    description: "Pehelykönnyű EVA középtalp és Meta-Rocker geometria a gördülékeny, ízületkímélő futóélményért.",
    price: 38990,
    oldPrice: null,
    stock: 9,
    sizes: [38, 39, 40, 41, 42, 43, 44],
    surface: "Aszfalt / Vegyes",
    weightG: 248,
    dropMm: 5,
    cushioning: "Maximális",
    badge: "Pehelykönnyű",
    rating: 4.9,
    reviewCount: 27,
    image: "https://images.unsplash.com/photo-1551107696-a4b0c5a0d9a2?auto=format&fit=crop&w=900&q=80"
  },
  {
    id: "4",
    sku: "SL-AS-GK30",
    name: "Asics Gel-Kayano 30",
    brand: "Asics",
    category: "Stabil futócipő",
    gender: "Unisex",
    description: "4D Guidance System stabilitással és PureGEL csillapítással a biztos tartásért félmaratonon és maratonon is.",
    price: 52990,
    oldPrice: 57990,
    stock: 7,
    sizes: [39, 40, 41, 42, 43, 44, 46],
    surface: "Aszfalt",
    weightG: 303,
    dropMm: 10,
    cushioning: "Stabilizált",
    badge: "Pro választás",
    rating: 5.0,
    reviewCount: 19,
    image: "https://images.unsplash.com/photo-1600185365483-26d7a4cc7519?auto=format&fit=crop&w=900&q=80"
  },
  {
    id: "5",
    sku: "SL-BR-GH16",
    name: "Brooks Ghost 16",
    brand: "Brooks",
    category: "Futócipő",
    gender: "Unisex",
    description: "DNA Loft v3 nitrogénnel dúsított hab a kiegyensúlyozott átgördüléshez és mindennapi kilométergyűjtéshez.",
    price: 29990,
    oldPrice: null,
    stock: 22,
    sizes: [38, 39, 40, 41, 42, 43, 44, 45],
    surface: "Aszfalt / Park",
    weightG: 269,
    dropMm: 12,
    cushioning: "Kiegyensúlyozott",
    badge: "Ár-érték bajnok",
    rating: 4.7,
    reviewCount: 24,
    image: "https://images.unsplash.com/photo-1549298916-b41d501d3772?auto=format&fit=crop&w=900&q=80"
  },
  {
    id: "6",
    sku: "SL-SC-TR21",
    name: "Saucony Triumph 21",
    brand: "Saucony",
    category: "Futócipő",
    gender: "Unisex",
    description: "PWRRUN+ prémium párnázás és rugalmas fűzőrendszer hosszú regeneráló és tempó edzésekhez egyaránt.",
    price: 41990,
    oldPrice: 45990,
    stock: 4,
    sizes: [40, 41, 42, 43, 44, 45],
    surface: "Aszfalt / Vegyes",
    weightG: 279,
    dropMm: 10,
    cushioning: "Maximális",
    badge: "Utolsó darabok",
    rating: 4.8,
    reviewCount: 16,
    image: "https://images.unsplash.com/photo-1460353581641-37baddab0fa2?auto=format&fit=crop&w=900&q=80"
  }
];

const FREE_SHIPPING_THRESHOLD = 35000;
const STANDARD_SHIPPING_FEE = 1990;

const shoeList = document.querySelector("#shoe-list");
const loading = document.querySelector("#loading");
const errorMessage = document.querySelector("#error-message");
const productCount = document.querySelector("#product-count");
const searchInput = document.querySelector("#search-input");
const brandFilter = document.querySelector("#brand-filter");
const categoryFilter = document.querySelector("#category-filter");
const sortSelect = document.querySelector("#sort-select");
const saleFilter = document.querySelector("#sale-filter");
const emptyState = document.querySelector("#empty-state");

let cart = normalizeCart(JSON.parse(localStorage.getItem("stridelab-cart") || "[]"));
let wishlist = JSON.parse(localStorage.getItem("stridelab-wishlist") || "[]").map(String);
let allShoes = [];
let selectedShoe = null;
let selectedSize = null;
let activeQuickFilter = "all";
let appliedPromo = null;
let toastTimer = null;

function normalizeCart(rawCart) {
  if (!Array.isArray(rawCart)) return [];
  return rawCart
    .filter((entry) => entry && entry.id != null)
    .map((entry) => ({
      ...entry,
      size: Number(entry.size) || 42,
      quantity: Math.max(1, Number(entry.quantity) || 1)
    }));
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatPrice(price) {
  return `${new Intl.NumberFormat("hu-HU").format(Number(price) || 0)} Ft`;
}

function showToast(message) {
  const banner = document.querySelector("#toast-banner");
  if (!banner) return;
  banner.textContent = message;
  banner.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => banner.classList.add("hidden"), 3200);
}

async function loadShoes() {
  const endpoints = ["/api/shoes", "db.json"];
  let lastError = null;
  loading.classList.remove("hidden");

  for (const endpoint of endpoints) {
    try {
      const response = await fetch(endpoint);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      const shoes = Array.isArray(data) ? data : data.shoes || [];

      if (shoes.length > 0) {
        allShoes = shoes;
        errorMessage.classList.add("hidden");
        loading.classList.add("hidden");
        populateBrandFilter(shoes);
        populateCategoryFilter(shoes);
        renderFilteredShoes();
        renderFinderResults();
        updateWishlistBadge();
        return;
      }
    } catch (error) {
      lastError = error;
    }
  }

  console.warn("Adatbetöltés sikertelen, fallback példányok jelennek meg.", lastError);
  loading.classList.add("hidden");
  errorMessage.textContent = "A szerver nem érhető el, ezért a demo termékek látszanak.";
  errorMessage.classList.remove("hidden");
  allShoes = fallbackShoes;
  populateBrandFilter(fallbackShoes);
  populateCategoryFilter(fallbackShoes);
  renderFilteredShoes();
  renderFinderResults();
  updateWishlistBadge();
}

function getDiscountPercent(shoe) {
  if (!shoe.oldPrice || shoe.oldPrice <= shoe.price) return 0;
  return Math.round(((shoe.oldPrice - shoe.price) / shoe.oldPrice) * 100);
}

function getStockLabel(stock) {
  if (stock <= 0) return { text: "Elfogyott", cls: "out" };
  if (stock <= 5) return { text: `Utolsó ${stock} pár`, cls: "low" };
  return { text: `Raktáron (${stock} db)`, cls: "in" };
}

function renderShoes(shoes) {
  shoeList.innerHTML = "";
  productCount.textContent = `${shoes.length} darab`;
  emptyState.classList.toggle("hidden", shoes.length > 0);

  const cardsHtml = shoes.map((shoe, index) => {
    const discount = getDiscountPercent(shoe);
    const stockMeta = getStockLabel(shoe.stock ?? 15);
    const sizes = Array.isArray(shoe.sizes) && shoe.sizes.length ? shoe.sizes : [39, 40, 41, 42, 43, 44];
    const defaultSize = sizes.includes(42) ? 42 : sizes[0];
    const isSaved = wishlist.includes(String(shoe.id));
    const badgeText = shoe.badge || (discount > 0 ? `-${discount}%` : "");

    return `
      <article class="product-card" data-shoe-card="${escapeHtml(shoe.id)}" style="--stagger: ${index}">
        <div class="product-media">
          <img src="${escapeHtml(shoe.image || fallbackShoes[0].image)}" alt="${escapeHtml(shoe.name)}" loading="lazy" />
          <div class="product-media-badges">
            ${badgeText ? `<span class="media-badge">${escapeHtml(badgeText)}</span>` : ""}
            ${discount > 0 ? `<span class="discount-badge">-${discount}%</span>` : ""}
          </div>
          <button
            type="button"
            class="wishlist-card-btn ${isSaved ? "active" : ""}"
            data-wishlist-id="${escapeHtml(shoe.id)}"
            aria-label="${isSaved ? "Eltávolítás a kedvencekből" : "Hozzáadás a kedvencekhez"}"
            title="Kedvencekbe"
          >${isSaved ? "♥" : "♡"}</button>
        </div>

        <div class="product-body">
          <div class="product-top-row">
            <span class="product-tag">${escapeHtml(shoe.category)}</span>
            <span class="rating-chip" title="Vásárlói értékelés">★ ${(shoe.rating ?? 4.8).toFixed(1)} <small>(${shoe.reviewCount ?? 12})</small></span>
          </div>
          <h3>${escapeHtml(shoe.name)}</h3>
          <div class="product-meta">
            <span>${escapeHtml(shoe.brand)}</span>
            <span>•</span>
            <span>${escapeHtml(shoe.gender || "Unisex")}</span>
            <span>•</span>
            <span class="stock-inline ${stockMeta.cls}">${stockMeta.text}</span>
          </div>
          <p class="product-desc">${escapeHtml(shoe.description)}</p>

          <div class="tech-chips">
            <span>${shoe.weightG ?? 270} g</span>
            <span>${shoe.dropMm ?? 8} mm drop</span>
            <span>${escapeHtml(shoe.surface || "Aszfalt")}</span>
          </div>

          <div class="card-size-row">
            <label>
              <span>EU méret</span>
              <select class="card-size-select" data-size-for="${escapeHtml(shoe.id)}" ${(shoe.stock ?? 15) <= 0 ? "disabled" : ""}>
                ${sizes.map((s) => `<option value="${s}" ${s === defaultSize ? "selected" : ""}>EU ${s}</option>`).join("")}
              </select>
            </label>
          </div>

          <div class="product-footer">
            <div class="price-box">
              ${shoe.oldPrice ? `<span class="old-price">${formatPrice(shoe.oldPrice)}</span>` : ""}
              <span class="price">${formatPrice(shoe.price)}</span>
            </div>
            <div class="card-actions">
              <button type="button" class="details-btn" data-details-id="${escapeHtml(shoe.id)}">Részletek</button>
              <button type="button" class="buy-btn" data-id="${escapeHtml(shoe.id)}" ${(shoe.stock ?? 15) <= 0 ? "disabled" : ""}>
                ${(shoe.stock ?? 15) <= 0 ? "Elfogyott" : "Kosárba"}
              </button>
            </div>
          </div>
        </div>
      </article>
    `;
  }).join("");

  shoeList.innerHTML = cardsHtml;

  shoeList.querySelectorAll(".buy-btn").forEach((button) => {
    button.addEventListener("click", () => {
      const id = button.dataset.id;
      const sizeSelect = shoeList.querySelector(`[data-size-for="${CSS.escape(id)}"]`);
      addToCart(id, sizeSelect ? Number(sizeSelect.value) : 42);
    });
  });

  shoeList.querySelectorAll("[data-details-id]").forEach((button) => {
    button.addEventListener("click", () => openDetails(button.dataset.detailsId));
  });

  shoeList.querySelectorAll("[data-wishlist-id]").forEach((button) => {
    button.addEventListener("click", () => toggleWishlist(button.dataset.wishlistId));
  });
}

function populateBrandFilter(shoes) {
  const current = brandFilter.value;
  const brands = [...new Set(shoes.map((shoe) => shoe.brand))].sort();
  brandFilter.innerHTML = '<option value="all">Minden márka</option>';
  brands.forEach((brand) => {
    brandFilter.insertAdjacentHTML("beforeend", `<option value="${escapeHtml(brand)}">${escapeHtml(brand)}</option>`);
  });
  if (brands.includes(current)) brandFilter.value = current;
}

function populateCategoryFilter(shoes) {
  const current = categoryFilter.value;
  const categories = [...new Set(shoes.map((shoe) => shoe.category))].sort((a, b) => a.localeCompare(b, "hu"));
  categoryFilter.innerHTML = '<option value="all">Minden kategória</option>';
  categories.forEach((category) => {
    categoryFilter.insertAdjacentHTML("beforeend", `<option value="${escapeHtml(category)}">${escapeHtml(category)}</option>`);
  });
  if (categories.includes(current)) categoryFilter.value = current;
}

function renderFilteredShoes() {
  const query = searchInput.value.trim().toLowerCase();
  const selectedBrand = brandFilter.value;
  const selectedCategory = categoryFilter.value;

  const filtered = allShoes.filter((shoe) => {
    const haystack = `${shoe.name} ${shoe.brand} ${shoe.category} ${shoe.sku || ""} ${shoe.cushioning || ""}`.toLowerCase();
    const matchesQuery = haystack.includes(query);
    const matchesBrand = selectedBrand === "all" || shoe.brand === selectedBrand;
    const matchesCategory = selectedCategory === "all" || shoe.category === selectedCategory;
    const matchesSale = !saleFilter.checked || Boolean(shoe.oldPrice);

    let matchesQuick = true;
    if (activeQuickFilter === "sale") matchesQuick = Boolean(shoe.oldPrice);
    if (activeQuickFilter === "max-cushion") matchesQuick = shoe.cushioning === "Maximális";
    if (activeQuickFilter === "stable") matchesQuick = shoe.category.toLowerCase().includes("stabil") || shoe.cushioning === "Stabilizált";

    return matchesQuery && matchesBrand && matchesCategory && matchesSale && matchesQuick;
  });

  const sorted = [...filtered];
  if (sortSelect.value === "price-asc") sorted.sort((a, b) => a.price - b.price);
  if (sortSelect.value === "price-desc") sorted.sort((a, b) => b.price - a.price);
  if (sortSelect.value === "rating") sorted.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
  if (sortSelect.value === "name") sorted.sort((a, b) => a.name.localeCompare(b.name, "hu"));
  renderShoes(sorted);
}

function addToCart(id, size = 42, quantity = 1) {
  const shoe = allShoes.find((item) => String(item.id) === String(id));
  if (!shoe) return;
  if ((shoe.stock ?? 15) <= 0) {
    showToast("Ez a modell sajnos jelenleg elfogyott.");
    return;
  }

  const sizes = Array.isArray(shoe.sizes) && shoe.sizes.length ? shoe.sizes : [42];
  const chosenSize = sizes.includes(Number(size)) ? Number(size) : sizes[0];
  const existing = cart.find((entry) => String(entry.id) === String(id) && Number(entry.size) === chosenSize);

  const currentQtyForShoe = cart
    .filter((entry) => String(entry.id) === String(id))
    .reduce((sum, entry) => sum + entry.quantity, 0);

  if (currentQtyForShoe + quantity > (shoe.stock ?? 15)) {
    showToast(`Ebből a modellből maximum ${shoe.stock} pár rendelhető.`);
    return;
  }

  if (existing) existing.quantity += quantity;
  else {
    cart.push({
      id: shoe.id,
      name: shoe.name,
      brand: shoe.brand,
      price: shoe.price,
      image: shoe.image,
      size: chosenSize,
      quantity
    });
  }

  saveCart();
  renderCart();
  openCart();
  showToast(`${shoe.name} (EU ${chosenSize}) kosárba téve!`);
}

function updateCartQuantity(id, size, delta) {
  const index = cart.findIndex((item) => String(item.id) === String(id) && Number(item.size) === Number(size));
  if (index === -1) return;

  const target = cart[index];
  const shoe = allShoes.find((s) => String(s.id) === String(id));
  const nextQty = target.quantity + delta;

  if (nextQty <= 0) {
    cart.splice(index, 1);
  } else if (shoe && nextQty > (shoe.stock ?? 15)) {
    showToast(`Raktárkészlet korlát: max. ${shoe.stock} pár érhető el.`);
    return;
  } else {
    target.quantity = nextQty;
  }

  saveCart();
  renderCart();
}

function saveCart() {
  localStorage.setItem("stridelab-cart", JSON.stringify(cart));
}

async function revalidatePromoIfNeeded(subtotal) {
  if (!appliedPromo) return null;
  if (subtotal <= 0) {
    appliedPromo = null;
    return null;
  }
  try {
    const response = await fetch("/api/promo/validate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: appliedPromo.code, subtotal })
    });
    const data = await response.json();
    if (!response.ok) {
      appliedPromo = null;
      return null;
    }
    appliedPromo = data;
    return data;
  } catch {
    return appliedPromo;
  }
}

function renderShippingProgress(subtotalAfterDiscount) {
  const box = document.querySelector("#shipping-progress");
  if (!box) return;
  if (subtotalAfterDiscount <= 0) {
    box.innerHTML = `<p><strong>35 000 Ft felett</strong> a házhozszállítás teljesen díjmentes.</p>`;
    return;
  }
  if (subtotalAfterDiscount >= FREE_SHIPPING_THRESHOLD) {
    box.innerHTML = `
      <p class="shipping-unlocked">Gratulálunk! Az <strong>ingyenes kiszállítás</strong> aktiválva van.</p>
      <div class="progress-track"><div class="progress-fill" style="width: 100%"></div></div>
    `;
  } else {
    const remaining = FREE_SHIPPING_THRESHOLD - subtotalAfterDiscount;
    const percent = Math.min(100, Math.round((subtotalAfterDiscount / FREE_SHIPPING_THRESHOLD) * 100));
    box.innerHTML = `
      <p>Még <strong>${formatPrice(remaining)}</strong> az ingyenes kiszállításhoz.</p>
      <div class="progress-track"><div class="progress-fill" style="width: ${percent}%"></div></div>
    `;
  }
}

function renderCart() {
  const cartItems = document.querySelector("#cart-items");
  const itemCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const subtotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);

  const discountAmount = appliedPromo ? Math.min(appliedPromo.discountAmount, subtotal) : 0;
  const afterDiscount = Math.max(0, subtotal - discountAmount);
  const shippingSelect = document.querySelector("#checkout-shipping");
  const isPickup = shippingSelect?.value === "Személyes átvétel";
  const shippingFee = subtotal === 0 || isPickup || afterDiscount >= FREE_SHIPPING_THRESHOLD ? 0 : STANDARD_SHIPPING_FEE;
  const total = afterDiscount + shippingFee;

  document.querySelector("#cart-count").textContent = itemCount;
  document.querySelector("#cart-subtotal").textContent = formatPrice(subtotal);
  document.querySelector("#cart-shipping-fee").textContent = shippingFee === 0 ? "Ingyenes" : formatPrice(shippingFee);
  document.querySelector("#cart-total").textContent = formatPrice(total);

  const discountRow = document.querySelector("#cart-discount-row");
  if (discountAmount > 0) {
    discountRow.classList.remove("hidden");
    document.querySelector("#cart-discount").textContent = `-${formatPrice(discountAmount)} (${appliedPromo.code})`;
  } else {
    discountRow.classList.add("hidden");
  }

  renderShippingProgress(afterDiscount);

  cartItems.innerHTML = cart.length
    ? cart.map((item) => `
      <div class="cart-item">
        <img src="${escapeHtml(item.image || fallbackShoes[0].image)}" alt="${escapeHtml(item.name)}" />
        <div class="cart-item-info">
          <strong>${escapeHtml(item.name)}</strong>
          <span>Méret: EU ${item.size} • ${formatPrice(item.price)}</span>
          <div class="qty-controls">
            <button type="button" class="qty-btn" data-qty-minus="${escapeHtml(item.id)}" data-qty-size="${item.size}" aria-label="Mennyiség csökkentése">−</button>
            <span>${item.quantity}</span>
            <button type="button" class="qty-btn" data-qty-plus="${escapeHtml(item.id)}" data-qty-size="${item.size}" aria-label="Mennyiség növelése">+</button>
          </div>
        </div>
        <button type="button" class="remove-cart" data-cart-id="${escapeHtml(item.id)}" data-cart-size="${item.size}" aria-label="${escapeHtml(item.name)} törlése">×</button>
      </div>`).join("")
    : '<p class="cart-empty">A kosár jelenleg üres. Válassz futócipőt a katalógusból!</p>';

  cartItems.querySelectorAll("[data-qty-minus]").forEach((btn) => {
    btn.addEventListener("click", () => updateCartQuantity(btn.dataset.qtyMinus, btn.dataset.qtySize, -1));
  });
  cartItems.querySelectorAll("[data-qty-plus]").forEach((btn) => {
    btn.addEventListener("click", () => updateCartQuantity(btn.dataset.qtyPlus, btn.dataset.qtySize, 1));
  });
  cartItems.querySelectorAll("[data-cart-id]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const index = cart.findIndex(
        (item) => String(item.id) === btn.dataset.cartId && Number(item.size) === Number(btn.dataset.cartSize)
      );
      if (index !== -1) cart.splice(index, 1);
      saveCart();
      renderCart();
    });
  });
}

function toggleWishlist(id) {
  const strId = String(id);
  const index = wishlist.indexOf(strId);
  if (index === -1) {
    wishlist.push(strId);
    showToast("Hozzáadva a kedvencekhez.");
  } else {
    wishlist.splice(index, 1);
    showToast("Eltávolítva a kedvencekből.");
  }
  localStorage.setItem("stridelab-wishlist", JSON.stringify(wishlist));
  updateWishlistBadge();
  renderFilteredShoes();
  if (selectedShoe && String(selectedShoe.id) === strId) {
    updateDetailsWishlistButton();
  }
}

function updateWishlistBadge() {
  const badge = document.querySelector("#wishlist-count");
  if (badge) badge.textContent = wishlist.length;
}

function updateDetailsWishlistButton() {
  const btn = document.querySelector("#details-wishlist-button");
  if (!btn || !selectedShoe) return;
  const saved = wishlist.includes(String(selectedShoe.id));
  btn.textContent = saved ? "♥ Kedvencekben" : "♡ Kedvenc";
}

function renderWishlistModal() {
  const container = document.querySelector("#wishlist-items");
  const savedShoes = allShoes.filter((s) => wishlist.includes(String(s.id)));
  if (!savedShoes.length) {
    container.innerHTML = '<p class="cart-empty">Még nem mentettél el kedvenc futócipőt.</p>';
    return;
  }
  container.innerHTML = savedShoes.map((shoe) => `
    <div class="wishlist-row">
      <img src="${escapeHtml(shoe.image || fallbackShoes[0].image)}" alt="${escapeHtml(shoe.name)}" />
      <div>
        <strong>${escapeHtml(shoe.name)}</strong>
        <span>${escapeHtml(shoe.brand)} • ${formatPrice(shoe.price)}</span>
      </div>
      <div class="wishlist-row-actions">
        <button type="button" class="secondary-btn" data-wl-open="${escapeHtml(shoe.id)}">Megnézem</button>
        <button type="button" class="remove-cart" data-wl-remove="${escapeHtml(shoe.id)}" aria-label="Törlés">×</button>
      </div>
    </div>
  `).join("");

  container.querySelectorAll("[data-wl-open]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelector("#wishlist-modal").classList.add("hidden");
      openDetails(btn.dataset.wlOpen);
    });
  });
  container.querySelectorAll("[data-wl-remove]").forEach((btn) => {
    btn.addEventListener("click", () => {
      toggleWishlist(btn.dataset.wlRemove);
      renderWishlistModal();
    });
  });
}

async function loadShoeReviews(shoeId) {
  const listEl = document.querySelector("#details-reviews-list");
  listEl.innerHTML = '<p class="muted-note">Vélemények betöltése...</p>';
  try {
    const response = await fetch(`/api/shoes/${encodeURIComponent(shoeId)}/reviews`);
    if (!response.ok) throw new Error();
    const data = await response.json();
    renderReviewsList(data.reviews || []);
  } catch {
    listEl.innerHTML = '<p class="muted-note">A vélemények jelenleg offline módban nem tölthetők be.</p>';
  }
}

function renderReviewsList(reviews) {
  const listEl = document.querySelector("#details-reviews-list");
  if (!reviews.length) {
    listEl.innerHTML = '<p class="muted-note">Még nincs vélemény ehhez a modellhez. Légy te az első!</p>';
    return;
  }
  listEl.innerHTML = reviews.slice(0, 5).map((rev) => `
    <article class="review-item">
      <div class="review-item-head">
        <strong>${escapeHtml(rev.authorName)}</strong>
        <span class="review-stars">${"★".repeat(rev.rating)}${"☆".repeat(5 - rev.rating)}</span>
      </div>
      <p>${escapeHtml(rev.comment)}</p>
    </article>
  `).join("");
}

function openDetails(id) {
  selectedShoe = allShoes.find((shoe) => String(shoe.id) === String(id));
  if (!selectedShoe) return;

  const detailsImage = document.querySelector("#details-image");
  const imageFallback = document.querySelector("#details-image-fallback");
  detailsImage.src = selectedShoe.image || fallbackShoes[0].image;
  detailsImage.alt = selectedShoe.name;
  detailsImage.classList.remove("hidden");
  imageFallback.classList.add("hidden");

  const badgeEl = document.querySelector("#details-badge");
  if (selectedShoe.badge) {
    badgeEl.textContent = selectedShoe.badge;
    badgeEl.classList.remove("hidden");
  } else {
    badgeEl.classList.add("hidden");
  }

  document.querySelector("#details-category").textContent = selectedShoe.category;
  document.querySelector("#details-sku").textContent = selectedShoe.sku || `SKU-${selectedShoe.id}`;
  document.querySelector("#details-title").textContent = selectedShoe.name;
  document.querySelector("#details-meta").textContent = `${selectedShoe.brand} • ${selectedShoe.gender || "Unisex"}`;
  document.querySelector("#details-rating").innerHTML =
    `<span class="rating-chip">★ ${(selectedShoe.rating ?? 4.8).toFixed(1)}</span> <span>${selectedShoe.reviewCount ?? 12} vásárlói vélemény</span>`;
  document.querySelector("#details-description").textContent = selectedShoe.description;

  document.querySelector("#details-specs").innerHTML = `
    <div><span>Súly</span><strong>${selectedShoe.weightG ?? 270} g</strong></div>
    <div><span>Drop</span><strong>${selectedShoe.dropMm ?? 8} mm</strong></div>
    <div><span>Felület</span><strong>${escapeHtml(selectedShoe.surface || "Aszfalt")}</strong></div>
    <div><span>Csillapítás</span><strong>${escapeHtml(selectedShoe.cushioning || "Kiegyensúlyozott")}</strong></div>
  `;

  const stockMeta = getStockLabel(selectedShoe.stock ?? 15);
  const stockBadge = document.querySelector("#details-stock-badge");
  stockBadge.textContent = stockMeta.text;
  stockBadge.className = `stock-pill ${stockMeta.cls}`;

  const sizes = Array.isArray(selectedShoe.sizes) && selectedShoe.sizes.length ? selectedShoe.sizes : [39, 40, 41, 42, 43, 44];
  selectedSize = sizes.includes(42) ? 42 : sizes[0];
  const sizesWrap = document.querySelector("#details-sizes");
  sizesWrap.innerHTML = sizes.map((size) => `
    <button type="button" class="size-pill ${size === selectedSize ? "active" : ""}" data-pick-size="${size}">EU ${size}</button>
  `).join("");
  sizesWrap.querySelectorAll("[data-pick-size]").forEach((btn) => {
    btn.addEventListener("click", () => {
      selectedSize = Number(btn.dataset.pickSize);
      sizesWrap.querySelectorAll(".size-pill").forEach((el) => el.classList.remove("active"));
      btn.classList.add("active");
    });
  });

  const oldPriceEl = document.querySelector("#details-old-price");
  if (selectedShoe.oldPrice) {
    oldPriceEl.textContent = formatPrice(selectedShoe.oldPrice);
    oldPriceEl.classList.remove("hidden");
  } else {
    oldPriceEl.classList.add("hidden");
  }
  document.querySelector("#details-price").textContent = formatPrice(selectedShoe.price);

  const buyBtn = document.querySelector("#details-cart-button");
  buyBtn.disabled = (selectedShoe.stock ?? 15) <= 0;
  buyBtn.textContent = (selectedShoe.stock ?? 15) <= 0 ? "Elfogyott" : "Kosárba teszem";

  updateDetailsWishlistButton();
  document.querySelector("#review-feedback").classList.add("hidden");
  document.querySelector("#details-modal").classList.remove("hidden");
  loadShoeReviews(selectedShoe.id);
}

function matchesFinderBudget(shoe, budget) {
  if (budget === "under35") return shoe.price < 35000;
  if (budget === "mid") return shoe.price >= 35000 && shoe.price <= 45000;
  if (budget === "premium") return shoe.price > 45000;
  return true;
}

function renderFinderResults() {
  const resultsEl = document.querySelector("#finder-results");
  if (!resultsEl || !allShoes.length) return;

  const goal = document.querySelector("#finder-goal").value;
  const feel = document.querySelector("#finder-feel").value;
  const budget = document.querySelector("#finder-budget").value;

  const inBudget = allShoes.filter((shoe) => matchesFinderBudget(shoe, budget));
  if (!inBudget.length) {
    resultsEl.innerHTML = '<p class="empty-state">Nincs ebben az árkeretben elérhető modell a jelenlegi készletben. Válassz tágabb árkategóriát!</p>';
    return;
  }

  const scored = inBudget.map((shoe) => {
    let score = 0;
    const reasons = [];

    if (goal === "daily" && (shoe.weightG ?? 270) <= 280) {
      score += 3;
      reasons.push("sokoldalú napi edzőcipő");
    } else if (goal === "long" && (shoe.cushioning === "Maximális" || shoe.cushioning === "Stabilizált")) {
      score += 4;
      reasons.push("hosszabb távra tervezett talpvédelem");
    } else if (goal === "tempo" && (shoe.weightG ?? 270) <= 270) {
      score += 4;
      reasons.push("könnyű, dinamikus súly");
    }

    if (feel === "max" && shoe.cushioning === "Maximális") {
      score += 4;
      reasons.push("maximális ütéscsillapítás");
    } else if (feel === "stability" && (shoe.cushioning === "Stabilizált" || shoe.category.toLowerCase().includes("stabil"))) {
      score += 5;
      reasons.push("extra stabilitás és tartás");
    } else if (feel === "balanced" && (shoe.cushioning === "Kiegyensúlyozott" || shoe.cushioning === "Reszponzív")) {
      score += 3;
      reasons.push("kiegyensúlyozott átgördülés");
    }

    if ((shoe.stock ?? 0) > 0) score += 1;

    return { shoe, score, reason: reasons.join(", ") || "árkereten belüli ajánlott modell" };
  });

  scored.sort((a, b) => b.score - a.score || (b.shoe.rating ?? 0) - (a.shoe.rating ?? 0));
  const topTwo = scored.slice(0, 2);

  resultsEl.innerHTML = topTwo.map(({ shoe, reason }, index) => `
    <article class="finder-result-card" style="--stagger: ${index}">
      <img src="${escapeHtml(shoe.image || fallbackShoes[0].image)}" alt="${escapeHtml(shoe.name)}" />
      <div class="finder-result-body">
        <span class="finder-match-tag">Ajánlott választás • ★ ${(shoe.rating ?? 4.8).toFixed(1)}</span>
        <h3>${escapeHtml(shoe.name)}</h3>
        <p>${escapeHtml(shoe.brand)} • ${escapeHtml(reason)} (${shoe.weightG ?? 270} g)</p>
        <div class="finder-result-actions">
          <strong>${formatPrice(shoe.price)}</strong>
          <div>
            <button type="button" class="details-btn" data-finder-details="${escapeHtml(shoe.id)}">Részletek</button>
            <button type="button" class="buy-btn" data-finder-buy="${escapeHtml(shoe.id)}">Kosárba</button>
          </div>
        </div>
      </div>
    </article>
  `).join("");

  resultsEl.querySelectorAll("[data-finder-details]").forEach((btn) => {
    btn.addEventListener("click", () => openDetails(btn.dataset.finderDetails));
  });
  resultsEl.querySelectorAll("[data-finder-buy]").forEach((btn) => {
    btn.addEventListener("click", () => addToCart(btn.dataset.finderBuy, 42));
  });
}

// Event Listeners
document.querySelector("#details-image").addEventListener("error", (event) => {
  if (event.currentTarget.src !== fallbackShoes[0].image) {
    event.currentTarget.src = fallbackShoes[0].image;
    return;
  }
  event.currentTarget.classList.add("hidden");
  document.querySelector("#details-image-fallback").classList.remove("hidden");
});

searchInput.addEventListener("input", renderFilteredShoes);
brandFilter.addEventListener("change", () => {
  document.querySelectorAll("[data-brand-quick]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.brandQuick === brandFilter.value);
  });
  renderFilteredShoes();
});
categoryFilter.addEventListener("change", renderFilteredShoes);
sortSelect.addEventListener("change", renderFilteredShoes);
saleFilter.addEventListener("change", renderFilteredShoes);

document.querySelectorAll("[data-brand-quick]").forEach((button) => {
  button.addEventListener("click", () => {
    const brand = button.dataset.brandQuick;
    brandFilter.value = brand;
    document.querySelectorAll("[data-brand-quick]").forEach((b) => b.classList.remove("active"));
    button.classList.add("active");
    renderFilteredShoes();
    document.querySelector("#cipok")?.scrollIntoView({ behavior: "smooth" });
  });
});

document.querySelectorAll("[data-quick-filter]").forEach((button) => {
  button.addEventListener("click", () => {
    activeQuickFilter = button.dataset.quickFilter;
    document.querySelectorAll("[data-quick-filter]").forEach((b) => b.classList.remove("active"));
    button.classList.add("active");
    renderFilteredShoes();
  });
});

document.querySelectorAll("[data-quick-shoe]").forEach((button) => {
  button.addEventListener("click", () => openDetails(button.dataset.quickShoe));
});

document.querySelector("#finder-submit")?.addEventListener("click", renderFinderResults);
document.querySelector("#finder-goal")?.addEventListener("change", renderFinderResults);
document.querySelector("#finder-feel")?.addEventListener("change", renderFinderResults);
document.querySelector("#finder-budget")?.addEventListener("change", renderFinderResults);

function openCart() {
  document.querySelector("#cart-panel")?.classList.add("open");
  document.querySelector("#cart-backdrop")?.classList.add("open");
}

function closeCart() {
  document.querySelector("#cart-panel")?.classList.remove("open");
  document.querySelector("#cart-backdrop")?.classList.remove("open");
}

document.querySelector("#cart-button").addEventListener("click", openCart);
document.querySelector("#close-cart").addEventListener("click", closeCart);
document.querySelector("#cart-backdrop")?.addEventListener("click", closeCart);

document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  closeCart();
  document.querySelectorAll(".modal:not(.hidden)").forEach((m) => m.classList.add("hidden"));
});

document.querySelector("[data-close-modal]").addEventListener("click", () => {
  document.querySelector("#details-modal").classList.add("hidden");
});
document.querySelector("#details-modal").addEventListener("click", (event) => {
  if (event.target.id === "details-modal") event.currentTarget.classList.add("hidden");
});

document.querySelector("#details-cart-button").addEventListener("click", () => {
  if (selectedShoe) addToCart(selectedShoe.id, selectedSize || 42);
  document.querySelector("#details-modal").classList.add("hidden");
});
document.querySelector("#details-wishlist-button").addEventListener("click", () => {
  if (selectedShoe) toggleWishlist(selectedShoe.id);
});

document.querySelector("#wishlist-button")?.addEventListener("click", () => {
  renderWishlistModal();
  document.querySelector("#wishlist-modal").classList.remove("hidden");
});
document.querySelector("[data-close-wishlist]")?.addEventListener("click", () => {
  document.querySelector("#wishlist-modal").classList.add("hidden");
});
document.querySelector("#wishlist-modal")?.addEventListener("click", (event) => {
  if (event.target.id === "wishlist-modal") event.currentTarget.classList.add("hidden");
});

document.querySelectorAll("#open-track-modal, [data-open-track]").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelector("#track-modal").classList.remove("hidden");
  });
});
document.querySelector("[data-close-track]")?.addEventListener("click", () => {
  document.querySelector("#track-modal").classList.add("hidden");
});
document.querySelector("#track-modal")?.addEventListener("click", (event) => {
  if (event.target.id === "track-modal") event.currentTarget.classList.add("hidden");
});

document.querySelectorAll("[data-copy-promo]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const code = btn.dataset.copyPromo;
    navigator.clipboard?.writeText(code).catch(() => {});
    const promoInput = document.querySelector("#promo-code-input");
    if (promoInput) promoInput.value = code;
    showToast(`A(z) ${code} kuponkód vágólapra másolva!`);
  });
});

document.querySelector("#checkout-shipping")?.addEventListener("change", renderCart);

document.querySelector("#apply-promo-btn")?.addEventListener("click", async () => {
  const input = document.querySelector("#promo-code-input");
  const feedback = document.querySelector("#promo-feedback");
  const code = input.value.trim();
  const subtotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);

  if (!code) {
    appliedPromo = null;
    feedback.classList.add("hidden");
    renderCart();
    return;
  }

  try {
    const response = await fetch("/api/promo/validate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, subtotal })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Érvénytelen kuponkód.");
    appliedPromo = data;
    feedback.textContent = `Aktiválva: ${data.label} (-${formatPrice(data.discountAmount)})`;
    feedback.classList.remove("hidden", "is-error");
    renderCart();
  } catch (error) {
    appliedPromo = null;
    feedback.textContent = error.message;
    feedback.classList.remove("hidden");
    feedback.classList.add("is-error");
    renderCart();
  }
});

document.querySelector("#checkout-button").addEventListener("click", async () => {
  const feedback = document.querySelector("#cart-feedback");
  const name = document.querySelector("#checkout-name");
  const email = document.querySelector("#checkout-email");
  const phone = document.querySelector("#checkout-phone");
  const postal = document.querySelector("#checkout-postal");
  const city = document.querySelector("#checkout-city");
  const address = document.querySelector("#checkout-address");
  const shippingMethod = document.querySelector("#checkout-shipping").value;
  const paymentMethod = document.querySelector("#checkout-payment").value;
  const btn = document.querySelector("#checkout-button");

  feedback.classList.remove("is-error");

  if (!cart.length) {
    feedback.textContent = "A kosár még üres. Válasszon egy terméket a rendeléshez.";
    feedback.classList.add("is-error");
    feedback.classList.remove("hidden");
    return;
  }
  if (!name.value.trim() || !email.checkValidity()) {
    feedback.textContent = "A rendeléshez kérjük, adja meg a nevét és egy érvényes e-mail-címet.";
    feedback.classList.add("is-error");
    feedback.classList.remove("hidden");
    name.focus();
    return;
  }
  if (!phone.value.trim()) {
    feedback.textContent = "A telefonszám megadása kötelező.";
    feedback.classList.add("is-error");
    feedback.classList.remove("hidden");
    phone.focus();
    return;
  }
  if (!postal.value.trim() || !city.value.trim()) {
    feedback.textContent = "Az irányítószám és a város megadása kötelező.";
    feedback.classList.add("is-error");
    feedback.classList.remove("hidden");
    (!postal.value.trim() ? postal : city).focus();
    return;
  }
  const fullAddress = address.value.trim();
  if (!fullAddress) {
    feedback.textContent = "Az utca, házszám / átvételi pont megadása kötelező.";
    feedback.classList.add("is-error");
    feedback.classList.remove("hidden");
    address.focus();
    return;
  }

  btn.disabled = true;
  btn.textContent = "Feldolgozás...";
  try {
    const subtotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
    await revalidatePromoIfNeeded(subtotal);

    const response = await fetch("/api/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({
        customerName: name.value.trim(),
        customerEmail: email.value.trim(),
        customerPhone: phone.value.trim(),
        shippingPostal: postal.value.trim(),
        shippingCity: city.value.trim(),
        shippingAddress: fullAddress,
        shippingMethod,
        paymentMethod,
        promoCode: appliedPromo ? appliedPromo.code : "",
        items: cart.map((item) => ({
          shoeId: item.id,
          size: item.size,
          quantity: item.quantity
        }))
      })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "A rendelés leadása nem sikerült.");

    const order = data.order;
    cart = [];
    appliedPromo = null;
    document.querySelector("#promo-code-input").value = "";
    document.querySelector("#promo-feedback").classList.add("hidden");
    saveCart();
    renderCart();
    await loadShoes();

    feedback.innerHTML = `
      <strong>Rendelés rögzítve!</strong><br />
      Rendelésszám: <code>${escapeHtml(order.orderNumber)}</code><br />
      Végösszeg: ${formatPrice(order.total)} • Állapot: ${escapeHtml(order.status)}
    `;
    feedback.classList.remove("hidden", "is-error");
    showToast(`Sikeres rendelés: ${order.orderNumber}`);
  } catch (error) {
    feedback.textContent = error.message;
    feedback.classList.add("is-error");
    feedback.classList.remove("hidden");
  } finally {
    btn.disabled = false;
    btn.textContent = "Megrendelés leadása";
  }
});

document.querySelector("#review-form")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!selectedShoe) return;
  const feedback = document.querySelector("#review-feedback");
  const authorName = document.querySelector("#review-author").value.trim();
  const rating = Number(document.querySelector("#review-rating").value);
  const comment = document.querySelector("#review-comment").value.trim();

  try {
    const response = await fetch(`/api/shoes/${encodeURIComponent(selectedShoe.id)}/reviews`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ authorName, rating, comment })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Nem sikerült elmenteni a véleményt.");

    feedback.textContent = "Köszönjük! Az értékelésed megjelent a terméklapon.";
    feedback.classList.remove("hidden", "is-error");
    event.currentTarget.reset();
    await loadShoes();
    const updated = allShoes.find((s) => String(s.id) === String(selectedShoe.id));
    if (updated) {
      selectedShoe = updated;
      document.querySelector("#details-rating").innerHTML =
        `<span class="rating-chip">★ ${(updated.rating ?? 5).toFixed(1)}</span> <span>${updated.reviewCount ?? 1} vásárlói vélemény</span>`;
    }
    await loadShoeReviews(selectedShoe.id);
  } catch (error) {
    feedback.textContent = error.message;
    feedback.classList.remove("hidden");
    feedback.classList.add("is-error");
  }
});

document.querySelector("#track-form")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const orderNumber = document.querySelector("#track-order-number").value.trim();
  const email = document.querySelector("#track-email").value.trim();
  const resultEl = document.querySelector("#track-result");

  resultEl.classList.remove("hidden");
  resultEl.innerHTML = '<p class="muted-note">Keresés...</p>';
  try {
    const response = await fetch(
      `/api/orders/track?orderNumber=${encodeURIComponent(orderNumber)}&email=${encodeURIComponent(email)}`
    );
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Nem található rendelés.");
    const o = data.order;
    resultEl.innerHTML = `
      <div class="track-card">
        <div class="track-card-head">
          <strong>${escapeHtml(o.orderNumber)}</strong>
          <span class="status-pill">${escapeHtml(o.status)}</span>
        </div>
        <p><strong>Megrendelő:</strong> ${escapeHtml(o.customerName)}</p>
        <p><strong>Szállítás:</strong> ${escapeHtml(o.shippingMethod)} — ${escapeHtml(o.shippingPostal)} ${escapeHtml(o.shippingCity)} ${escapeHtml(o.shippingAddress)}</p>
        <ul class="track-items">
          ${o.items.map((item) => `<li>${escapeHtml(item.shoeName)} (EU ${item.size}) × ${item.quantity} — ${formatPrice(item.unitPrice * item.quantity)}</li>`).join("")}
        </ul>
        <p class="track-total"><strong>Végösszeg:</strong> ${formatPrice(o.total)}</p>
      </div>
    `;
  } catch (error) {
    resultEl.innerHTML = `<p class="auth-feedback is-error">${escapeHtml(error.message)}</p>`;
  }
});

document.querySelector("#contact-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const feedback = document.querySelector("#contact-feedback");
  const payload = {
    name: document.querySelector("#contact-name").value.trim(),
    email: document.querySelector("#contact-email").value.trim(),
    company: document.querySelector("#contact-company")?.value.trim() || "",
    topic: document.querySelector("#contact-topic")?.value || "Egyéni ajánlatkérés",
    message: document.querySelector("#contact-message").value.trim()
  };

  try {
    const response = await fetch("/api/inquiries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Nem sikerült elküldeni az ajánlatkérést.");
    feedback.textContent = `Köszönjük, ${payload.name}! Üzenetét #${data.inquiry.id} azonosítóval rögzítettük, hamarosan jelentkezünk.`;
    feedback.classList.remove("hidden", "is-error");
    form.reset();
  } catch (error) {
    feedback.textContent = error.message;
    feedback.classList.remove("hidden");
    feedback.classList.add("is-error");
  }
});

document.querySelector("#newsletter-form")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const emailInput = document.querySelector("#newsletter-email");
  const feedback = document.querySelector("#newsletter-feedback");
  try {
    const response = await fetch("/api/newsletter", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: emailInput.value.trim() })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Sikertelen feliratkozás.");
    feedback.textContent = data.message;
    feedback.classList.remove("hidden", "is-error");
    emailInput.value = "";
  } catch (error) {
    feedback.textContent = error.message;
    feedback.classList.remove("hidden");
    feedback.classList.add("is-error");
  }
});

document.querySelector("#mobile-menu-toggle")?.addEventListener("click", (event) => {
  const mobileNav = document.querySelector("#mobile-nav");
  const expanded = mobileNav.classList.toggle("hidden") === false;
  event.currentTarget.setAttribute("aria-expanded", String(expanded));
});

// Pre-fill checkout fields if user is signed in
fetch("/api/auth/me", { credentials: "same-origin" })
  .then((r) => r.json())
  .then(({ user }) => {
    if (!user) return;
    const nameEl = document.querySelector("#checkout-name");
    const emailEl = document.querySelector("#checkout-email");
    const reviewAuthor = document.querySelector("#review-author");
    if (nameEl && !nameEl.value) nameEl.value = user.displayName || "";
    if (emailEl && !emailEl.value) emailEl.value = user.email || "";
    if (reviewAuthor && !reviewAuthor.value) reviewAuthor.value = user.displayName || "";
  })
  .catch(() => {});

function setupScrollReveals() {
  const targets = document.querySelectorAll(
    ".brand-strip, #cipok, #valaszto, #jellemzok, .promo, #kapcsolat, .site-footer"
  );
  if (!targets.length) return;
  document.documentElement.classList.add("js-motion");

  targets.forEach((el) => {
    el.classList.add("reveal-section");
    if (el.getBoundingClientRect().top < window.innerHeight * 0.92) {
      el.classList.add("is-visible");
    }
  });

  if (!("IntersectionObserver" in window)) {
    targets.forEach((el) => el.classList.add("is-visible"));
    return;
  }

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.08, rootMargin: "0px 0px -40px 0px" }
  );

  targets.forEach((el) => {
    if (!el.classList.contains("is-visible")) observer.observe(el);
  });
}

setupScrollReveals();
renderCart();
loadShoes();
