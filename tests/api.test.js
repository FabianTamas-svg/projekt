const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const net = require("node:net");
const { spawn, execFileSync } = require("node:child_process");
const { DatabaseSync } = require("node:sqlite");

const projectRoot = path.resolve(__dirname, "..");
const testDatabaseDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "stridelab-test-"));
const testDatabasePath = path.join(testDatabaseDirectory, "test.sqlite");
const adminEmail = "admin@example.test";
const adminPassword = "Test-Admin-Password-123";

let baseUrl;
let backendProcess;
let backendOutput = "";
let createdId;
let adminCookie;
let userCookie;

function sessionCookie(response) {
  return response.headers.get("set-cookie")?.split(";")[0];
}

test.before(async () => {
  execFileSync("dotnet", ["build", "desktop/StrideLab.Backend/StrideLab.Backend.csproj", "--no-restore"], { cwd: projectRoot, stdio: "pipe" });
  const portServer = net.createServer();
  await new Promise((resolve, reject) => portServer.listen(0, "127.0.0.1", resolve).once("error", reject));
  const port = portServer.address().port;
  await new Promise((resolve, reject) => portServer.close((error) => error ? reject(error) : resolve()));
  baseUrl = `http://127.0.0.1:${port}`;
  const backendDll = path.join(projectRoot, "desktop", "StrideLab.Backend", "bin", "Debug", "net10.0", "StrideLab.Backend.dll");
  backendProcess = spawn("dotnet", [backendDll], {
    cwd: projectRoot,
    env: {
      ...process.env,
      PORT: String(port),
      STRIDELAB_DB_PATH: testDatabasePath,
      STRIDELAB_CONTENT_ROOT: projectRoot,
      STRIDELAB_ADMIN_EMAIL: adminEmail,
      STRIDELAB_ADMIN_PASSWORD: adminPassword,
      ASPNETCORE_ENVIRONMENT: "Development"
    },
    stdio: ["ignore", "pipe", "pipe"]
  });
  backendProcess.stdout.on("data", (chunk) => { backendOutput += chunk.toString(); });
  backendProcess.stderr.on("data", (chunk) => { backendOutput += chunk.toString(); });

  let ready = false;
  for (let attempt = 0; attempt < 80; attempt++) {
    if (backendProcess.exitCode !== null) break;
    try {
      const response = await fetch(`${baseUrl}/api/health`);
      if (response.ok) { ready = true; break; }
    } catch { }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  assert.ok(ready, `C# backend did not start. ${backendOutput}`);

  const response = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: adminEmail, password: adminPassword })
  });
  assert.equal(response.status, 200);
  adminCookie = sessionCookie(response);
});

test.after(async () => {
  if (backendProcess && backendProcess.exitCode === null) {
    backendProcess.kill();
    await new Promise((resolve) => backendProcess.once("exit", resolve));
  }
  fs.rmSync(testDatabaseDirectory, { recursive: true, force: true });
});

test("GET /api/shoes terméklistát ad vissza", async () => {
  const response = await fetch(`${baseUrl}/api/shoes`);
  const shoes = await response.json();
  assert.equal(response.status, 200);
  assert.ok(Array.isArray(shoes));
  assert.equal(shoes.length, 6);
  assert.equal(shoes.find((shoe) => shoe.name === "Adidas Ultraboost 22").id, 2);
});

