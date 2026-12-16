<script setup>
import { computed, onMounted, reactive, ref } from "vue";

const path = window.location.pathname;
const page = path === "/admin" ? "admin" : path === "/account" ? "account" : path === "/login" || path === "/admin/login" ? "login" : path === "/register" ? "register" : path === "/about" ? "about" : "home";
const isAdminLogin = path === "/admin/login";
const shoes = ref([]);
const user = ref(null);
const orders = ref([]);
const inquiries = ref([]);
const stats = ref(null);
const loading = ref(true);
const error = ref("");
const feedback = ref("");
const search = ref("");
const brand = ref("all");
const category = ref("all");
const sort = ref("default");
const quickFilter = ref("all");
const saleOnly = ref(false);
const mobileMenu = ref(false);
const wishlist = ref(JSON.parse(localStorage.getItem("stridelab-wishlist") || "[]").map(String));
const cart = ref(normalizeCart(JSON.parse(localStorage.getItem("stridelab-cart") || "[]")));
const cartOpen = ref(false);
const trackingOpen = ref(false);
const selectedShoe = ref(null);
const shoeReviews = ref([]);
const reviewForm = reactive({ authorName: "", rating: 5, comment: "" });
const promoCode = ref("");
const appliedPromo = ref(null);
const trackingForm = reactive({ orderNumber: "", email: "" });
const authForm = reactive({ displayName: "", email: "", password: "" });
const profileName = ref("");
const inquiryForm = reactive({ name: "", email: "", company: "", topic: "Egyéni ajánlatkérés", message: "" });
const newsletterEmail = ref("");
const orderForm = reactive({ customerName: "", customerEmail: "", customerPhone: "", shippingPostal: "", shippingCity: "", shippingAddress: "", shippingMethod: "Házhozszállítás", paymentMethod: "Utánvét", note: "" });
const productForm = reactive({ name: "", brand: "", category: "Futócipő", price: "", oldPrice: "", stock: "15", image: "", description: "" });
const editingId = ref(null);
const statusOptions = ["Új", "Feldolgozás alatt", "Kiszállítás alatt", "Teljesítve", "Törölve"];
const FREE_SHIPPING = 35000;

function normalizeCart(entries) {
  return Array.isArray(entries) ? entries.filter((entry) => entry && entry.id != null).map((entry) => ({ ...entry, size: Number(entry.size) || 42, quantity: Math.max(1, Number(entry.quantity) || 1) })) : [];
}
function price(value) { return `${new Intl.NumberFormat("hu-HU").format(Number(value) || 0)} Ft`; }
function byId(id) { return shoes.value.find((shoe) => String(shoe.id) === String(id)); }
function itemName(item) { return item.shoeName || byId(item.id)?.name || "Termék"; }
const brands = computed(() => [...new Set(shoes.value.map((shoe) => shoe.brand))].sort());
const categories = computed(() => [...new Set(shoes.value.map((shoe) => shoe.category))].sort());
const filteredShoes = computed(() => {
  let result = shoes.value.filter((shoe) => {
    const haystack = `${shoe.name} ${shoe.brand} ${shoe.category} ${shoe.sku || ""}`.toLowerCase();
    const matchesQuick = quickFilter.value === "sale" ? shoe.oldPrice > shoe.price : quickFilter.value === "max-cushion" ? /maxim/i.test(shoe.cushioning || "") : quickFilter.value === "stable" ? /stabil/i.test(`${shoe.category} ${shoe.cushioning}`) : true;
    return haystack.includes(search.value.toLowerCase()) && (brand.value === "all" || shoe.brand === brand.value) && (category.value === "all" || shoe.category === category.value) && (!saleOnly.value || shoe.oldPrice > shoe.price) && matchesQuick;
  });
  if (sort.value === "rating") result = [...result].sort((a, b) => b.rating - a.rating);
  if (sort.value === "price-asc") result = [...result].sort((a, b) => a.price - b.price);
  if (sort.value === "price-desc") result = [...result].sort((a, b) => b.price - a.price);
  if (sort.value === "name") result = [...result].sort((a, b) => a.name.localeCompare(b.name, "hu"));
  return result;
});
const cartCount = computed(() => cart.value.reduce((sum, item) => sum + item.quantity, 0));
const subtotal = computed(() => cart.value.reduce((sum, item) => sum + (Number(byId(item.id)?.price ?? item.price) * item.quantity), 0));
const discount = computed(() => Math.min(subtotal.value, Number(appliedPromo.value?.discountAmount || 0)));
const shipping = computed(() => subtotal.value >= FREE_SHIPPING || subtotal.value === 0 ? 0 : 1990);
const total = computed(() => Math.max(0, subtotal.value - discount.value + shipping.value));

