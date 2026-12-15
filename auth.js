const { createHash, randomBytes, scryptSync, timingSafeEqual } = require("node:crypto");
const database = require("./database");

const SESSION_COOKIE = "stridelab_session";
const SESSION_DURATION_MS = 12 * 60 * 60 * 1000;
const PASSWORD_SALT_BYTES = 16;
const PASSWORD_KEY_BYTES = 64;

function hashPassword(password) {
  const salt = randomBytes(PASSWORD_SALT_BYTES);
  const hash = scryptSync(password, salt, PASSWORD_KEY_BYTES);
  return `${salt.toString("hex")}:${hash.toString("hex")}`;
}

function verifyPassword(password, storedValue) {
  const [saltHex, hashHex] = String(storedValue).split(":");
  if (!saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, "hex");
  if (expected.length !== PASSWORD_KEY_BYTES) return false;
  const actual = scryptSync(password, Buffer.from(saltHex, "hex"), PASSWORD_KEY_BYTES);
  return timingSafeEqual(actual, expected);
}

function hashToken(token) {
  return createHash("sha256").update(token).digest("hex");
}

async function bootstrapAdmin() {
  const email = process.env.STRIDELAB_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.STRIDELAB_ADMIN_PASSWORD;
  if (!email && !password) return false;
  if (!email || !password) throw new Error("Az admin email és jelszó környezeti változója együtt kötelező.");
  if (password.length < 12) throw new Error("Az admin jelszó legalább 12 karakter legyen.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Az admin e-mail-cím formátuma érvénytelen.");

  const existing = database.getUserByEmail(email);
  if (existing) {
    if (existing.role !== "admin") database.setUserRole(existing.id, "admin");
    return false;
  }

  database.createUser({
    email,
    displayName: process.env.STRIDELAB_ADMIN_DISPLAY_NAME || "StrideLab admin",
    passwordHash: hashPassword(password),
    role: "admin"
  });
  return true;
}

function createSession(userId) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DURATION_MS).toISOString();
  database.createSession({ tokenHash: hashToken(token), userId, expiresAt });
  return { token, expiresAt };
}

function getSessionToken(request) {
  const authorization = request.headers.authorization;
  if (authorization?.startsWith("Bearer ")) return authorization.slice(7);
  const cookies = request.headers.cookie?.split(";") ?? [];
  for (const cookie of cookies) {
    const [name, ...value] = cookie.trim().split("=");
    if (name === SESSION_COOKIE) return decodeURIComponent(value.join("="));
  }
  return null;
}

function getSessionUser(request) {
  const token = getSessionToken(request);
  return token ? database.getUserBySession(hashToken(token)) : null;
}

function deleteRequestSession(request) {
  const token = getSessionToken(request);
  if (token) database.deleteSession(hashToken(token));
}

function setSessionCookie(response, token) {
  const attributes = [
    `${SESSION_COOKIE}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Strict",
    `Max-Age=${Math.floor(SESSION_DURATION_MS / 1000)}`
  ];
  if (process.env.NODE_ENV === "production") attributes.push("Secure");
  response.setHeader("Set-Cookie", attributes.join("; "));
}

function clearSessionCookie(response) {
  response.setHeader("Set-Cookie", `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0`);
}

function publicUser(user) {
  return user ? {
    id: user.id,
    email: user.email,
    displayName: user.displayName ?? user.display_name ?? "",
    role: user.role
  } : null;
}

module.exports = {
  SESSION_COOKIE,
  bootstrapAdmin,
  hashPassword,
  verifyPassword,
  createSession,
  getSessionUser,
  deleteRequestSession,
  setSessionCookie,
  clearSessionCookie,
  publicUser
};