test("a regisztráció user szerepet ad és a jelszót hashként tárolja", async () => {
  const response = await fetch(`${baseUrl}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      displayName: "Teszt Felhasználó",
      email: "user@example.test",
      password: "Test-User-Password-123",
      role: "admin"
    })
  });
  const { user } = await response.json();
  userCookie = sessionCookie(response);
  assert.equal(response.status, 201);
  assert.equal(user.role, "user");

  const sqlite = new DatabaseSync(testDatabasePath);
  try {
    const account = sqlite.prepare("SELECT password_hash FROM users WHERE email = ?").get(user.email);
    assert.notEqual(account.password_hash, "Test-User-Password-123");
    assert.match(account.password_hash, /^\$s2\$16384\$8\$1\$/);
  } finally {
    sqlite.close();
  }
});

test("a normál felhasználó olvashat, de nem módosíthat katalógust vagy nyithat admin oldalt", async () => {
  const listResponse = await fetch(`${baseUrl}/api/shoes`, { headers: { Cookie: userCookie } });
  assert.equal(listResponse.status, 200);

  const createResponse = await fetch(`${baseUrl}/api/shoes`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: userCookie },
    body: JSON.stringify({ name: "Jogosulatlan cipő", brand: "Teszt", category: "Futócipő", price: 19990 })
  });
  assert.equal(createResponse.status, 403);

  const updateResponse = await fetch(`${baseUrl}/api/shoes/1`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", Cookie: userCookie },
    body: JSON.stringify({ price: 21990 })
  });
  assert.equal(updateResponse.status, 403);

  const deleteResponse = await fetch(`${baseUrl}/api/shoes/1`, {
    method: "DELETE",
    headers: { Cookie: userCookie }
  });
  assert.equal(deleteResponse.status, 403);

  const adminPage = await fetch(`${baseUrl}/admin`, { headers: { Cookie: userCookie }, redirect: "manual" });
  assert.equal(adminPage.status, 302);
  assert.equal(adminPage.headers.get("location"), "/account");

  const accountPage = await fetch(`${baseUrl}/account`, { headers: { Cookie: userCookie } });
  assert.equal(accountPage.status, 200);
});

test("az admin bootstrap fiók megnyithatja az admin oldalt", async () => {
  const adminLoginPage = await fetch(`${baseUrl}/admin/login`);
  assert.equal(adminLoginPage.status, 200);
  assert.match(await adminLoginPage.text(), /id="app"/);

  const response = await fetch(`${baseUrl}/admin`, { headers: { Cookie: adminCookie } });
  assert.equal(response.status, 200);
  assert.match(await response.text(), /id="app"/);
});

test("a kijelentkezés visszavonja a sessiont", async () => {
  const response = await fetch(`${baseUrl}/api/auth/logout`, {
    method: "POST",
    headers: { Cookie: userCookie }
  });
  assert.equal(response.status, 200);
  const currentUserResponse = await fetch(`${baseUrl}/api/auth/me`, { headers: { Cookie: userCookie } });
  const currentUser = await currentUserResponse.json();
  assert.equal(currentUser.user, null);
});

test("névtelen termékmódosítás 401 választ ad", async () => {
  const response = await fetch(`${baseUrl}/api/shoes`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: "Névtelen cipő", brand: "Teszt", category: "Futócipő", price: 19990 })
  });
  assert.equal(response.status, 401);
});

test("POST /api/shoes új terméket hoz létre", async () => {
  const response = await fetch(`${baseUrl}/api/shoes`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: adminCookie },
    body: JSON.stringify({
      name: "Teszt Runner",
      brand: "StrideLab",
      category: "Futócipő",
      gender: "Unisex",
      description: "Automatikus teszttermék.",
      price: 19990,
      oldPrice: null,
      image: "https://example.com/test.jpg"
    })
  });
  const shoe = await response.json();
  createdId = shoe.id;
  assert.equal(response.status, 201);
  assert.equal(shoe.name, "Teszt Runner");

  const sqlite = new DatabaseSync(testDatabasePath);
  try {
    const persistedShoe = sqlite.prepare("SELECT name, price FROM shoes WHERE id = ?").get(createdId);
    assert.equal(persistedShoe.name, "Teszt Runner");
    assert.equal(persistedShoe.price, 19990);
  } finally {
    sqlite.close();
  }
});

test("PUT /api/shoes/:id módosítja a terméket", async () => {
  const response = await fetch(`${baseUrl}/api/shoes/${createdId}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", Cookie: adminCookie },
    body: JSON.stringify({ price: 21990 })
  });
  const shoe = await response.json();
  assert.equal(response.status, 200);
  assert.equal(shoe.price, 21990);
});