async function api(url, options = {}) {
  const response = await fetch(url, { credentials: "same-origin", ...options, headers: { ...(options.body ? { "Content-Type": "application/json" } : {}), ...options.headers } });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || "A kérés nem sikerült.");
  return body;
}
function saveCart() { localStorage.setItem("stridelab-cart", JSON.stringify(cart.value)); }
function saveWishlist() { localStorage.setItem("stridelab-wishlist", JSON.stringify(wishlist.value)); }
function scrollToCatalog() { document.querySelector("#cipok")?.scrollIntoView({ behavior: "smooth" }); }
function toggleTheme() {
  const theme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = theme;
  localStorage.setItem("stridelab-theme", theme);
}
function addSelectedShoe(shoe, event) {
  const size = event.currentTarget.closest(".product-card")?.querySelector(".card-size-row select")?.value || 42;
  addToCart(shoe, size);
}
function addToCart(shoe, size) {
  if (!shoe || shoe.stock <= 0) return;
  const existing = cart.value.find((item) => String(item.id) === String(shoe.id) && item.size === Number(size));
  if (existing) existing.quantity = Math.min(shoe.stock, existing.quantity + 1);
  else cart.value.push({ id: shoe.id, size: Number(size), quantity: 1, price: shoe.price });
  saveCart();
  feedback.value = `${shoe.name} bekerült a kosárba.`;
  window.setTimeout(() => { feedback.value = ""; }, 2500);
}
function changeQuantity(item, amount) {
  item.quantity = Math.max(1, Math.min(Number(byId(item.id)?.stock || 99), item.quantity + amount));
  saveCart();
}
function removeCartItem(item) { cart.value = cart.value.filter((entry) => entry !== item); saveCart(); }
function toggleWishlist(id) {
  const key = String(id);
  wishlist.value = wishlist.value.includes(key) ? wishlist.value.filter((entry) => entry !== key) : [...wishlist.value, key];
  saveWishlist();
}
async function openShoe(shoe) {
  selectedShoe.value = shoe;
  shoeReviews.value = [];
  Object.assign(reviewForm, { authorName: user.value?.displayName || "", rating: 5, comment: "" });
  try { shoeReviews.value = (await api(`/api/shoes/${encodeURIComponent(shoe.id)}/reviews`)).reviews || []; }
  catch (reason) { error.value = reason.message; }
}
async function submitReview() {
  try {
    await api(`/api/shoes/${encodeURIComponent(selectedShoe.value.id)}/reviews`, { method: "POST", body: JSON.stringify(reviewForm) });
    shoeReviews.value = (await api(`/api/shoes/${encodeURIComponent(selectedShoe.value.id)}/reviews`)).reviews || [];
    await loadShoes();
    selectedShoe.value = byId(selectedShoe.value.id);
    Object.assign(reviewForm, { authorName: user.value?.displayName || "", rating: 5, comment: "" });
    feedback.value = "Köszönjük az értékelést!";
  } catch (reason) { error.value = reason.message; }
}
async function loadShoes() { shoes.value = await api("/api/shoes"); }
async function loadUser() { user.value = (await api("/api/auth/me")).user; }
async function submitAuth() {
  error.value = "";
  try {
    if (page === "register") {
      await api("/api/auth/register", { method: "POST", body: JSON.stringify(authForm) });
      window.location.assign("/account");
      return;
    }
    const result = await api("/api/auth/login", { method: "POST", body: JSON.stringify({ email: authForm.email, password: authForm.password }) });
    if (isAdminLogin && result.user?.role !== "admin") {
      await api("/api/auth/logout", { method: "POST" });
      throw new Error("Ehhez az útvonalhoz adminisztrátori fiók szükséges.");
    }
    const next = new URLSearchParams(location.search).get("next");
    window.location.assign(next === "/admin" && result.user.role === "admin" ? "/admin" : result.user.role === "admin" ? "/admin" : "/account");
  } catch (reason) { error.value = reason.message; }
}
async function signOut() { await api("/api/auth/logout", { method: "POST" }); window.location.assign("/"); }
async function saveProfile() {
  try { user.value = (await api("/api/auth/me", { method: "PATCH", body: JSON.stringify({ displayName: profileName.value }) })).user; feedback.value = "A profilnév frissült."; }
  catch (reason) { error.value = reason.message; }
}
async function validatePromo() {
  try { appliedPromo.value = await api("/api/promo/validate", { method: "POST", body: JSON.stringify({ code: promoCode.value, subtotal: subtotal.value }) }); }
  catch (reason) { error.value = reason.message; }
}
async function placeOrder() {
  error.value = "";
  try {
    const result = await api("/api/orders", { method: "POST", body: JSON.stringify({ ...orderForm, subtotal: subtotal.value, promoCode: appliedPromo.value?.code || "", items: cart.value.map((item) => ({ shoeId: item.id, size: item.size, quantity: item.quantity })) }) });
    cart.value = [];
    saveCart();
    cartOpen.value = false;
    feedback.value = `Köszönjük! Rendelésed száma: ${result.order.orderNumber}`;
  } catch (reason) { error.value = reason.message; }
}
async function trackOrder() {
  try {
    const result = await api(`/api/orders/track?orderNumber=${encodeURIComponent(trackingForm.orderNumber)}&email=${encodeURIComponent(trackingForm.email)}`);
    feedback.value = `Rendelés állapota: ${result.order.status}`;
    trackingOpen.value = false;
  } catch (reason) { error.value = reason.message; }
}
async function sendInquiry() {
  try { await api("/api/inquiries", { method: "POST", body: JSON.stringify(inquiryForm) }); feedback.value = "Köszönjük, hamarosan felvesszük veled a kapcsolatot."; Object.assign(inquiryForm, { name: "", email: "", company: "", topic: "Egyéni ajánlatkérés", message: "" }); }
  catch (reason) { error.value = reason.message; }
}
async function subscribe() {
  try { const result = await api("/api/newsletter", { method: "POST", body: JSON.stringify({ email: newsletterEmail.value }) }); feedback.value = result.message; newsletterEmail.value = ""; }
  catch (reason) { error.value = reason.message; }
}
async function loadAdmin() {
  const [statsResult, shoesResult, orderResult, inquiryResult] = await Promise.all([api("/api/admin/stats"), api("/api/shoes"), api("/api/orders"), api("/api/inquiries")]);
  stats.value = statsResult; shoes.value = shoesResult; orders.value = orderResult.orders || []; inquiries.value = inquiryResult.inquiries || [];
}
function editProduct(shoe) {
  editingId.value = shoe.id;
  Object.assign(productForm, { name: shoe.name, brand: shoe.brand, category: shoe.category, price: shoe.price, oldPrice: shoe.oldPrice ?? "", stock: shoe.stock, image: shoe.image, description: shoe.description });
  document.querySelector("#product-editor")?.scrollIntoView({ behavior: "smooth" });
}
function clearProductForm() { editingId.value = null; Object.assign(productForm, { name: "", brand: "", category: "Futócipő", price: "", oldPrice: "", stock: "15", image: "", description: "" }); }
async function saveProduct() {
  try {
    const payload = { ...productForm, price: Number(productForm.price), oldPrice: productForm.oldPrice === "" ? null : Number(productForm.oldPrice), stock: Number(productForm.stock) };
    if (editingId.value == null) await api("/api/shoes", { method: "POST", body: JSON.stringify(payload) });
    else await api(`/api/shoes/${encodeURIComponent(editingId.value)}`, { method: "PUT", body: JSON.stringify(payload) });
    await loadAdmin(); clearProductForm(); feedback.value = "A termék mentése sikeres.";
  } catch (reason) { error.value = reason.message; }
}
async function deleteProduct(shoe) {
  if (!window.confirm(`Biztosan törlöd ezt a terméket: ${shoe.name}?`)) return;
  try { await api(`/api/shoes/${encodeURIComponent(shoe.id)}`, { method: "DELETE" }); await loadAdmin(); }
  catch (reason) { error.value = reason.message; }
}
async function updateOrder(order, status) {
  try { await api(`/api/orders/${order.id}/status`, { method: "PATCH", body: JSON.stringify({ status }) }); await loadAdmin(); }
  catch (reason) { error.value = reason.message; }
}
async function updateInquiry(inquiry, status) {
  try { await api(`/api/inquiries/${inquiry.id}`, { method: "PATCH", body: JSON.stringify({ status }) }); await loadAdmin(); }
  catch (reason) { error.value = reason.message; }
}

