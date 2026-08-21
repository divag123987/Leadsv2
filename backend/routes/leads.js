const express = require("express");
const db = require("../db");
const { requireAuth, assertClientAccess } = require("../middleware/auth");

const router = express.Router();
router.use(requireAuth);

const TABLES = {
  linkedin: {
    table: "linkedin_leads",
    columns: ["name", "title", "company", "linkedin_url", "status", "notes"],
    defaults: { status: "New" },
    statuses: ["New", "Connection Sent", "Connected", "Messaged", "Replied", "Not Interested"],
  },
  email: {
    table: "email_leads",
    columns: ["name", "contact", "company", "status"],
    defaults: { status: "Mail Sent" },
    statuses: ["Mail Sent", "Response Received", "Replied"],
  },
};

function uid(prefix) {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

function typeConfig(req, res, next) {
  const cfg = TABLES[req.params.type];
  if (!cfg) return res.status(404).json({ error: "Unknown lead type." });
  req.leadCfg = cfg;
  next();
}

// ---------------------------------------------------------------------
// GET /api/leads/priority?clientId=&page=&pageSize=
// Combined LinkedIn + Email feed of everything anyone (client, GTM, or
// SDR on this client) has marked as priority. One UNION ALL query with
// the saver's name joined in directly -- no per-row lookups -- plus one
// matching count query. Newest priority mark first.
// ---------------------------------------------------------------------
router.get("/priority", (req, res) => {
  const clientId = req.query.clientId;
  if (!clientId) return res.status(400).json({ error: "clientId is required." });
  if (!assertClientAccess(req.user, clientId)) return res.status(403).json({ error: "No access to this client." });

  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const pageSize = Math.min(200, Math.max(1, parseInt(req.query.pageSize, 10) || 15));
  const offset = (page - 1) * pageSize;

  const unionSql = `
    SELECT l.id, l.client_id, l.name, l.company, l.status, 'linkedin' AS lead_type,
           l.title, l.linkedin_url, NULL AS contact, l.notes,
           l.priority_by, u.name AS priority_by_name, l.priority_at, l.created_at
    FROM linkedin_leads l LEFT JOIN users u ON u.id = l.priority_by
    WHERE l.client_id = ? AND l.is_priority = 1
    UNION ALL
    SELECT l.id, l.client_id, l.name, l.company, l.status, 'email' AS lead_type,
           NULL AS title, NULL AS linkedin_url, l.contact, NULL AS notes,
           l.priority_by, u.name AS priority_by_name, l.priority_at, l.created_at
    FROM email_leads l LEFT JOIN users u ON u.id = l.priority_by
    WHERE l.client_id = ? AND l.is_priority = 1
  `;

  const total = db.prepare(`SELECT COUNT(*) AS n FROM (${unionSql})`).get(clientId, clientId).n;
  const rows = db
    .prepare(`${unionSql} ORDER BY priority_at DESC LIMIT ? OFFSET ?`)
    .all(clientId, clientId, pageSize, offset);

  res.json({ data: rows, page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) });
});

router.use("/:type", typeConfig);

