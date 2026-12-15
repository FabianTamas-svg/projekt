const fs = require("node:fs");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { DatabaseSync } = require("node:sqlite");

const seedFile = path.join(__dirname, "db.json");
const databasePath = process.env.STRIDELAB_DB_PATH || path.join(__dirname, "data", "stridelab.sqlite");

if (databasePath !== ":memory:") fs.mkdirSync(path.dirname(databasePath), { recursive: true });

const database = new DatabaseSync(databasePath);
database.exec("PRAGMA foreign_keys = ON");
database.exec(`
  CREATE TABLE IF NOT EXISTS shoes (
    id TEXT PRIMARY KEY,
    id_type TEXT NOT NULL CHECK (id_type IN ('string', 'number')),
    name TEXT NOT NULL CHECK (length(trim(name)) > 0),
    brand TEXT NOT NULL CHECK (length(trim(brand)) > 0),
    category TEXT NOT NULL CHECK (length(trim(category)) > 0),
    gender TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    price INTEGER NOT NULL CHECK (typeof(price) = 'integer' AND price > 0),
    old_price INTEGER CHECK (old_price IS NULL OR (typeof(old_price) = 'integer' AND old_price > price)),
    image TEXT NOT NULL DEFAULT '',
    sku TEXT NOT NULL DEFAULT '',
    stock INTEGER NOT NULL DEFAULT 15 CHECK (typeof(stock) = 'integer' AND stock >= 0),
    sizes_json TEXT NOT NULL DEFAULT '[38,39,40,41,42,43,44,45]',
    surface TEXT NOT NULL DEFAULT 'Aszfalt',
    weight_g INTEGER NOT NULL DEFAULT 270,
    drop_mm INTEGER NOT NULL DEFAULT 8,
    cushioning TEXT NOT NULL DEFAULT 'Kiegyensúlyozott',
    badge TEXT NOT NULL DEFAULT '',
    rating REAL NOT NULL DEFAULT 4.8,
    review_count INTEGER NOT NULL DEFAULT 12,
    featured INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL COLLATE NOCASE UNIQUE,
    display_name TEXT NOT NULL DEFAULT '',
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_sessions_expiry ON sessions(expires_at);

  CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_number TEXT NOT NULL UNIQUE,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    customer_name TEXT NOT NULL,
    customer_email TEXT NOT NULL,
    customer_phone TEXT NOT NULL DEFAULT '',
    shipping_address TEXT NOT NULL,
    shipping_city TEXT NOT NULL DEFAULT '',
    shipping_postal TEXT NOT NULL DEFAULT '',
    shipping_method TEXT NOT NULL DEFAULT 'Házhozszállítás',
    payment_method TEXT NOT NULL DEFAULT 'Online bankkártya',
    promo_code TEXT NOT NULL DEFAULT '',
    subtotal INTEGER NOT NULL,
    discount_amount INTEGER NOT NULL DEFAULT 0,
    shipping_fee INTEGER NOT NULL DEFAULT 0,
    total INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'Új' CHECK (status IN ('Új', 'Feldolgozás alatt', 'Kiszállítás alatt', 'Teljesítve', 'Törölve')),
    note TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    shoe_id TEXT NOT NULL,
    shoe_name TEXT NOT NULL,
    shoe_brand TEXT NOT NULL,
    shoe_image TEXT NOT NULL DEFAULT '',
    size INTEGER NOT NULL,
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    unit_price INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_orders_email ON orders(customer_email);

  CREATE TABLE IF NOT EXISTS inquiries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    company TEXT NOT NULL DEFAULT '',
    topic TEXT NOT NULL DEFAULT 'Egyéni ajánlatkérés',
    message TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'Új' CHECK (status IN ('Új', 'Folyamatban', 'Megválaszolva')),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS reviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    shoe_id TEXT NOT NULL REFERENCES shoes(id) ON DELETE CASCADE,
    author_name TEXT NOT NULL,
    rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment TEXT NOT NULL,
    verified INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_reviews_shoe ON reviews(shoe_id);

  CREATE TABLE IF NOT EXISTS newsletter_subscribers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL COLLATE NOCASE UNIQUE,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
`);

const DEFAULT_SIZES = [38, 39, 40, 41, 42, 43, 44, 45];

