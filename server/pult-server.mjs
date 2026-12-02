#!/usr/bin/env node
// Pult sync server – accounts + synchronisation for the Pult web app.
// Zero dependencies: Node.js >= 22.13 (built-in node:sqlite + node:http).
// Designed for one-time-cost hardware such as a Raspberry Pi or an old PC.
//
//   PORT=8787 ALLOWED_ORIGINS=https://<user>.github.io node pult-server.mjs
//
import http from "node:http";
import { DatabaseSync } from "node:sqlite";
import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";

const scrypt = promisify(scryptCb);
const PORT = Number(process.env.PORT ?? 8787);
const DB_PATH = resolve(process.env.DB_PATH ?? "./data/pult.db");
const ORIGINS = (process.env.ALLOWED_ORIGINS ?? "http://localhost:3000").split(",").map((s) => s.trim()).filter(Boolean);
const ALLOW_REGISTRATION = (process.env.ALLOW_REGISTRATION ?? "true") !== "false";
const MAX_BODY = Number(process.env.MAX_BODY_MB ?? 40) * 1024 * 1024;
const SESSION_DAYS = 90;

mkdirSync(dirname(DB_PATH), { recursive: true });
const db = new DatabaseSync(DB_PATH);
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT NOT NULL,
    password_hash TEXT NOT NULL, created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS items (
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind TEXT NOT NULL, id TEXT NOT NULL,
    updated_at INTEGER NOT NULL, server_time INTEGER NOT NULL, data TEXT NOT NULL,
    PRIMARY KEY (user_id, kind, id)
  );
  CREATE INDEX IF NOT EXISTS items_pull ON items(user_id, server_time);