test("DELETE /api/shoes/:id törli a terméket", async () => {
  const response = await fetch(`${baseUrl}/api/shoes/${createdId}`, { method: "DELETE", headers: { Cookie: adminCookie } });
  assert.equal(response.status, 200);
  const getResponse = await fetch(`${baseUrl}/api/shoes/${createdId}`);
  assert.equal(getResponse.status, 404);
});

test("hibás POST 400 választ ad", async () => {
  const response = await fetch(`${baseUrl}/api/shoes`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: adminCookie },
    body: JSON.stringify({ name: "Hiányos termék" })
  });
  assert.equal(response.status, 400);
});

test("a POST megnevezi a hibás vagy hiányzó termékadatot", async () => {
  const invalidShoes = [
    { name: " ", brand: "StrideLab", category: "Futócipő", price: 19990 },
    { name: "Teszt cipő", brand: "StrideLab", category: "Futócipő", price: -1 },
    { name: "Tört ár", brand: "StrideLab", category: "Futócipő", price: 19990.5 },
    { name: "Teszt cipő", brand: "StrideLab", category: "Futócipő", price: 19990, image: "not-a-url" }
  ];

  for (const shoe of invalidShoes) {
    const response = await fetch(`${baseUrl}/api/shoes`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify(shoe)
    });
    const body = await response.json();
    assert.equal(response.status, 400);
    assert.equal(typeof body.error, "string");
    assert.ok(body.error.length > 0);
  }
});

test("GET /about egy saját oldalt ad vissza", async () => {
  const response = await fetch(`${baseUrl}/about`);
  const text = await response.text();
  assert.equal(response.status, 200);
  assert.match(text, /StrideLab/i);
});

test("a Vue SPA build tartalmazza a futó frontend JavaScript bundle-t", async () => {
  const response = await fetch(`${baseUrl}/`);
  const html = await response.text();
  assert.equal(response.status, 200);
  assert.match(html, /id="app"/);
  const bundlePath = html.match(/src="([^"]+\.js)"/)?.[1];
  assert.ok(bundlePath, "A Vue SPA JavaScript bundle hivatkozása hiányzik.");
  const bundleResponse = await fetch(new URL(bundlePath, baseUrl));
  const bundle = await bundleResponse.text();
  assert.equal(bundleResponse.status, 200);
  assert.match(bundleResponse.headers.get("content-type"), /javascript/);
  assert.match(bundle, /stridelab-theme/);
});

test("GET /cipo_logo.png az új márkalogót PNG-ként szolgálja ki", async () => {
  const response = await fetch(`${baseUrl}/cipo_logo.png`);
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type"), /image\/png/);
  const image = Buffer.from(await response.arrayBuffer());
  assert.deepEqual(image.subarray(0, 8), Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
});

test("az akciós ár nem lehet magasabb az eredeti árnál", async () => {
  const response = await fetch(`${baseUrl}/api/shoes`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: adminCookie },
    body: JSON.stringify({
      name: "Hibás akció",
      brand: "StrideLab",
      category: "Futócipő",
      price: 39990,
      oldPrice: 29990
    })
  });
  assert.equal(response.status, 400);
});

test("GET /api/health állapotot ad vissza", async () => {
  const response = await fetch(`${baseUrl}/api/health`);
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.status, "ok");
});

test("rendeléskor elutasítja a hibás magyar telefonszámot", async () => {
  const response = await fetch(`${baseUrl}/api/orders`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      customerName: "Teszt Vásárló",
      customerEmail: "vasarlo@example.test",
      customerPhone: "06 30 123",
      shippingAddress: "Váci út 45.",
      shippingCity: "Budapest",
      shippingPostal: "1134",
      items: [{ shoeId: "1", size: 42, quantity: 1 }]
    })
  });
  const body = await response.json();
  assert.equal(response.status, 400);
  assert.match(body.error, /érvényes magyar telefonszám/);
});