function parseSizes(rawSizes) {
  if (Array.isArray(rawSizes)) {
    const cleaned = rawSizes.map(Number).filter((s) => Number.isInteger(s) && s >= 34 && s <= 50);
    return cleaned.length ? cleaned : DEFAULT_SIZES;
  }
  if (typeof rawSizes === "string") {
    try {
      const parsed = JSON.parse(rawSizes);
      if (Array.isArray(parsed) && parsed.length) return parsed;
    } catch {
      const split = rawSizes.split(",").map((v) => Number(v.trim())).filter((s) => Number.isInteger(s) && s >= 34 && s <= 50);
      if (split.length) return split;
    }
  }
  return DEFAULT_SIZES;
}

function generateSku(shoe) {
  const brandCode = (shoe.brand || "SL").replace(/[^a-z0-9]/gi, "").slice(0, 2).toUpperCase() || "SL";
  const nameCode = (shoe.name || "RUN").replace(/[^a-z0-9]/gi, "").slice(0, 4).toUpperCase() || "RUN";
  return `SL-${brandCode}-${nameCode}`;
}

function readSeedShoes() {
  try {
    return JSON.parse(fs.readFileSync(seedFile, "utf8")).shoes ?? [];
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
}

function insertValues(statement, shoe) {
  const id = shoe.id == null ? randomUUID() : String(shoe.id);
  const idType = shoe.id == null || typeof shoe.id === "string" ? "string" : "number";
  const sizes = parseSizes(shoe.sizes);
  statement.run(
    id,
    idType,
    shoe.name.trim(),
    shoe.brand.trim(),
    shoe.category.trim(),
    shoe.gender ?? "",
    shoe.description ?? "",
    Number(shoe.price),
    shoe.oldPrice == null ? null : Number(shoe.oldPrice),
    shoe.image ?? "",
    (shoe.sku && String(shoe.sku).trim()) || generateSku(shoe),
    Number.isInteger(Number(shoe.stock)) && Number(shoe.stock) >= 0 ? Number(shoe.stock) : 15,
    JSON.stringify(sizes),
    (shoe.surface && String(shoe.surface).trim()) || "Aszfalt",
    Number.isInteger(Number(shoe.weightG)) && Number(shoe.weightG) > 0 ? Number(shoe.weightG) : 270,
    Number.isInteger(Number(shoe.dropMm)) && Number(shoe.dropMm) >= 0 ? Number(shoe.dropMm) : 8,
    (shoe.cushioning && String(shoe.cushioning).trim()) || "Kiegyensúlyozott",
    shoe.badge ? String(shoe.badge).trim() : "",
    typeof shoe.rating === "number" ? shoe.rating : 4.8,
    Number.isInteger(Number(shoe.reviewCount)) ? Number(shoe.reviewCount) : 12,
    shoe.featured ? 1 : 0
  );
  return id;
}

function ensureShoeColumns() {
  const existingCols = new Set(database.prepare("PRAGMA table_info(shoes)").all().map((c) => c.name));
  const missingDefinitions = [
    ["sku", "TEXT NOT NULL DEFAULT ''"],
    ["stock", "INTEGER NOT NULL DEFAULT 15"],
    ["sizes_json", "TEXT NOT NULL DEFAULT '[38,39,40,41,42,43,44,45]'"],
    ["surface", "TEXT NOT NULL DEFAULT 'Aszfalt'"],
    ["weight_g", "INTEGER NOT NULL DEFAULT 270"],
    ["drop_mm", "INTEGER NOT NULL DEFAULT 8"],
    ["cushioning", "TEXT NOT NULL DEFAULT 'Kiegyensúlyozott'"],
    ["badge", "TEXT NOT NULL DEFAULT ''"],
    ["rating", "REAL NOT NULL DEFAULT 4.8"],
    ["review_count", "INTEGER NOT NULL DEFAULT 12"],
    ["featured", "INTEGER NOT NULL DEFAULT 0"]
  ];
  for (const [colName, colDef] of missingDefinitions) {
    if (!existingCols.has(colName)) {
      database.exec(`ALTER TABLE shoes ADD COLUMN ${colName} ${colDef}`);
    }
  }
}

ensureShoeColumns();

const insertShoe = database.prepare(`
  INSERT INTO shoes (
    id, id_type, name, brand, category, gender, description, price, old_price, image,
    sku, stock, sizes_json, surface, weight_g, drop_mm, cushioning, badge, rating, review_count, featured
  )
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);

function seedInitialReviews() {
  const count = database.prepare("SELECT COUNT(*) AS count FROM reviews").get().count;
  if (count > 0) return;

  const initialReviews = [
    ["1", "Kovács Bence", 5, "Hetente 40-50 km-t futok benne aszfalton, elképesztő az energia-visszaadása és 400 km után is tartja a formáját."],
    ["1", "Szabó Eszter", 5, "Nagyon kényelmes a felsőrésze, már az első futáson sem törte fel a lábam. Gyors kiszállítás!"],
    ["2", "Tóth Gergely", 5, "A legjobb párnázott edzőcipőm, hosszú hétvégi futásokon kíméli a térdemet."],
    ["3", "Nagy Anna", 5, "Pehelykönnyű, szinte észre sem veszem a lábamon. Félmaratonra tökéletes választás."],
    ["4", "Horváth Márton", 5, "Enyhe pronációra kerestem stabil cipőt, a Gel-Kayano 30 minden várakozásomat felülmúlta."],
    ["5", "Varga Dóra", 5, "Kiváló ár-érték arány, mindennapi kocogáshoz és tempóhoz is szuper."],
    ["6", "Molnár Ádám", 5, "A PWRRUN+ hab nagyon puha még kemény betonon is, szuper az illeszkedése."]
  ];

  const stmt = database.prepare(
    "INSERT INTO reviews (shoe_id, author_name, rating, comment, verified) VALUES (?, ?, ?, ?, 1)"
  );
  const existingIds = new Set(database.prepare("SELECT id FROM shoes").all().map((r) => r.id));
  for (const [shoeId, author, rating, comment] of initialReviews) {
    if (existingIds.has(shoeId)) stmt.run(shoeId, author, rating, comment);
  }
}

function migrateDatabase() {
  ensureShoeColumns();
  const version = database.prepare("PRAGMA user_version").get().user_version;
  const seed = readSeedShoes();

  if (version < 1) {
    database.exec("BEGIN IMMEDIATE");
    try {
      const count = database.prepare("SELECT COUNT(*) AS count FROM shoes").get().count;
      if (count === 0) {
        for (const shoe of seed) insertValues(insertShoe, shoe);
      }
      database.exec("PRAGMA user_version = 1");
      database.exec("COMMIT");
    } catch (error) {
      database.exec("ROLLBACK");
      throw error;
    }
  }

  if (version < 3) {
    database.exec("BEGIN IMMEDIATE");
    try {
      const updateMeta = database.prepare(`
        UPDATE shoes
        SET sku = ?, stock = ?, sizes_json = ?, surface = ?, weight_g = ?, drop_mm = ?,
            cushioning = ?, badge = ?, rating = ?, review_count = ?, featured = ?, description = ?
        WHERE id = ? AND (sku = '' OR sku IS NULL)
      `);
      for (const shoe of seed) {
        updateMeta.run(
          shoe.sku || generateSku(shoe),
          shoe.stock ?? 15,
          JSON.stringify(parseSizes(shoe.sizes)),
          shoe.surface || "Aszfalt",
          shoe.weightG || 270,
          shoe.dropMm || 8,
          shoe.cushioning || "Kiegyensúlyozott",
          shoe.badge || "",
          shoe.rating || 4.8,
          shoe.reviewCount || 12,
          shoe.featured ? 1 : 0,
          shoe.description || "",
          String(shoe.id)
        );
      }
      seedInitialReviews();
      database.exec("PRAGMA user_version = 3");
      database.exec("COMMIT");
    } catch (error) {
      database.exec("ROLLBACK");
      throw error;
    }
  }
}

function mapShoe(row) {
  if (!row) return null;
  return {
    id: row.id_type === "number" ? Number(row.id) : row.id,
    sku: row.sku || generateSku(row),
    name: row.name,
    brand: row.brand,
    category: row.category,
    gender: row.gender,
    description: row.description,
    price: row.price,
    oldPrice: row.old_price,
    stock: row.stock ?? 15,
    sizes: parseSizes(row.sizes_json),
    surface: row.surface || "Aszfalt",
    weightG: row.weight_g ?? 270,
    dropMm: row.drop_mm ?? 8,
    cushioning: row.cushioning || "Kiegyensúlyozott",
    badge: row.badge || "",
    rating: row.rating ?? 4.8,
    reviewCount: row.review_count ?? 12,
    featured: Boolean(row.featured),
    image: row.image
  };
}

migrateDatabase();

function getShoes() {
  return database.prepare("SELECT * FROM shoes ORDER BY rowid").all().map(mapShoe);
}

function getShoe(id) {
  return mapShoe(database.prepare("SELECT * FROM shoes WHERE id = ?").get(String(id)));
}

function createShoe(shoe) {
  const id = insertValues(insertShoe, shoe);
  return getShoe(id);
}

function updateShoe(id, shoe) {
  const existing = getShoe(id);
  const sizes = shoe.sizes !== undefined ? parseSizes(shoe.sizes) : existing.sizes;
  const stock = shoe.stock !== undefined && Number.isInteger(Number(shoe.stock)) && Number(shoe.stock) >= 0
    ? Number(shoe.stock)
    : existing.stock;
  const weightG = shoe.weightG !== undefined && Number.isInteger(Number(shoe.weightG)) && Number(shoe.weightG) > 0
    ? Number(shoe.weightG)
    : existing.weightG;
  const dropMm = shoe.dropMm !== undefined && Number.isInteger(Number(shoe.dropMm)) && Number(shoe.dropMm) >= 0
    ? Number(shoe.dropMm)
    : existing.dropMm;

  database.prepare(`
    UPDATE shoes
    SET name = ?, brand = ?, category = ?, gender = ?, description = ?, price = ?, old_price = ?, image = ?,
        sku = ?, stock = ?, sizes_json = ?, surface = ?, weight_g = ?, drop_mm = ?, cushioning = ?, badge = ?, featured = ?
    WHERE id = ?
  `).run(
    shoe.name.trim(),
    shoe.brand.trim(),
    shoe.category.trim(),
    shoe.gender ?? "",
    shoe.description ?? "",
    Number(shoe.price),
    shoe.oldPrice == null ? null : Number(shoe.oldPrice),
    shoe.image ?? "",
    shoe.sku !== undefined ? String(shoe.sku).trim() : existing.sku,
    stock,
    JSON.stringify(sizes),
    shoe.surface !== undefined ? String(shoe.surface).trim() : existing.surface,
    weightG,
    dropMm,
    shoe.cushioning !== undefined ? String(shoe.cushioning).trim() : existing.cushioning,
    shoe.badge !== undefined ? String(shoe.badge).trim() : existing.badge,
    shoe.featured !== undefined ? (shoe.featured ? 1 : 0) : (existing.featured ? 1 : 0),
    String(id)
  );
  return getShoe(id);
}

function deleteShoe(id) {
  const shoe = getShoe(id);
  if (shoe) database.prepare("DELETE FROM shoes WHERE id = ?").run(String(id));
  return shoe;
}

function mapUser(row) {
  if (!row) return null;
  return { id: row.id, email: row.email, displayName: row.display_name, role: row.role, createdAt: row.created_at };
}

function getUserByEmail(email) {
  return database.prepare("SELECT * FROM users WHERE email = ? COLLATE NOCASE").get(email.trim().toLowerCase()) ?? null;
}

function getUserById(id) {
  return mapUser(database.prepare("SELECT id, email, display_name, role, created_at FROM users WHERE id = ?").get(id));
}

function createUser({ email, displayName = "", passwordHash, role = "user" }) {
  const result = database.prepare(`
    INSERT INTO users (email, display_name, password_hash, role)
    VALUES (?, ?, ?, ?)
  `).run(email.trim().toLowerCase(), displayName.trim(), passwordHash, role);
  return getUserById(Number(result.lastInsertRowid));
}

function setUserRole(id, role) {
  database.prepare("UPDATE users SET role = ? WHERE id = ?").run(role, id);
  return getUserById(id);
}

function updateUserProfile(id, displayName) {
  database.prepare("UPDATE users SET display_name = ? WHERE id = ?").run(displayName.trim(), id);
  return getUserById(id);
}

function createSession({ tokenHash, userId, expiresAt }) {
  database.prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)")
    .run(tokenHash, userId, expiresAt);
}

function getUserBySession(tokenHash, now = new Date().toISOString()) {
  const row = database.prepare(`
    SELECT users.id, users.email, users.display_name, users.role, users.created_at
    FROM sessions
    JOIN users ON users.id = sessions.user_id
    WHERE sessions.token_hash = ? AND sessions.expires_at > ?
  `).get(tokenHash, now);
  return mapUser(row);
}

function deleteSession(tokenHash) {
  database.prepare("DELETE FROM sessions WHERE token_hash = ?").run(tokenHash);
}

function deleteExpiredSessions(now = new Date().toISOString()) {
  database.prepare("DELETE FROM sessions WHERE expires_at <= ?").run(now);
}

const PROMO_CODES = {
  STRIDE10: { type: "percent", value: 10, minSubtotal: 0, label: "10% Futóklub kedvezmény" },
  MARATON15: { type: "percent", value: 15, minSubtotal: 60000, label: "15% Maraton kedvezmény (60 000 Ft felett)" },
  VIP5000: { type: "fixed", value: 5000, minSubtotal: 40000, label: "5 000 Ft azonnali kupon (40 000 Ft felett)" }
};

function evaluatePromoCode(code, subtotal) {
  const normalized = typeof code === "string" ? code.trim().toUpperCase() : "";
  if (!normalized) return { valid: false, code: "", discountAmount: 0, label: "" };
  const promo = PROMO_CODES[normalized];
  if (!promo) return { valid: false, error: "Érvénytelen vagy lejárt kuponkód." };
  if (subtotal < promo.minSubtotal) {
    return {
      valid: false,
      error: `A(z) ${normalized} kupon legalább ${new Intl.NumberFormat("hu-HU").format(promo.minSubtotal)} Ft rendelési értéktől érvényes.`
    };
  }
  const discountAmount = promo.type === "percent"
    ? Math.round((subtotal * promo.value) / 100)
    : Math.min(promo.value, subtotal);
  return { valid: true, code: normalized, discountAmount, label: promo.label };
}

function mapOrder(row, items = []) {
  if (!row) return null;
  return {
    id: row.id,
    orderNumber: row.order_number,
    userId: row.user_id,
    customerName: row.customer_name,
    customerEmail: row.customer_email,
    customerPhone: row.customer_phone,
    shippingAddress: row.shipping_address,
    shippingCity: row.shipping_city,
    shippingPostal: row.shipping_postal,
    shippingMethod: row.shipping_method,
    paymentMethod: row.payment_method,
    promoCode: row.promo_code,
    subtotal: row.subtotal,
    discountAmount: row.discount_amount,
    shippingFee: row.shipping_fee,
    total: row.total,
    status: row.status,
    note: row.note,
    createdAt: row.created_at,
    items: items.map((item) => ({
      id: item.id,
      shoeId: item.shoe_id,
      shoeName: item.shoe_name,
      shoeBrand: item.shoe_brand,
      shoeImage: item.shoe_image,
      size: item.size,
      quantity: item.quantity,
      unitPrice: item.unit_price
    }))
  };
}

function attachOrderItems(orderRows) {
  if (!orderRows.length) return [];
  const itemStmt = database.prepare("SELECT * FROM order_items WHERE order_id = ? ORDER BY id");
  return orderRows.map((row) => mapOrder(row, itemStmt.all(row.id)));
}

function createOrder(input) {
  database.exec("BEGIN IMMEDIATE");
  try {
    let subtotal = 0;
    const resolvedItems = [];

    for (const item of input.items) {
      const shoe = getShoe(item.shoeId);
      if (!shoe) {
        const err = new Error(`A kosárban lévő termék (ID: ${item.shoeId}) már nem érhető el.`);
        err.statusCode = 400;
        throw err;
      }
      const quantity = Number(item.quantity);
      const size = Number(item.size);
      if (!Number.isInteger(quantity) || quantity <= 0 || quantity > 20) {
        const err = new Error("A termék darabszáma 1 és 20 között lehet.");
        err.statusCode = 400;
        throw err;
      }
      if (!shoe.sizes.includes(size)) {
        const err = new Error(`A(z) ${shoe.name} modellnél a(z) EU ${size} méret jelenleg nem választható.`);
        err.statusCode = 400;
        throw err;
      }
      if (shoe.stock < quantity) {
        const err = new Error(`A(z) ${shoe.name} modellből jelenleg csak ${shoe.stock} pár van raktáron.`);
        err.statusCode = 400;
        throw err;
      }

      subtotal += shoe.price * quantity;
      resolvedItems.push({ shoe, quantity, size });
    }

    let discountAmount = 0;
    let appliedCode = "";
    if (input.promoCode && input.promoCode.trim()) {
      const promoResult = evaluatePromoCode(input.promoCode, subtotal);
      if (!promoResult.valid) {
        const err = new Error(promoResult.error);
        err.statusCode = 400;
        throw err;
      }
      discountAmount = promoResult.discountAmount;
      appliedCode = promoResult.code;
    }

    const discountedSubtotal = Math.max(0, subtotal - discountAmount);
    const shippingFee = input.shippingMethod === "Személyes átvétel" || discountedSubtotal >= 35000 ? 0 : 1990;
    const total = discountedSubtotal + shippingFee;
    const year = new Date().getFullYear();
    const orderNumber = `SL-${year}-${String(Math.floor(100000 + Math.random() * 900000))}`;

    const orderResult = database.prepare(`
      INSERT INTO orders (
        order_number, user_id, customer_name, customer_email, customer_phone,
        shipping_address, shipping_city, shipping_postal, shipping_method, payment_method,
        promo_code, subtotal, discount_amount, shipping_fee, total, status, note
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Új', ?)
    `).run(
      orderNumber,
      input.userId ?? null,
      input.customerName.trim(),
      input.customerEmail.trim().toLowerCase(),
      (input.customerPhone || "").trim(),
      input.shippingAddress.trim(),
      (input.shippingCity || "").trim(),
      (input.shippingPostal || "").trim(),
      input.shippingMethod,
      input.paymentMethod,
      appliedCode,
      subtotal,
      discountAmount,
      shippingFee,
      total,
      (input.note || "").trim()
    );

    const orderId = Number(orderResult.lastInsertRowid);
    const insertItem = database.prepare(`
      INSERT INTO order_items (order_id, shoe_id, shoe_name, shoe_brand, shoe_image, size, quantity, unit_price)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const updateStock = database.prepare("UPDATE shoes SET stock = stock - ? WHERE id = ?");

    for (const entry of resolvedItems) {
      insertItem.run(
        orderId,
        String(entry.shoe.id),
        entry.shoe.name,
        entry.shoe.brand,
        entry.shoe.image || "",
        entry.size,
        entry.quantity,
        entry.shoe.price
      );
      updateStock.run(entry.quantity, String(entry.shoe.id));
    }

    database.exec("COMMIT");
    const row = database.prepare("SELECT * FROM orders WHERE id = ?").get(orderId);
    return attachOrderItems([row])[0];
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
}

function getAllOrders() {
  const rows = database.prepare("SELECT * FROM orders ORDER BY id DESC").all();
  return attachOrderItems(rows);
}

function getOrdersByUser(userId, email) {
  const rows = database.prepare(`
    SELECT * FROM orders
    WHERE user_id = ? OR lower(customer_email) = lower(?)
    ORDER BY id DESC
  `).all(userId, email);
  return attachOrderItems(rows);
}

function getOrderByNumberAndEmail(orderNumber, email) {
  const row = database.prepare(`
    SELECT * FROM orders
    WHERE upper(order_number) = upper(?) AND lower(customer_email) = lower(?)
  `).get(orderNumber.trim(), email.trim());
  return row ? attachOrderItems([row])[0] : null;
}

function updateOrderStatus(orderId, status) {
  const existing = database.prepare("SELECT * FROM orders WHERE id = ?").get(orderId);
  if (!existing) return null;
  database.prepare("UPDATE orders SET status = ? WHERE id = ?").run(status, orderId);
  const updated = database.prepare("SELECT * FROM orders WHERE id = ?").get(orderId);
  return attachOrderItems([updated])[0];
}

function createInquiry({ name, email, company = "", topic = "Egyéni ajánlatkérés", message }) {
  const result = database.prepare(`
    INSERT INTO inquiries (name, email, company, topic, message)
    VALUES (?, ?, ?, ?, ?)
  `).run(name.trim(), email.trim().toLowerCase(), company.trim(), topic.trim(), message.trim());
  return database.prepare("SELECT * FROM inquiries WHERE id = ?").get(Number(result.lastInsertRowid));
}

function getInquiries() {
  return database.prepare("SELECT * FROM inquiries ORDER BY id DESC").all();
}

function updateInquiryStatus(id, status) {
  const existing = database.prepare("SELECT * FROM inquiries WHERE id = ?").get(id);
  if (!existing) return null;
  database.prepare("UPDATE inquiries SET status = ? WHERE id = ?").run(status, id);
  return database.prepare("SELECT * FROM inquiries WHERE id = ?").get(id);
}

function getReviewsByShoe(shoeId) {
  return database.prepare(
    "SELECT id, shoe_id AS shoeId, author_name AS authorName, rating, comment, verified, created_at AS createdAt FROM reviews WHERE shoe_id = ? ORDER BY id DESC"
  ).all(String(shoeId));
}

function createReview({ shoeId, authorName, rating, comment, verified = true }) {
  database.exec("BEGIN IMMEDIATE");
  try {
    const result = database.prepare(
      "INSERT INTO reviews (shoe_id, author_name, rating, comment, verified) VALUES (?, ?, ?, ?, ?)"
    ).run(String(shoeId), authorName.trim(), Number(rating), comment.trim(), verified ? 1 : 0);

    const stats = database.prepare(
      "SELECT COUNT(*) AS count, ROUND(AVG(rating), 1) AS avgRating FROM reviews WHERE shoe_id = ?"
    ).get(String(shoeId));
    database.prepare("UPDATE shoes SET rating = ?, review_count = ? WHERE id = ?")
      .run(stats.avgRating || 5.0, stats.count || 1, String(shoeId));

    database.exec("COMMIT");
    return database.prepare(
      "SELECT id, shoe_id AS shoeId, author_name AS authorName, rating, comment, verified, created_at AS createdAt FROM reviews WHERE id = ?"
    ).get(Number(result.lastInsertRowid));
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
}

function subscribeNewsletter(email) {
  const normalized = email.trim().toLowerCase();
  const existing = database.prepare("SELECT id, email, created_at AS createdAt FROM newsletter_subscribers WHERE email = ?").get(normalized);
  if (existing) return { ...existing, alreadySubscribed: true };
  const result = database.prepare("INSERT INTO newsletter_subscribers (email) VALUES (?)").run(normalized);
  const created = database.prepare("SELECT id, email, created_at AS createdAt FROM newsletter_subscribers WHERE id = ?").get(Number(result.lastInsertRowid));
  return { ...created, alreadySubscribed: false };
}

function getAdminDashboardStats() {
  const revenueRow = database.prepare(
    "SELECT COALESCE(SUM(total), 0) AS totalRevenue, COUNT(*) AS orderCount FROM orders WHERE status != 'Törölve'"
  ).get();
  const activeOrders = database.prepare(
    "SELECT COUNT(*) AS count FROM orders WHERE status IN ('Új', 'Feldolgozás alatt', 'Kiszállítás alatt')"
  ).get().count;
  const lowStockShoes = database.prepare("SELECT COUNT(*) AS count FROM shoes WHERE stock <= 5").get().count;
  const totalShoes = database.prepare("SELECT COUNT(*) AS count FROM shoes").get().count;
  const openInquiries = database.prepare("SELECT COUNT(*) AS count FROM inquiries WHERE status != 'Megválaszolva'").get().count;
  const subscriberCount = database.prepare("SELECT COUNT(*) AS count FROM newsletter_subscribers").get().count;
  return {
    totalRevenue: revenueRow.totalRevenue,
    orderCount: revenueRow.orderCount,
    activeOrders,
    lowStockShoes,
    totalShoes,
    openInquiries,
    subscriberCount
  };
}

function closeDatabase() {
  database.close();
}

module.exports = {
  databasePath,
  getShoes,
  getShoe,
  createShoe,
  updateShoe,
  deleteShoe,
  getUserByEmail,
  getUserById,
  createUser,
  setUserRole,
  updateUserProfile,
  createSession,
  getUserBySession,
  deleteSession,
  deleteExpiredSessions,
  evaluatePromoCode,
  createOrder,
  getAllOrders,
  getOrdersByUser,
  getOrderByNumberAndEmail,
  updateOrderStatus,
  createInquiry,
  getInquiries,
  updateInquiryStatus,
  getReviewsByShoe,
  createReview,
  subscribeNewsletter,
  getAdminDashboardStats,
  closeDatabase
};