onMounted(async () => {
  document.documentElement.dataset.theme = localStorage.getItem("stridelab-theme") || "light";
  try {
    if (page === "login" || page === "register" || page === "account" || page === "admin") await loadUser();
    if (page === "admin" && user.value?.role !== "admin") { window.location.replace(user.value ? "/account" : "/admin/login"); return; }
    if (page === "account" && !user.value) { window.location.replace("/login?next=%2Faccount"); return; }
    if (page === "admin") await loadAdmin();
    else if (page === "account") {
      const [orderResult, shoeResult] = await Promise.all([api("/api/orders"), api("/api/shoes")]);
      orders.value = orderResult.orders || []; shoes.value = shoeResult; profileName.value = user.value.displayName || "";
      if (user.value.role === "admin") document.title = "StrideLab | Fiókom";
    } else await loadShoes();
  } catch (reason) { error.value = reason.message; }
  finally { loading.value = false; }
});
</script>

<template>
  <div class="announcement-bar">
    <div class="container announcement-wrap">
      <p><strong>Ingyenes kiszállítás 35 000 Ft felett</strong> · 30 napos futópróba-garancia · Kupon: <button class="promo-copy-chip" type="button" @click="promoCode='STRIDE10'; cartOpen=true">STRIDE10 (-10%)</button></p>
      <div class="announcement-actions"><button class="announcement-link" @click="trackingOpen=true">Rendeléskövetés</button><a class="announcement-link" href="/#kapcsolat">Céges / Klub ajánlat</a></div>
    </div>
  </div>
  <header class="site-header">
    <div class="container nav-wrap">
      <a class="brand" href="/"><img class="brand-mark" src="/cipo_logo.png" alt=""/>Stride<span>Lab</span></a>
      <nav class="main-nav" aria-label="Fő navigáció"><a href="/">Főoldal</a><a href="/#cipok">Katalógus</a><a href="/#valaszto">Cipőválasztó</a><a href="/#jellemzok">Előnyök</a><a href="/about">Rólunk</a><a href="/#kapcsolat">Kapcsolat</a></nav>
      <div class="nav-actions">
        <a class="account-nav-link" :href="user ? '/account' : '/login'">{{ user?.role === 'admin' ? 'Fiók' : user?.displayName || 'Belépés' }}</a>
        <a v-if="user?.role==='admin' && page !== 'admin'" class="admin-nav-link" href="/admin">Admin</a>
        <button class="icon-pill-btn" type="button" aria-label="Kedvencek" @click="scrollToCatalog">♡ <span class="pill-label">Kedvencek</span><span class="count-badge">{{ wishlist.length }}</span></button>
        <button class="nav-button" type="button" @click="cartOpen=true">Kosár <span>{{ cartCount }}</span></button>
        <button class="theme-toggle" type="button" aria-label="Éjszakai mód váltása" @click="toggleTheme">Éjszakai mód</button>
        <button class="mobile-menu-btn" type="button" :aria-expanded="mobileMenu" aria-label="Menü megnyitása" @click="mobileMenu=!mobileMenu">☰</button>
      </div>
    </div>
    <nav class="mobile-nav" :class="{hidden:!mobileMenu}" aria-label="Mobil navigáció"><a href="/" @click="mobileMenu=false">Főoldal</a><a href="/#cipok" @click="mobileMenu=false">Katalógus</a><a href="/#valaszto" @click="mobileMenu=false">Cipőválasztó</a><a href="/#jellemzok" @click="mobileMenu=false">Előnyök</a><a href="/about" @click="mobileMenu=false">Rólunk</a><a href="/#kapcsolat" @click="mobileMenu=false">Kapcsolat</a><a class="mobile-account-link" :href="user?'/account':'/login'" @click="mobileMenu=false">{{ user?.displayName||'Belépés / Fiók' }}</a><a v-if="user?.role==='admin'" class="mobile-account-link" href="/admin" @click="mobileMenu=false">Admin felület</a><button type="button" class="mobile-nav-btn" @click="trackingOpen=true;mobileMenu=false">Rendeléskövetés</button></nav>
  </header>
  <main>
    <div v-if="error" class="container error-box" role="alert">{{ error }} <button type="button" @click="error=''">Bezárás</button></div>
    <div v-if="feedback" class="container success-banner" role="status">{{ feedback }} <button type="button" @click="feedback=''">×</button></div>
    <div v-if="loading" class="container loading-box">Betöltés…</div>

    <template v-if="page==='home'">
      <section class="hero"><div class="container hero-grid"><div class="hero-copy"><p class="eyebrow">2026 Tavasz–Nyár Kollekció · Hivatalos márkakereskedés</p><h1>Futás, amely minden lépésnél továbbvisz.</h1><p class="lead">Laborban tesztelt futócipők városi tempóhoz, félmaratonhoz és mindennapi kilométerekhez — azonnali raktárkészletről.</p><div class="hero-actions"><a class="primary-btn" href="#cipok">Kollekció megtekintése</a><a class="secondary-btn" href="#valaszto">Cipőválasztó</a></div><ul class="hero-stats"><li><strong>12 400+</strong><span>aktív magyar futó</span></li><li><strong>4.9 / 5</strong><span>igazolt értékelés</span></li><li><strong>48 óra</strong><span>expressz szállítás</span></li><li><strong>30 nap</strong><span>futópróba-garancia</span></li></ul></div><div class="hero-visual"><div class="shoe-card-visual"><div class="badge">Találd meg a következő kedvenced</div><img src="https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=900&q=80" alt="Piros futócipő"/><div class="hero-floating-card"><strong>StrideLab Futólabor</strong><span>Megbízható felszerelés minden távra.</span></div></div></div></div></section>
      <section class="brand-strip"><div class="container brand-strip-inner"><span class="brand-strip-label">Márkák:</span><div class="brand-pills"><button v-for="item in ['all',...brands]" :key="item" class="brand-pill" :class="{active:brand===item}" @click="brand=item;scrollToCatalog()">{{ item==='all'?'Összes':item }}</button></div></div></section>
      <section id="cipok" class="catalog container">
        <div class="section-heading split"><div><p class="eyebrow dark">Raktárról, azonnal</p><h2>Futócipő katalógus</h2></div><span class="product-count">{{ filteredShoes.length }} darab</span></div>
        <div class="quick-tabs"><button v-for="filter in [{id:'all',label:'Mind'},{id:'sale',label:'Akciós'},{id:'max-cushion',label:'Extra csillapítás'},{id:'stable',label:'Stabil'}]" :key="filter.id" class="quick-tab" :class="{active:quickFilter===filter.id}" @click="quickFilter=filter.id">{{ filter.label }}</button></div>
        <div class="catalog-controls"><label>Keresés<input v-model="search" type="search" placeholder="Modell, márka, kategória vagy SKU…"/></label><label>Márka<select v-model="brand"><option value="all">Minden márka</option><option v-for="item in brands" :key="item">{{ item }}</option></select></label><label>Kategória<select v-model="category"><option value="all">Minden kategória</option><option v-for="item in categories" :key="item">{{ item }}</option></select></label><label>Rendezés<select v-model="sort"><option value="default">Alapértelmezett</option><option value="rating">Értékelés</option><option value="price-asc">Ár: növekvő</option><option value="price-desc">Ár: csökkenő</option><option value="name">Név szerint</option></select></label><label class="checkbox-label"><input v-model="saleOnly" type="checkbox"/>Csak akciós</label></div>
        <div class="product-grid" aria-live="polite"><article v-for="shoe in filteredShoes" :key="shoe.id" class="product-card"><div class="product-media"><img :src="shoe.image" :alt="shoe.name" loading="lazy"/><div class="product-media-badges"><span v-if="shoe.badge" class="media-badge">{{ shoe.badge }}</span></div><button class="wishlist-card-btn" :class="{active:wishlist.includes(String(shoe.id))}" type="button" @click="toggleWishlist(shoe.id)">{{ wishlist.includes(String(shoe.id))?'♥':'♡' }}</button></div><div class="product-body"><div class="product-top-row"><span class="product-tag">{{ shoe.category }}</span><span class="rating-chip">★ {{ Number(shoe.rating||4.8).toFixed(1) }} <small>({{ shoe.reviewCount||0 }})</small></span></div><h3>{{ shoe.name }}</h3><div class="product-meta"><span>{{ shoe.brand }}</span><span>·</span><span>{{ shoe.gender||'Unisex' }}</span><span>·</span><span :class="['stock-inline',shoe.stock<=5?'low':'in']">{{ shoe.stock>0?`Raktáron (${shoe.stock} db)`:'Elfogyott' }}</span></div><p class="product-desc">{{ shoe.description }}</p><div class="tech-chips"><span>{{ shoe.weightG||270 }} g</span><span>{{ shoe.dropMm||8 }} mm drop</span><span>{{ shoe.surface||'Aszfalt' }}</span></div><div class="card-size-row"><label>EU méret<select :id="`size-${shoe.id}`" :disabled="shoe.stock<=0"><option v-for="size in (shoe.sizes?.length?shoe.sizes:[39,40,41,42,43,44])" :key="size" :value="size">EU {{ size }}</option></select></label></div><div class="product-footer"><div class="price-box"><span v-if="shoe.oldPrice" class="old-price">{{ price(shoe.oldPrice) }}</span><span class="price">{{ price(shoe.price) }}</span></div><div class="card-actions"><button class="details-btn" @click="openShoe(shoe)">Részletek</button><button class="buy-btn" :disabled="shoe.stock<=0" @click="addSelectedShoe(shoe,$event)">Kosárba</button></div></div></div></article></div>
        <p v-if="!filteredShoes.length&&!loading" class="empty-state">Nincs a feltételeknek megfelelő termék.</p>
      </section>
      <section id="valaszto" class="finder-section container"><div class="finder-card"><div class="finder-header"><div><p class="eyebrow dark">Interaktív futólabor</p><h2>Találd meg a hozzád illő cipőt</h2><p class="finder-sub">Válassz futási stílust, és szűrd a kínálatot.</p></div></div><div class="finder-options"><button class="secondary-btn" @click="quickFilter='max-cushion';scrollToCatalog()">Maximális csillapítás</button><button class="secondary-btn" @click="quickFilter='stable';scrollToCatalog()">Stabil tartás</button><button class="secondary-btn" @click="quickFilter='all';scrollToCatalog()">Minden modell</button></div></div></section>
      <section id="jellemzok" class="container feature-section"><div class="section-heading"><p class="eyebrow dark">StrideLab garancia</p><h2>Futásra tervezve, rád szabva</h2></div><div class="feature-grid"><article><h3>30 napos próba</h3><p>Próbáld ki az új cipőd, és találd meg a biztos választást.</p></article><article><h3>Gyors szállítás</h3><p>Raktáron lévő modelleket akár 48 órán belül kézhez kapsz.</p></article><article><h3>Szakértői választás</h3><p>Átlátható műszaki adatok segítenek a döntésben.</p></article></div></section>
      <section id="kapcsolat" class="container contact-section"><div class="section-heading"><p class="eyebrow dark">Kluboknak és cégeknek</p><h2>Kérj egyedi ajánlatot</h2></div><form class="contact-form" @submit.prevent="sendInquiry"><label>Név<input v-model="inquiryForm.name" required/></label><label>E-mail<input v-model="inquiryForm.email" type="email" required/></label><label>Cég / klub<input v-model="inquiryForm.company"/></label><label>Téma<select v-model="inquiryForm.topic"><option>Egyéni ajánlatkérés</option><option>Klubcsomag</option><option>Céges együttműködés</option></select></label><label class="full-width">Üzenet<textarea v-model="inquiryForm.message" minlength="5" required rows="4"></textarea></label><button class="primary-btn" type="submit">Ajánlatot kérek</button></form></section>
      <section class="newsletter-section"><div class="container"><h2>StrideLab Futóklub</h2><p>Iratkozz fel, és megkapod a STRIDE10 kuponkódot.</p><form @submit.prevent="subscribe"><input v-model="newsletterEmail" type="email" required placeholder="E-mail címed"/><button class="primary-btn">Feliratkozom</button></form></div></section>
    </template>

    <section v-else-if="page==='login'||page==='register'" class="container auth-page"><div class="auth-card"><p class="eyebrow dark">StrideLab fiók</p><h1>{{ page==='register'?'Fiók létrehozása':isAdminLogin?'Adminisztrátori belépés':'Üdv újra!' }}</h1><p>{{ page==='register'?'Regisztrálj a rendeléseid követéséhez.':isAdminLogin?'Ez a belépési útvonal kizárólag admin szerepkörű fiókot fogad el.':'Lépj be a fiókodba.' }}</p><form class="auth-form" @submit.prevent="submitAuth"><label v-if="page==='register'">Teljes név<input v-model="authForm.displayName" required maxlength="80" autocomplete="name"/></label><label>E-mail cím<input v-model="authForm.email" type="email" required autocomplete="email"/></label><label>Jelszó<input v-model="authForm.password" type="password" required :minlength="page==='register'?12:undefined" autocomplete="current-password"/></label><button class="primary-btn" type="submit">{{ page==='register'?'Regisztráció':'Bejelentkezés' }}</button></form><p v-if="page==='login'">Még nincs fiókod? <a href="/register">Regisztrálj</a></p><p v-else>Van már fiókod? <a href="/login">Bejelentkezés</a></p></div></section>

    <section v-else-if="page==='account'" class="container account-page"><p class="eyebrow dark">Személyes fiók</p><h1>Szia, {{ user?.displayName }}!</h1><div class="account-panel"><h2>Profil adatai</h2><p>{{ user?.email }} · {{ user?.role==='admin'?'Adminisztrátor':'Vásárló' }}</p><form class="inline-form" @submit.prevent="saveProfile"><label>Megjelenített név<input v-model="profileName" required maxlength="80"/></label><button class="primary-btn">Név mentése</button></form><button class="secondary-btn" @click="signOut">Kijelentkezés</button><a v-if="user?.role==='admin'" class="secondary-btn" href="/admin">Admin felület</a></div><div class="account-panel"><h2>Rendeléseim</h2><p v-if="!orders.length">Még nincs leadott rendelésed.</p><article v-for="order in orders" :key="order.id" class="order-card"><div class="order-card-head"><strong>{{ order.orderNumber }}</strong><span class="status-pill">{{ order.status }}</span></div><div v-for="item in order.items" :key="`${item.shoeId}-${item.size}`" class="order-item-row"><span>{{ item.shoeName }} (EU {{ item.size }}) × {{ item.quantity }}</span><strong>{{ price(item.unitPrice*item.quantity) }}</strong></div><div class="order-card-foot"><span>{{ new Date(order.createdAt).toLocaleString('hu-HU') }}</span><strong>{{ price(order.total) }}</strong></div></article></div><div class="account-panel"><h2>Kedvencek</h2><p v-if="!wishlist.length">Nincsenek elmentett kedvencek.</p><div v-for="id in wishlist" :key="id" class="order-item-row"><span>{{ byId(id)?.name||'Nem elérhető termék' }}</span><strong>{{ byId(id)?price(byId(id).price):'' }}</strong></div></div></section>

    <section v-else-if="page==='admin'" class="container admin-page"><p class="eyebrow dark">StrideLab kezelőfelület</p><h1>Admin irányítópult</h1><div v-if="stats" class="admin-kpis"><article><span>Árbevétel</span><strong>{{ price(stats.totalRevenue) }}</strong></article><article><span>Rendelések</span><strong>{{ stats.orderCount }}</strong></article><article><span>Aktív rendelések</span><strong>{{ stats.activeOrders }}</strong></article><article><span>Alacsony készlet</span><strong>{{ stats.lowStockShoes }}</strong></article><article><span>Termékek</span><strong>{{ stats.totalShoes }}</strong></article><article><span>Nyitott ajánlatok</span><strong>{{ stats.openInquiries }}</strong></article></div><div id="product-editor" class="account-panel"><h2>{{ editingId==null?'Új termék':'Termék módosítása' }}</h2><form class="admin-product-form" @submit.prevent="saveProduct"><label>Terméknév<input v-model="productForm.name" required/></label><label>Márka<input v-model="productForm.brand" required/></label><label>Kategória<input v-model="productForm.category" required/></label><label>Ár (Ft)<input v-model.number="productForm.price" type="number" min="1" required/></label><label>Eredeti ár<input v-model.number="productForm.oldPrice" type="number" min="1"/></label><label>Készlet<input v-model.number="productForm.stock" type="number" min="0" required/></label><label>Kép URL<input v-model="productForm.image" type="url"/></label><label>Leírás<input v-model="productForm.description"/></label><button class="primary-btn">Mentés</button><button v-if="editingId!=null" class="secondary-btn" type="button" @click="clearProductForm">Mégse</button></form></div><div class="account-panel"><h2>Termékkatalógus kezelése</h2><div class="table-scroll"><table class="admin-table"><thead><tr><th>Termék</th><th>Márka</th><th>Kategória</th><th>Készlet</th><th>Ár</th><th>Művelet</th></tr></thead><tbody><tr v-for="shoe in shoes" :key="shoe.id"><td><strong>{{ shoe.name }}</strong><small>{{ shoe.sku||shoe.id }}</small></td><td>{{ shoe.brand }}</td><td>{{ shoe.category }}</td><td>{{ shoe.stock }}</td><td>{{ price(shoe.price) }}</td><td><button class="table-action" @click="editProduct(shoe)">Szerkesztés</button><button class="table-action danger-action" @click="deleteProduct(shoe)">Törlés</button></td></tr></tbody></table></div></div><div class="account-panel"><h2>Rendelések</h2><div class="table-scroll"><table class="admin-table"><thead><tr><th>Azonosító</th><th>Vásárló</th><th>Összeg</th><th>Állapot</th></tr></thead><tbody><tr v-for="order in orders" :key="order.id"><td>{{ order.orderNumber }}</td><td>{{ order.customerName }}<small>{{ order.customerEmail }}</small></td><td>{{ price(order.total) }}</td><td><select :value="order.status" @change="updateOrder(order,$event.target.value)"><option v-for="status in statusOptions" :key="status">{{ status }}</option></select></td></tr></tbody></table></div></div><div class="account-panel"><h2>Ajánlatkérések</h2><p v-if="!inquiries.length">Nincs beérkezett ajánlatkérés.</p><article v-for="inquiry in inquiries" :key="inquiry.id" class="order-card"><div class="order-card-head"><strong>{{ inquiry.name }} · {{ inquiry.email }}</strong><select :value="inquiry.status" @change="updateInquiry(inquiry,$event.target.value)"><option>Új</option><option>Folyamatban</option><option>Megválaszolva</option></select></div><p>{{ inquiry.message }}</p></article></div></section>

    <section v-else class="container about-page"><p class="eyebrow dark">Rólunk</p><h1>StrideLab — futóknak, futóktól</h1><p class="lead">Célunk, hogy minden futó megtalálja a saját tempójához és céljaihoz illő felszerelést.</p><a class="primary-btn" href="/#cipok">Megnézem a kínálatot</a></section>
  </main>
  <footer class="site-footer"><div class="container"><a class="brand" href="/"><img class="brand-mark" src="/cipo_logo.png" alt=""/>Stride<span>Lab</span></a><p>Futás, amely minden lépésnél továbbvisz.</p><a href="/about">Rólunk</a><a href="/login">Fiók</a></div></footer>

  <div v-if="cartOpen" class="vue-overlay" @click.self="cartOpen=false">
    <section class="vue-modal">
      <button class="modal-close" aria-label="Bezárás" @click="cartOpen=false">×</button>
      <h2>Bevásárlókosár</h2>
      <p v-if="!cart.length">A kosarad jelenleg üres.</p>
      <template v-else>
        <div v-for="item in cart" :key="`${item.id}-${item.size}`" class="order-item-row">
          <span>
            {{ itemName(item) }} · EU {{ item.size }}
            <small class="cart-quantity">
              <button @click="changeQuantity(item,-1)">−</button>
              {{ item.quantity }}
              <button @click="changeQuantity(item,1)">+</button>
              <button class="danger-action" @click="removeCartItem(item)">Eltávolítás</button>
            </small>
          </span>
          <strong>{{ price((byId(item.id)?.price||item.price)*item.quantity) }}</strong>
        </div>
        <form class="promo-form" @submit.prevent="validatePromo">
          <input v-model="promoCode" placeholder="Kuponkód"/>
          <button class="secondary-btn">Kupon beváltása</button>
        </form>
        <p>Részösszeg: {{ price(subtotal) }} · Szállítás: {{ shipping?price(shipping):'Ingyenes' }} · Kedvezmény: −{{ price(discount) }}</p>
        <h3>Fizetendő: {{ price(total) }}</h3>
        <h3>Szállítási adatok</h3>
        <form class="checkout-form" @submit.prevent="placeOrder">
          <label>Név<input v-model="orderForm.customerName" autocomplete="name" placeholder="Teljes név" required/></label>
          <label>E-mail<input v-model="orderForm.customerEmail" type="email" autocomplete="email" placeholder="pelda@email.hu" required/></label>
          <label>Telefon<input v-model="orderForm.customerPhone" type="tel" inputmode="tel" autocomplete="tel" pattern="(?:\+36|0036|06)[0-9 ().-]{8,14}" title="Magyar telefonszám, például +36 30 123 4567" placeholder="Pl.: +36 30 123 4567" required/></label>
          <label>Irányítószám<input v-model="orderForm.shippingPostal" autocomplete="postal-code" placeholder="Pl.: 1051" required/></label>
          <label>Város<input v-model="orderForm.shippingCity" autocomplete="address-level2" placeholder="Pl.: Budapest" required/></label>
          <label>Cím / átvételi pont<input v-model="orderForm.shippingAddress" autocomplete="street-address" placeholder="Utca, házszám, emelet/ajtó" required minlength="4"/></label>
          <label>Szállítás<select v-model="orderForm.shippingMethod"><option>Házhozszállítás</option><option>Csomagpont</option></select></label>
          <label>Fizetés<select v-model="orderForm.paymentMethod"><option>Utánvét</option><option>Online bankkártya</option><option>Előre utalás</option></select></label>
          <button class="primary-btn" type="submit">Megrendelés leadása</button>
        </form>
      </template>
    </section>
  </div>
  <div v-if="selectedShoe" class="vue-overlay" @click.self="selectedShoe=null"><section class="vue-modal"><button class="modal-close" @click="selectedShoe=null">×</button><img class="detail-image" :src="selectedShoe.image" :alt="selectedShoe.name"/><p class="eyebrow dark">{{ selectedShoe.brand }} · {{ selectedShoe.category }}</p><h2>{{ selectedShoe.name }}</h2><p>{{ selectedShoe.description }}</p><p>{{ selectedShoe.weightG }} g · {{ selectedShoe.dropMm }} mm drop · {{ selectedShoe.surface }}</p><strong>{{ price(selectedShoe.price) }}</strong><button class="primary-btn" :disabled="selectedShoe.stock<=0" @click="addToCart(selectedShoe,selectedShoe.sizes?.[0]||42);selectedShoe=null">Kosárba teszem</button><h3>Vásárlói vélemények ({{ selectedShoe.reviewCount||shoeReviews.length }})</h3><article v-for="review in shoeReviews" :key="review.id" class="order-card"><div class="order-card-head"><strong>{{ review.authorName }}</strong><span>★ {{ review.rating }}/5</span></div><p>{{ review.comment }}</p><small>{{ new Date(review.createdAt).toLocaleDateString('hu-HU') }}<span v-if="review.verified"> · Vásárló</span></small></article><p v-if="!shoeReviews.length">Még nincs értékelés. Írd meg elsőként a véleményed!</p><form class="auth-form" @submit.prevent="submitReview"><label>Név<input v-model="reviewForm.authorName" required maxlength="60"/></label><label>Értékelés<select v-model.number="reviewForm.rating"><option v-for="rating in [5,4,3,2,1]" :key="rating" :value="rating">{{ rating }} csillag</option></select></label><label class="full-width">Vélemény<textarea v-model="reviewForm.comment" required minlength="5" maxlength="600" rows="3"></textarea></label><button class="primary-btn">Vélemény elküldése</button></form></section></div>
  <div v-if="trackingOpen" class="vue-overlay" @click.self="trackingOpen=false"><section class="vue-modal"><button class="modal-close" @click="trackingOpen=false">×</button><h2>Rendeléskövetés</h2><form class="auth-form" @submit.prevent="trackOrder"><label>Rendelésszám<input v-model="trackingForm.orderNumber" required/></label><label>Rendeléshez használt e-mail<input v-model="trackingForm.email" type="email" required/></label><button class="primary-btn">Állapot lekérdezése</button></form></section></div>
</template>
