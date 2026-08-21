const express = require("express");
const bcrypt = require("bcryptjs");
const db = require("../db");
const { requireAuth, requireRole } = require("../middleware/auth");

const router = express.Router();
router.use(requireAuth, requireRole("admin"));

// One query with a LEFT JOIN + GROUP_CONCAT to fetch every user together
// with their assigned client names, instead of looping per-user to fetch
// assignments (which would be classic N+1).
router.get("/", (req, res) => {
  const rows = db
    .prepare(
      `SELECT u.id, u.name, u.username, u.role, u.client_id AS clientId, u.avatar_url AS avatarUrl, u.created_at,
              GROUP_CONCAT(c.id)   AS client_ids_raw,
              GROUP_CONCAT(c.name) AS client_names_raw
       FROM users u
       LEFT JOIN user_clients uc ON uc.user_id = u.id
       LEFT JOIN clients c ON c.id = uc.client_id
       GROUP BY u.id
       ORDER BY u.created_at DESC`
    )
    .all();

  const users = rows.map((r) => ({
    id: r.id,
    name: r.name,
    username: r.username,
    role: r.role,
    clientId: r.clientId || null,
    avatarUrl: r.avatarUrl || null,
    clientIds: r.client_ids_raw ? r.client_ids_raw.split(",") : [],
    clientNames: r.client_names_raw ? r.client_names_raw.split(",") : [],
    createdAt: r.created_at,
  }));

  res.json({ users });
});

function setAssignments(userId, clientIds) {
  const tx = db.transaction((ids) => {
    db.prepare(`DELETE FROM user_clients WHERE user_id = ?`).run(userId);
    const insert = db.prepare(`INSERT INTO user_clients (user_id, client_id) VALUES (?, ?)`);
    for (const cid of ids) insert.run(userId, cid);
  });
  tx(clientIds);
}

router.post("/", (req, res) => {
  const { name, username, password, role, clientId, clientIds } = req.body || {};
  if (!name?.trim() || !username?.trim() || !password || !role) {
    return res.status(400).json({ error: "Name, username, password and role are required." });
  }
  if (!["client", "gtm", "sdr"].includes(role)) return res.status(400).json({ error: "Invalid role." });

  const existing = db.prepare(`SELECT id FROM users WHERE username = ?`).get(username.trim());
  if (existing) return res.status(409).json({ error: "That username is already taken." });

  const id = `us_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  const hash = bcrypt.hashSync(password, 10);

  db.prepare(
    `INSERT INTO users (id, name, username, password_hash, role, client_id) VALUES (?, ?, ?, ?, ?, ?)`
  ).run(id, name.trim(), username.trim(), hash, role, role === "client" ? clientId || null : null);

  if (role !== "client") setAssignments(id, Array.isArray(clientIds) ? clientIds : []);

  res.status(201).json({ id });
});

router.patch("/:id", (req, res) => {
  const { name, username, password, clientId, clientIds } = req.body || {};
  const user = db.prepare(`SELECT * FROM users WHERE id = ?`).get(req.params.id);
  if (!user) return res.status(404).json({ error: "User not found." });

  if (username && username.trim() !== user.username) {
    const clash = db.prepare(`SELECT id FROM users WHERE username = ? AND id != ?`).get(username.trim(), user.id);
    if (clash) return res.status(409).json({ error: "That username is already taken." });
  }

  const hash = password ? bcrypt.hashSync(password, 10) : user.password_hash;
  db.prepare(
    `UPDATE users SET name = ?, username = ?, password_hash = ?, client_id = ? WHERE id = ?`
  ).run(
    name?.trim() || user.name,
    username?.trim() || user.username,
    hash,
    user.role === "client" ? (clientId ?? user.client_id) : null,
    user.id
  );

  if (user.role !== "client" && Array.isArray(clientIds)) setAssignments(user.id, clientIds);

  res.json({ ok: true });
});

router.delete("/:id", (req, res) => {
  db.prepare(`DELETE FROM users WHERE id = ?`).run(req.params.id);
  res.json({ ok: true });
});

module.exports = router;
