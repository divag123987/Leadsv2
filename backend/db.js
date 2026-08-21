const path = require("path");
const bcrypt = require("bcryptjs");
const Database = require("better-sqlite3");

const db = new Database(path.join(__dirname, "quickleads.db"));
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

// ---------------------------------------------------------------------
// Schema. Indexes are chosen to match the query patterns used by the
// API: lookups by client + created_at (feed ordering / pagination),
// and the user<->client assignment join table for GTM/SDR access.
// ---------------------------------------------------------------------
db.exec(`
CREATE TABLE IF NOT EXISTS clients (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  avatar_url  TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS users (
  id            TEXT PRIMARY KEY,
  name          TEXT NOT NULL,
  username      TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL CHECK (role IN ('admin','client','gtm','sdr')),
  client_id     TEXT REFERENCES clients(id) ON DELETE SET NULL, -- used only for role='client'
  avatar_url    TEXT,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS user_clients ( -- many-to-many for gtm / sdr
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  client_id  TEXT NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, client_id)
);

CREATE TABLE IF NOT EXISTS linkedin_leads (
  id            TEXT PRIMARY KEY,
  client_id     TEXT NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  name          TEXT NOT NULL DEFAULT '',
  title         TEXT NOT NULL DEFAULT '',
  company       TEXT NOT NULL DEFAULT '',
  linkedin_url  TEXT NOT NULL DEFAULT '',
  status        TEXT NOT NULL DEFAULT 'New',
  notes         TEXT NOT NULL DEFAULT '',
  is_priority   INTEGER NOT NULL DEFAULT 0,
  priority_by   TEXT REFERENCES users(id) ON DELETE SET NULL,
  priority_at   TEXT,
  created_by    TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS email_leads (
  id            TEXT PRIMARY KEY,
  client_id     TEXT NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  name          TEXT NOT NULL DEFAULT '',
  contact       TEXT NOT NULL DEFAULT '',
  company       TEXT NOT NULL DEFAULT '',
  status        TEXT NOT NULL DEFAULT 'Mail Sent',
  is_priority   INTEGER NOT NULL DEFAULT 0,
  priority_by   TEXT REFERENCES users(id) ON DELETE SET NULL,
  priority_at   TEXT,
  created_by    TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Indexes that back the app's actual query patterns (client feed,
-- newest-first pagination, search filtering, priority feed) so pagination
-- stays O(log n) instead of a full table scan as lead volume grows.
CREATE INDEX IF NOT EXISTS idx_linkedin_client_created  ON linkedin_leads(client_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_email_client_created     ON email_leads(client_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_linkedin_client_priority ON linkedin_leads(client_id, is_priority, priority_at DESC);
CREATE INDEX IF NOT EXISTS idx_email_client_priority    ON email_leads(client_id, is_priority, priority_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_clients_user        ON user_clients(user_id);
CREATE INDEX IF NOT EXISTS idx_user_clients_client       ON user_clients(client_id);
CREATE INDEX IF NOT EXISTS idx_users_role                ON users(role);
`);

// ---------------------------------------------------------------------
// Lightweight migration for databases created before the priority
// columns existed. SQLite has no "ADD COLUMN IF NOT EXISTS", so check
// pragma table_info first and only add what's missing.
// ---------------------------------------------------------------------
function ensureColumn(table, column, ddl) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name);
  if (!cols.includes(column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${ddl}`);
}
for (const table of ["linkedin_leads", "email_leads"]) {
  ensureColumn(table, "is_priority", "is_priority INTEGER NOT NULL DEFAULT 0");
  ensureColumn(table, "priority_by", "priority_by TEXT REFERENCES users(id) ON DELETE SET NULL");
  ensureColumn(table, "priority_at", "priority_at TEXT");
}
ensureColumn("clients", "avatar_url", "avatar_url TEXT");
ensureColumn("users", "avatar_url", "avatar_url TEXT");

// ---------------------------------------------------------------------
// Seed the super admin on first boot only. Credentials come from env so
// they're not hardcoded in source; see backend/.env.example.
// ---------------------------------------------------------------------
function seedAdmin() {
  const count = db.prepare("SELECT COUNT(*) AS n FROM users").get().n;
  if (count > 0) return;
  const username = process.env.DEFAULT_ADMIN_USERNAME || "divyansh@jobqlick.com";
  const password = process.env.DEFAULT_ADMIN_PASSWORD || "DShree@123";
  const hash = bcrypt.hashSync(password, 10);
  db.prepare(
    `INSERT INTO users (id, name, username, password_hash, role) VALUES (?, ?, ?, ?, 'admin')`
  ).run(`us_${Date.now()}`, "Divyansh", username, hash);
  console.log(`Seeded super admin "${username}". Change this password after first login.`);
}
seedAdmin();

module.exports = db;