// ---------------------------------------------------------------------
// GET /api/leads/:type?clientId=&page=&pageSize=&search=
// Newest-first, indexed (client_id, created_at DESC). Exactly two
// queries regardless of result size: one page of rows + one count.
// ---------------------------------------------------------------------
router.get("/:type", (req, res) => {
  const { table, columns } = req.leadCfg;
  const clientId = req.query.clientId;
  if (!clientId) return res.status(400).json({ error: "clientId is required." });
  if (!assertClientAccess(req.user, clientId)) return res.status(403).json({ error: "No access to this client." });

  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const pageSize = Math.min(200, Math.max(1, parseInt(req.query.pageSize, 10) || 25));
  const offset = (page - 1) * pageSize;
  const search = (req.query.search || "").trim();

  const searchCols = columns.filter((c) => c !== "status");
  let where = "client_id = ?";
  const params = [clientId];
  if (search) {
    where += " AND (" + searchCols.map((c) => `${c} LIKE ?`).join(" OR ") + ")";
    searchCols.forEach(() => params.push(`%${search}%`));
  }

  const total = db.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE ${where}`).get(...params).n;
  const rows = db
    .prepare(`SELECT * FROM ${table} WHERE ${where} ORDER BY created_at DESC, rowid DESC LIMIT ? OFFSET ?`)
    .all(...params, pageSize, offset);

  res.json({ data: rows, page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) });
});

// GET /api/leads/:type/export?clientId=  -- full unpaginated set for CSV export, one query.
router.get("/:type/export", (req, res) => {
  const { table } = req.leadCfg;
  const clientId = req.query.clientId;
  if (!clientId) return res.status(400).json({ error: "clientId is required." });
  if (!assertClientAccess(req.user, clientId)) return res.status(403).json({ error: "No access to this client." });
  const rows = db.prepare(`SELECT * FROM ${table} WHERE client_id = ? ORDER BY created_at DESC, rowid DESC`).all(clientId);
  res.json({ data: rows });
});

// POST /api/leads/:type  -- single lead
router.post("/:type", (req, res) => {
  const { table, columns, defaults } = req.leadCfg;
  const { clientId, ...fields } = req.body || {};
  if (!clientId) return res.status(400).json({ error: "clientId is required." });
  if (!assertClientAccess(req.user, clientId)) return res.status(403).json({ error: "No access to this client." });
  if (!fields.name?.trim()) return res.status(400).json({ error: "Name is required." });

  const id = uid("ld");
  const values = columns.map((c) => {
    const key = c === "linkedin_url" ? "linkedinUrl" : c;
    return fields[key] ?? defaults[c] ?? "";
  });
  db.prepare(
    `INSERT INTO ${table} (id, client_id, ${columns.join(",")}, created_by) VALUES (?, ?, ${columns.map(() => "?").join(",")}, ?)`
  ).run(id, clientId, ...values, req.user.id);

  const row = db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(id);
  res.status(201).json({ lead: row });
});

// POST /api/leads/:type/bulk  -- batched insert in a single transaction, not a loop of awaits.
router.post("/:type/bulk", (req, res) => {
  const { table, columns, defaults } = req.leadCfg;
  const { clientId, records } = req.body || {};
  if (!clientId) return res.status(400).json({ error: "clientId is required." });
  if (!assertClientAccess(req.user, clientId)) return res.status(403).json({ error: "No access to this client." });
  if (!Array.isArray(records) || records.length === 0) return res.status(400).json({ error: "No records to import." });

  const insert = db.prepare(
    `INSERT INTO ${table} (id, client_id, ${columns.join(",")}, created_by) VALUES (?, ?, ${columns.map(() => "?").join(",")}, ?)`
  );
  const insertMany = db.transaction((rows) => {
    let count = 0;
    for (const r of rows) {
      if (!r.name?.trim() && !r.company?.trim()) continue;
      const values = columns.map((c) => {
        const key = c === "linkedin_url" ? "linkedinUrl" : c;
        return r[key] ?? defaults[c] ?? "";
      });
      insert.run(uid("ld"), clientId, ...values, req.user.id);
      count++;
    }
    return count;
  });

  const imported = insertMany(records);
  res.status(201).json({ imported });
});

// PATCH /api/leads/:type/:id  -- typically a status change
router.patch("/:type/:id", (req, res) => {
  const { table, statuses } = req.leadCfg;
  const row = db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(req.params.id);
  if (!row) return res.status(404).json({ error: "Lead not found." });
  if (!assertClientAccess(req.user, row.client_id)) return res.status(403).json({ error: "No access to this client." });

  const { status } = req.body || {};
  if (status && !statuses.includes(status)) return res.status(400).json({ error: "Invalid status." });

  db.prepare(`UPDATE ${table} SET status = COALESCE(?, status) WHERE id = ?`).run(status || null, req.params.id);
  res.json({ ok: true });
});

// PATCH /api/leads/:type/:id/priority  -- star / unstar. Visible to every
// client/GTM/SDR user with access to this client, whoever saved it.
router.patch("/:type/:id/priority", (req, res) => {
  const { table } = req.leadCfg;
  const row = db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(req.params.id);
  if (!row) return res.status(404).json({ error: "Lead not found." });
  if (!assertClientAccess(req.user, row.client_id)) return res.status(403).json({ error: "No access to this client." });

  const priority = !!(req.body || {}).priority;
  if (priority) {
    db.prepare(`UPDATE ${table} SET is_priority = 1, priority_by = ?, priority_at = datetime('now') WHERE id = ?`)
      .run(req.user.id, req.params.id);
  } else {
    db.prepare(`UPDATE ${table} SET is_priority = 0, priority_by = NULL, priority_at = NULL WHERE id = ?`)
      .run(req.params.id);
  }
  res.json({ ok: true });
});

// DELETE /api/leads/:type/:id
router.delete("/:type/:id", (req, res) => {
  const { table } = req.leadCfg;
  const row = db.prepare(`SELECT client_id FROM ${table} WHERE id = ?`).get(req.params.id);
  if (!row) return res.status(404).json({ error: "Lead not found." });
  if (!assertClientAccess(req.user, row.client_id)) return res.status(403).json({ error: "No access to this client." });
  db.prepare(`DELETE FROM ${table} WHERE id = ?`).run(req.params.id);
  res.json({ ok: true });
});

module.exports = router;