test("POST /api/promo/validate ellenőrzi a kuponkódokat és minimum összeget", async () => {
  const validRes = await fetch(`${baseUrl}/api/promo/validate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code: "STRIDE10", subtotal: 50000 })
  });
  const validBody = await validRes.json();
  assert.equal(validRes.status, 200);
  assert.equal(validBody.discountAmount, 5000);

  const tooLowRes = await fetch(`${baseUrl}/api/promo/validate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code: "MARATON15", subtotal: 30000 })
  });
  assert.equal(tooLowRes.status, 400);
});

test("rendelés létrehozása csökkenti a készletet, követhető és admin által frissíthető", async () => {
  const beforeShoe = await fetch(`${baseUrl}/api/shoes/1`).then((r) => r.json());
  const orderRes = await fetch(`${baseUrl}/api/orders`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      customerName: "Teszt Vásárló",
      customerEmail: "vasarlo@example.test",
      customerPhone: "+36 30 123 4567",
      shippingAddress: "Váci út 45.",
      shippingCity: "Budapest",
      shippingPostal: "1134",
      shippingMethod: "Házhozszállítás",
      paymentMethod: "Online bankkártya",
      promoCode: "STRIDE10",
      items: [{ shoeId: "1", size: 42, quantity: 2 }]
    })
  });
  const orderBody = await orderRes.json();
  assert.equal(orderRes.status, 201);
  assert.match(orderBody.order.orderNumber, /^SL-\d{4}-\d{6}$/);
  assert.equal(orderBody.order.subtotal, beforeShoe.price * 2);
  assert.equal(orderBody.order.discountAmount, Math.round(beforeShoe.price * 2 * 0.1));
  assert.equal(orderBody.order.shippingFee, 0);

  const afterShoe = await fetch(`${baseUrl}/api/shoes/1`).then((r) => r.json());
  assert.equal(afterShoe.stock, beforeShoe.stock - 2);

  const trackRes = await fetch(
    `${baseUrl}/api/orders/track?orderNumber=${encodeURIComponent(orderBody.order.orderNumber)}&email=vasarlo@example.test`
  );
  const trackBody = await trackRes.json();
  assert.equal(trackRes.status, 200);
  assert.equal(trackBody.order.customerName, "Teszt Vásárló");

  const statusRes = await fetch(`${baseUrl}/api/orders/${orderBody.order.id}/status`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Cookie: adminCookie },
    body: JSON.stringify({ status: "Kiszállítás alatt" })
  });
  const statusBody = await statusRes.json();
  assert.equal(statusRes.status, 200);
  assert.equal(statusBody.order.status, "Kiszállítás alatt");
});

test("ajánlatkérés, értékelés, hírlevél és admin statisztika működik", async () => {
  const inquiryRes = await fetch(`${baseUrl}/api/inquiries`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: "Céges Kapcsolattartó",
      email: "b2b@example.test",
      company: "RunCorp Kft.",
      topic: "Céges / Futóklub megrendelés",
      message: "15 pár futócipőre kérnénk ajánlatot."
    })
  });
  assert.equal(inquiryRes.status, 201);

  const reviewRes = await fetch(`${baseUrl}/api/shoes/1/reviews`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      authorName: "Teszt Futó",
      rating: 5,
      comment: "Nagyon kényelmes és gyors futócipő félmaratonra."
    })
  });
  assert.equal(reviewRes.status, 201);

  const newsletterRes = await fetch(`${baseUrl}/api/newsletter`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "hirlevel@example.test" })
  });
  const newsletterBody = await newsletterRes.json();
  assert.equal(newsletterRes.status, 201);
  assert.equal(newsletterBody.promoCode, "STRIDE10");

  const statsRes = await fetch(`${baseUrl}/api/admin/stats`, {
    headers: { Cookie: adminCookie }
  });
  const stats = await statsRes.json();
  assert.equal(statsRes.status, 200);
  assert.ok(stats.orderCount >= 1);
  assert.ok(stats.openInquiries >= 1);
  assert.ok(stats.subscriberCount >= 1);
});