`);

const q = {
  userByEmail: db.prepare("SELECT * FROM users WHERE email = ?"),
  insertUser: db.prepare("INSERT INTO users (id, email, name, password_hash, created_at) VALUES (?, ?, ?, ?, ?)"),
  insertSession: db.prepare("INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)"),
  session: db.prepare("SELECT u.id, u.email, u.name FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ? AND s.expires_at > ?"),
  deleteSession: db.prepare("DELETE FROM sessions WHERE id = ?"),
  deleteUser: db.prepare("DELETE FROM users WHERE id = ?"),
  getItem: db.prepare("SELECT updated_at FROM items WHERE user_id = ? AND kind = ? AND id = ?"),
  upsertItem: db.prepare(
    "INSERT INTO items (user_id, kind, id, updated_at, server_time, data) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(user_id, kind, id) DO UPDATE SET updated_at = excluded.updated_at, server_time = excluded.server_time, data = excluded.data",
  ),
  changedSince: db.prepare("SELECT kind, data FROM items WHERE user_id = ? AND server_time > ? ORDER BY server_time"),
  cleanup: db.prepare("DELETE FROM sessions WHERE expires_at < ?"),
};

// ---- helpers ----
const sha256 = (s) => createHash("sha256").update(s).digest("hex");
async function hashPassword(pw) {
  const salt = randomBytes(16);
  const h = await scrypt(pw.normalize("NFKC"), salt, 64, { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
  return `scrypt$16384$8$1$${salt.toString("base64")}$${h.toString("base64")}`;
}
async function verifyPassword(pw, stored) {
  const [, n, r, p, salt, hash] = String(stored).split("$");
  const expected = Buffer.from(hash ?? "", "base64");
  const actual = await scrypt(pw.normalize("NFKC"), Buffer.from(salt ?? "", "base64"), expected.length || 64, { N: Number(n) || 16384, r: Number(r) || 8, p: Number(p) || 1, maxmem: 64 * 1024 * 1024 });
  return expected.length > 0 && actual.length === expected.length && timingSafeEqual(actual, expected);
}
const DUMMY = await hashPassword(randomBytes(12).toString("hex"));

// simple in-memory rate limiting (single process)
const hits = new Map();
function limited(key, max, windowMs) {
  const now = Date.now();
  const h = hits.get(key);
  if (!h || h.reset < now) {
    hits.set(key, { n: 1, reset: now + windowMs });
    return false;
  }
  h.n++;
  return h.n > max;
}
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of hits) if (v.reset < now) hits.delete(k);
  q.cleanup.run(now);
}, 10 * 60 * 1000).unref();

function cors(req, res) {
  const origin = req.headers.origin;
  if (origin && (ORIGINS.includes(origin) || ORIGINS.includes("*"))) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
    res.setHeader("Access-Control-Max-Age", "86400");
  }
}

function send(res, status, data) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
  res.end(JSON.stringify(data));
}

async function readJson(req) {
  let size = 0;
  const chunks = [];
  for await (const c of req) {
    size += c.length;
    if (size > MAX_BODY) throw Object.assign(new Error("Anfrage ist zu groß."), { status: 413 });
    chunks.push(c);
  }
  try {
    return chunks.length ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : {};
  } catch {
    throw Object.assign(new Error("Ungültiges JSON."), { status: 400 });
  }
}

function auth(req) {
  const m = /^Bearer\s+(.+)$/.exec(req.headers.authorization ?? "");
  if (!m || m[1].length > 200) return null;
  const u = q.session.get(sha256(m[1]), Date.now());
  return u ? { ...u, sessionId: sha256(m[1]) } : null;
}

function newSession(userId) {
  const token = randomBytes(32).toString("base64url");
  q.insertSession.run(sha256(token), userId, Date.now() + SESSION_DAYS * 86400000);
  return token;
}

const ip = (req) => (req.headers["cf-connecting-ip"] ?? req.headers["x-forwarded-for"] ?? req.socket.remoteAddress ?? "").toString().split(",")[0].trim();
const isEmail = (e) => typeof e === "string" && e.length <= 200 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

// ---- routes ----
const routes = {
  "GET /api/health": async () => [200, { ok: true, registration: ALLOW_REGISTRATION }],

  "POST /api/register": async (req) => {
    if (!ALLOW_REGISTRATION) return [403, { error: "Registrierungen sind auf diesem Server deaktiviert." }];
    if (limited(`reg:${ip(req)}`, 30, 3600_000)) return [429, { error: "Zu viele Registrierungen. Bitte später erneut versuchen." }];
    const b = await readJson(req);
    const email = String(b.email ?? "").trim().toLowerCase();
    const name = String(b.name ?? "").trim().slice(0, 80);
    const password = String(b.password ?? "");
    if (!isEmail(email)) return [400, { error: "Bitte gib eine gültige E-Mail-Adresse ein." }];
    if (password.length < 8 || password.length > 200) return [400, { error: "Das Passwort muss mindestens 8 Zeichen lang sein." }];
    if (!name) return [400, { error: "Bitte gib deinen Namen ein." }];
    if (q.userByEmail.get(email)) return [409, { error: "Für diese E-Mail-Adresse gibt es bereits ein Konto." }];
    const id = randomBytes(16).toString("hex");
    q.insertUser.run(id, email, name, await hashPassword(password), Date.now());
    return [201, { token: newSession(id), user: { email, name } }];
  },

  "POST /api/login": async (req) => {
    const b = await readJson(req);
    const email = String(b.email ?? "").trim().toLowerCase();
    if (limited(`login-ip:${ip(req)}`, 100, 900_000) || limited(`login:${email}`, 10, 900_000)) return [429, { error: "Zu viele Anmeldeversuche. Bitte warte ein paar Minuten." }];
    const u = q.userByEmail.get(email);
    const ok = u ? await verifyPassword(String(b.password ?? ""), u.password_hash) : (await verifyPassword(String(b.password ?? ""), DUMMY), false);
    if (!u || !ok) return [401, { error: "E-Mail-Adresse oder Passwort ist falsch." }];
    return [200, { token: newSession(u.id), user: { email: u.email, name: u.name } }];
  },

  "POST /api/logout": async (req) => {
    const u = auth(req);
    if (u) q.deleteSession.run(u.sessionId);
    return [200, { ok: true }];
  },

  "GET /api/me": async (req) => {
    const u = auth(req);
    return u ? [200, { user: { email: u.email, name: u.name } }] : [401, { error: "Nicht angemeldet." }];
  },

  "POST /api/sync": async (req) => {
    const u = auth(req);
    if (!u) return [401, { error: "Bitte melde dich erneut an." }];
    const b = await readJson(req);
    const since = Number(b.since) || 0;
    const now = Date.now();
    db.exec("BEGIN");
    try {
      for (const [kind, list] of [["deck", b.decks], ["template", b.templates]]) {
        if (!Array.isArray(list)) continue;
        for (const item of list.slice(0, 2000)) {
          if (!item || typeof item.id !== "string" || item.id.length > 64 || !Number.isFinite(item.updatedAt)) continue;
          const cur = q.getItem.get(u.id, kind, item.id);
          if (cur && cur.updated_at >= item.updatedAt) continue; // server copy is newer or equal
          q.upsertItem.run(u.id, kind, item.id, Math.round(item.updatedAt), now, JSON.stringify(item));
        }
      }
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
    const rows = q.changedSince.all(u.id, since);
    const decks = [];
    const templates = [];
    for (const r of rows) (r.kind === "deck" ? decks : templates).push(JSON.parse(r.data));
    return [200, { now, decks, templates }];
  },

  "DELETE /api/account": async (req) => {
    const u = auth(req);
    if (!u) return [401, { error: "Nicht angemeldet." }];
    q.deleteUser.run(u.id);
    return [200, { ok: true }];
  },
};

const server = http.createServer(async (req, res) => {
  cors(req, res);
  if (req.method === "OPTIONS") {
    res.writeHead(204).end();
    return;
  }
  const path = (req.url ?? "/").split("?")[0];
  const handler = routes[`${req.method} ${path}`];
  if (!handler) return send(res, 404, { error: "Nicht gefunden." });
  try {
    const [status, data] = await handler(req);
    send(res, status, data);
  } catch (e) {
    const status = e.status ?? 500;
    if (status === 500) console.error("[pult-server]", e);
    send(res, status, { error: status === 500 ? "Interner Serverfehler." : e.message });
  }
});

server.listen(PORT, () => {
  console.log(`Pult-Server läuft auf Port ${PORT} · Datenbank: ${DB_PATH} · erlaubte Ursprünge: ${ORIGINS.join(", ")}`);
});
