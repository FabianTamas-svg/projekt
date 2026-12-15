const http = require("node:http");
const fs = require("node:fs/promises");
const path = require("node:path");
const database = require("./database");
const auth = require("./auth");

const PORT = Number(process.env.PORT || 3000);
const MAX_BODY_BYTES = 1024 * 1024;
const VALID_ORDER_STATUSES = new Set(["Új", "Feldolgozás alatt", "Kiszállítás alatt", "Teljesítve", "Törölve"]);
const VALID_INQUIRY_STATUSES = new Set(["Új", "Folyamatban", "Megválaszolva"]);
const VALID_SHIPPING_METHODS = new Set(["Házhozszállítás", "Csomagautomata", "Személyes átvétel"]);
const VALID_PAYMENT_METHODS = new Set(["Online bankkártya", "Utánvét", "Céges átutalás"]);

const STATIC_FILES = {
  "/": "index.html",
  "/index.html": "index.html",
  "/about": "about.html",
  "/about.html": "about.html",
  "/login": "login.html",
  "/login.html": "login.html",
  "/admin/login": "login.html",
  "/register": "register.html",
  "/register.html": "register.html",
  "/account": "account.html",
  "/account.html": "account.html",
  "/admin": "admin.html",
  "/admin.html": "admin.html",
  "/app.js": "app.js",
  "/auth-nav.js": "auth-nav.js",
  "/web-auth.js": "web-auth.js",
  "/login.js": "login.js",
  "/register.js": "register.js",
  "/account.js": "account.js",
  "/admin.js": "admin.js",
  "/theme.js": "theme.js",
  "/style.css": "style.css",
  "/favicon.svg": "favicon.svg",
  "/db.json": "db.json"
};
const ADMIN_PAGES = new Set(["/admin", "/admin.html"]);
const AUTHENTICATED_PAGES = new Set(["/account", "/account.html"]);
const CONTENT_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml"
};

function baseSecurityHeaders() {
  return {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "SAMEORIGIN",
    "Referrer-Policy": "strict-origin-when-cross-origin"
  };
}

function sendJson(response, statusCode, data) {
  response.writeHead(statusCode, {
    ...baseSecurityHeaders(),
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization"
  });
  response.end(JSON.stringify(data));
}

function sendError(response, statusCode, message) {
  sendJson(response, statusCode, { error: message });
}

async function readBody(request) {
  const chunks = [];
  let totalBytes = 0;
  for await (const chunk of request) {
    totalBytes += chunk.length;
    if (totalBytes > MAX_BODY_BYTES) {
      const err = new Error("A kérés mérete meghaladja a megengedett korlátot.");
      err.statusCode = 413;
      throw err;
    }
    chunks.push(chunk);
  }
  const body = Buffer.concat(chunks).toString("utf8");
  if (!body) return {};
  try {
    return JSON.parse(body);
  } catch {
    const err = new Error("Érvénytelen JSON kérés.");
    err.statusCode = 400;
    throw err;
  }
}

function isValidEmail(email) {
  return typeof email === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

function validateShoe(shoe) {
  if (!shoe || typeof shoe !== "object" || Array.isArray(shoe)) return "Érvénytelen termékadat.";
  for (const field of ["name", "brand", "category"]) {
    if (typeof shoe[field] !== "string" || !shoe[field].trim()) return `A(z) ${field} mező megadása kötelező.`;
  }
  for (const field of ["gender", "description", "image", "sku", "surface", "cushioning", "badge"]) {
    if (shoe[field] != null && typeof shoe[field] !== "string") return `A(z) ${field} mező szöveg kell legyen.`;
  }
  if (!Number.isSafeInteger(shoe.price) || shoe.price <= 0) {
    return "Az ár pozitív egész szám legyen forintban.";
  }
  if (shoe.oldPrice != null && (!Number.isSafeInteger(shoe.oldPrice) || shoe.oldPrice <= shoe.price)) {
    return "Az eredeti árnak magasabbnak kell lennie az akciós árnál.";
  }
  if (shoe.stock != null && (!Number.isSafeInteger(shoe.stock) || shoe.stock < 0)) {
    return "A készlet nemnegatív egész szám legyen.";
  }
  if (shoe.weightG != null && (!Number.isSafeInteger(shoe.weightG) || shoe.weightG <= 0)) {
    return "A súly pozitív egész szám legyen grammban.";
  }
  if (shoe.dropMm != null && (!Number.isSafeInteger(shoe.dropMm) || shoe.dropMm < 0 || shoe.dropMm > 30)) {
    return "A drop 0 és 30 mm közötti egész szám legyen.";
  }
  if (shoe.image) {
    try {
      const imageUrl = new URL(shoe.image);
      if (imageUrl.protocol !== "http:" && imageUrl.protocol !== "https:") throw new Error();
    } catch {
      return "A kép URL-je csak érvényes HTTP vagy HTTPS cím lehet.";
    }
  }
  return null;
}

function requireAdmin(request, response) {
  const user = auth.getSessionUser(request);
  if (!user) {
    sendError(response, 401, "A művelethez bejelentkezés szükséges.");
    return null;
  }
  if (user.role !== "admin") {
    sendError(response, 403, "Ehhez a művelethez adminisztrátori jogosultság szükséges.");
    return null;
  }
  return user;
}

async function handleAuthentication(request, response, pathname) {
  if (pathname === "/api/auth/me" && request.method === "GET") {
    return sendJson(response, 200, { user: auth.publicUser(auth.getSessionUser(request)) });
  }

  if (pathname === "/api/auth/me" && request.method === "PATCH") {
    const user = auth.getSessionUser(request);
    if (!user) return sendError(response, 401, "A művelethez bejelentkezés szükséges.");
    const payload = await readBody(request);
    const displayName = typeof payload.displayName === "string" ? payload.displayName.trim() : "";
    if (!displayName || displayName.length > 80) {
      return sendError(response, 400, "A megjelenített név 1 és 80 karakter között legyen.");
    }
    const updated = database.updateUserProfile(user.id, displayName);
    return sendJson(response, 200, { user: auth.publicUser(updated) });
  }

  if (pathname === "/api/auth/register" && request.method === "POST") {
    const payload = await readBody(request);
    const email = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "";
    const displayName = typeof payload.displayName === "string" ? payload.displayName.trim() : "";
    if (!isValidEmail(email)) return sendError(response, 400, "Adj meg érvényes e-mail-címet.");
    if (!displayName) return sendError(response, 400, "A név megadása kötelező.");
    if (typeof payload.password !== "string" || payload.password.length < 12) {
      return sendError(response, 400, "A jelszó legalább 12 karakter legyen.");
    }
    if (database.getUserByEmail(email)) return sendError(response, 409, "Ezzel az e-mail-címmel már létezik fiók.");

    const user = database.createUser({
      email,
      displayName,
      passwordHash: auth.hashPassword(payload.password),
      role: "user"
    });
    const session = auth.createSession(user.id);
    auth.setSessionCookie(response, session.token);
    return sendJson(response, 201, { user: auth.publicUser(user) });
  }

  if (pathname === "/api/auth/login" && request.method === "POST") {
    const payload = await readBody(request);
    if (typeof payload.email !== "string" || typeof payload.password !== "string") {
      return sendError(response, 400, "E-mail-cím és jelszó szükséges.");
    }
    const user = database.getUserByEmail(payload.email);
    if (!user || !auth.verifyPassword(payload.password, user.password_hash)) {
      return sendError(response, 401, "Hibás e-mail-cím vagy jelszó.");
    }
    const session = auth.createSession(user.id);
    auth.setSessionCookie(response, session.token);
    return sendJson(response, 200, { user: auth.publicUser(user) });
  }

  if (pathname === "/api/auth/logout" && request.method === "POST") {
    auth.deleteRequestSession(request);
    auth.clearSessionCookie(response);
    return sendJson(response, 200, { message: "Sikeres kijelentkezés." });
  }

  sendError(response, 404, "A hitelesítési végpont nem található.");
}

async function handleShoeApi(request, response, pathname) {
  const reviewMatch = pathname.match(/^\/api\/shoes\/([^/]+)\/reviews$/);
  if (reviewMatch) {
    const shoeId = decodeURIComponent(reviewMatch[1]);
    const shoe = database.getShoe(shoeId);
    if (!shoe) return sendError(response, 404, "A termék nem található.");

    if (request.method === "GET") {
      return sendJson(response, 200, {
        rating: shoe.rating,
        reviewCount: shoe.reviewCount,
        reviews: database.getReviewsByShoe(shoeId)
      });
    }
    if (request.method === "POST") {
      const payload = await readBody(request);
      const user = auth.getSessionUser(request);
      const authorName = typeof payload.authorName === "string" && payload.authorName.trim()
        ? payload.authorName.trim()
        : (user?.displayName || "");
      const comment = typeof payload.comment === "string" ? payload.comment.trim() : "";
      const rating = Number(payload.rating);
      if (!authorName || authorName.length > 60) {
        return sendError(response, 400, "A véleményhez add meg a neved (max. 60 karakter).");
      }
      if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
        return sendError(response, 400, "Az értékelés 1 és 5 csillag között lehet.");
      }
      if (comment.length < 5 || comment.length > 600) {
        return sendError(response, 400, "A vélemény szövege 5 és 600 karakter között legyen.");
      }
      const created = database.createReview({
        shoeId,
        authorName,
        rating,
        comment,
        verified: Boolean(user)
      });
      const refreshedShoe = database.getShoe(shoeId);
      return sendJson(response, 201, {
        review: created,
        rating: refreshedShoe.rating,
        reviewCount: refreshedShoe.reviewCount
      });
    }
    return sendError(response, 405, "A HTTP művelet nem támogatott.");
  }

  const match = pathname.match(/^\/api\/shoes(?:\/([^/]+))?$/);
  if (!match) return false;

  const id = match[1] ? decodeURIComponent(match[1]) : undefined;
  if (request.method === "GET") {
    if (!id) return sendJson(response, 200, database.getShoes());
    const shoe = database.getShoe(id);
    return shoe ? sendJson(response, 200, shoe) : sendError(response, 404, "A termék nem található.");
  }

  if (request.method === "POST" && !id) {
    const user = auth.getSessionUser(request);
    if (!user) return sendError(response, 401, "A művelethez bejelentkezés szükséges.");
    if (user.role !== "admin") return sendError(response, 403, "A termékkatalógust csak adminisztrátor módosíthatja.");
    const payload = await readBody(request);
    const validationError = validateShoe(payload);
    if (validationError) return sendError(response, 400, validationError);
    const shoe = database.createShoe(payload);
    return sendJson(response, 201, shoe);
  }

  if ((request.method === "PUT" || request.method === "DELETE") && id) {
    const user = auth.getSessionUser(request);
    if (!user) return sendError(response, 401, "A művelethez bejelentkezés szükséges.");
    if (user.role !== "admin") return sendError(response, 403, "A termékkatalógust csak adminisztrátor módosíthatja.");
    const existing = database.getShoe(id);
    if (!existing) return sendError(response, 404, "A termék nem található.");
    if (request.method === "DELETE") {
      return sendJson(response, 200, database.deleteShoe(id));
    }
    const payload = await readBody(request);
    const updated = { ...existing, ...payload, id: existing.id };
    const validationError = validateShoe(updated);
    if (validationError) return sendError(response, 400, validationError);
    return sendJson(response, 200, database.updateShoe(id, updated));
  }

  sendError(response, 405, "A HTTP művelet nem támogatott.");
  return true;
}

async function handleApi(request, response, url) {
  const pathname = url.pathname;

  if (pathname === "/api/health" && request.method === "GET") {
    return sendJson(response, 200, {
      status: "ok",
      service: "stridelab-webshop",
      uptimeSeconds: Math.round(process.uptime())
    });
  }

  if (pathname.startsWith("/api/shoes")) {
    const handled = await handleShoeApi(request, response, pathname);
    if (handled !== false) return;
  }

  if (pathname === "/api/promo/validate" && request.method === "POST") {
    const payload = await readBody(request);
    const subtotal = Number(payload.subtotal || 0);
    if (!Number.isFinite(subtotal) || subtotal < 0) {
      return sendError(response, 400, "Érvénytelen kosárérték.");
    }
    const result = database.evaluatePromoCode(payload.code, subtotal);
    if (!result.valid) {
      return sendError(response, 400, result.error || "Adj meg egy kuponkódot.");
    }
    return sendJson(response, 200, result);
  }

  if (pathname === "/api/orders/track" && request.method === "GET") {
    const orderNumber = url.searchParams.get("orderNumber") || "";
    const email = url.searchParams.get("email") || "";
    if (!orderNumber.trim() || !isValidEmail(email)) {
      return sendError(response, 400, "Add meg a rendelésszámot és a rendeléshez használt e-mail-címet.");
    }
    const order = database.getOrderByNumberAndEmail(orderNumber, email);
    if (!order) return sendError(response, 404, "Nem található rendelés ezekkel az adatokkal.");
    return sendJson(response, 200, { order });
  }

  const orderStatusMatch = pathname.match(/^\/api\/orders\/(\d+)\/status$/);
  if (orderStatusMatch && request.method === "PATCH") {
    if (!requireAdmin(request, response)) return;
    const payload = await readBody(request);
    if (!VALID_ORDER_STATUSES.has(payload.status)) {
      return sendError(response, 400, "Érvénytelen rendelési státusz.");
    }
    const updated = database.updateOrderStatus(Number(orderStatusMatch[1]), payload.status);
    if (!updated) return sendError(response, 404, "A rendelés nem található.");
    return sendJson(response, 200, { order: updated });
  }

  if (pathname === "/api/orders") {
    if (request.method === "GET") {
      const user = auth.getSessionUser(request);
      if (!user) return sendError(response, 401, "A rendelések megtekintéséhez bejelentkezés szükséges.");
      const orders = user.role === "admin"
        ? database.getAllOrders()
        : database.getOrdersByUser(user.id, user.email);
      return sendJson(response, 200, { orders });
    }

    if (request.method === "POST") {
      const payload = await readBody(request);
      const user = auth.getSessionUser(request);
      const customerName = typeof payload.customerName === "string" ? payload.customerName.trim() : "";
      const customerEmail = typeof payload.customerEmail === "string" ? payload.customerEmail.trim() : "";
      const customerPhone = typeof payload.customerPhone === "string" ? payload.customerPhone.trim() : "";
      const shippingAddress = typeof payload.shippingAddress === "string" ? payload.shippingAddress.trim() : "";
      const shippingCity = typeof payload.shippingCity === "string" ? payload.shippingCity.trim() : "";
      const shippingPostal = typeof payload.shippingPostal === "string" ? payload.shippingPostal.trim() : "";
      const shippingMethod = VALID_SHIPPING_METHODS.has(payload.shippingMethod) ? payload.shippingMethod : "Házhozszállítás";
      const paymentMethod = VALID_PAYMENT_METHODS.has(payload.paymentMethod) ? payload.paymentMethod : "Online bankkártya";

      if (!customerName) return sendError(response, 400, "A megrendelő nevének megadása kötelező.");
      if (!isValidEmail(customerEmail)) return sendError(response, 400, "Érvényes e-mail-cím megadása kötelező.");
      if (!customerPhone) return sendError(response, 400, "A telefonszám megadása kötelező.");
      if (!shippingPostal || !shippingCity) return sendError(response, 400, "Az irányítószám és a város megadása kötelező.");
      if (!shippingAddress || shippingAddress.length < 4) {
        return sendError(response, 400, "A szállítási cím vagy átvételi pont megadása kötelező.");
      }
      if (!Array.isArray(payload.items) || payload.items.length === 0) {
        return sendError(response, 400, "A kosár üres, legalább egy termék szükséges a rendeléshez.");
      }

      const order = database.createOrder({
        userId: user?.id ?? null,
        customerName,
        customerEmail,
        customerPhone,
        shippingAddress,
        shippingCity,
        shippingPostal,
        shippingMethod,
        paymentMethod,
        promoCode: typeof payload.promoCode === "string" ? payload.promoCode : "",
        note: typeof payload.note === "string" ? payload.note : "",
        items: payload.items
      });
      return sendJson(response, 201, { order });
    }
    return sendError(response, 405, "A HTTP művelet nem támogatott.");
  }

  const inquiryMatch = pathname.match(/^\/api\/inquiries\/(\d+)$/);
  if (inquiryMatch && request.method === "PATCH") {
    if (!requireAdmin(request, response)) return;
    const payload = await readBody(request);
    if (!VALID_INQUIRY_STATUSES.has(payload.status)) {
      return sendError(response, 400, "Érvénytelen ajánlatkérés-státusz.");
    }
    const updated = database.updateInquiryStatus(Number(inquiryMatch[1]), payload.status);
    if (!updated) return sendError(response, 404, "Az ajánlatkérés nem található.");
    return sendJson(response, 200, { inquiry: updated });
  }

  if (pathname === "/api/inquiries") {
    if (request.method === "GET") {
      if (!requireAdmin(request, response)) return;
      return sendJson(response, 200, { inquiries: database.getInquiries() });
    }
    if (request.method === "POST") {
      const payload = await readBody(request);
      const name = typeof payload.name === "string" ? payload.name.trim() : "";
      const email = typeof payload.email === "string" ? payload.email.trim() : "";
      const company = typeof payload.company === "string" ? payload.company.trim() : "";
      const topic = typeof payload.topic === "string" && payload.topic.trim() ? payload.topic.trim() : "Egyéni ajánlatkérés";
      const message = typeof payload.message === "string" ? payload.message.trim() : "";

      if (!name) return sendError(response, 400, "A név megadása kötelező.");
      if (!isValidEmail(email)) return sendError(response, 400, "Adj meg érvényes e-mail-címet.");
      if (message.length < 5) return sendError(response, 400, "Az üzenet legalább 5 karakter legyen.");

      const inquiry = database.createInquiry({ name, email, company, topic, message });
      return sendJson(response, 201, { inquiry });
    }
    return sendError(response, 405, "A HTTP művelet nem támogatott.");
  }

  if (pathname === "/api/newsletter" && request.method === "POST") {
    const payload = await readBody(request);
    if (!isValidEmail(payload.email)) {
      return sendError(response, 400, "Adj meg egy érvényes e-mail-címet a feliratkozáshoz.");
    }
    const result = database.subscribeNewsletter(payload.email);
    return sendJson(response, result.alreadySubscribed ? 200 : 201, {
      subscriber: result,
      promoCode: "STRIDE10",
      message: result.alreadySubscribed
        ? "Már feliratkoztál a StrideLab Futóklub hírlevelére. Kuponkódod: STRIDE10"
        : "Sikeres feliratkozás! Ajándék 10% kuponkódod: STRIDE10"
    });
  }

  if (pathname === "/api/admin/stats" && request.method === "GET") {
    if (!requireAdmin(request, response)) return;
    return sendJson(response, 200, database.getAdminDashboardStats());
  }

  sendError(response, 404, "Az API-végpont nem található.");
}

async function serveStatic(request, response, pathname) {
  const filename = STATIC_FILES[pathname];
  if (!filename) return sendError(response, 404, "Az oldal nem található.");
  const user = auth.getSessionUser(request);
  if ((ADMIN_PAGES.has(pathname) && user?.role !== "admin") || (AUTHENTICATED_PAGES.has(pathname) && !user)) {
    const destination = user ? "/account" : (ADMIN_PAGES.has(pathname) ? "/admin/login" : `/login?next=${encodeURIComponent(pathname)}`);
    response.writeHead(302, { ...baseSecurityHeaders(), Location: destination });
    response.end();
    return;
  }
  const filePath = path.join(__dirname, filename);
  const content = await fs.readFile(filePath);
  response.writeHead(200, {
    ...baseSecurityHeaders(),
    "Content-Type": CONTENT_TYPES[path.extname(filename)]
  });
  response.end(content);
}

const server = http.createServer(async (request, response) => {
  try {
    const url = new URL(request.url, `http://${request.headers.host || "localhost"}`);
    if (request.method === "OPTIONS") return sendJson(response, 204, {});
    if (url.pathname.startsWith("/api/auth/")) {
      await handleAuthentication(request, response, url.pathname);
      return;
    }
    if (url.pathname.startsWith("/api/")) {
      await handleApi(request, response, url);
      return;
    }
    if (request.method !== "GET") return sendError(response, 405, "A HTTP művelet nem támogatott.");
    await serveStatic(request, response, url.pathname);
  } catch (error) {
    sendError(response, error.statusCode || 500, error.message);
  }
});

if (require.main === module) {
  auth.bootstrapAdmin().then((created) => {
    database.deleteExpiredSessions();
    if (created) console.log("Bootstrap admin account created from environment settings.");
    server.listen(PORT, () => console.log(`StrideLab REST API: http://localhost:${PORT}`));
  }).catch((error) => {
    console.error(`Authentication bootstrap failed: ${error.message}`);
    process.exitCode = 1;
  });
}

module.exports = { server, bootstrapAdmin: auth.bootstrapAdmin, closeDatabase: database.closeDatabase };
