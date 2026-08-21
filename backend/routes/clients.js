const express = require("express");
const db = require("../db");
const { requireAuth, requireRole } = require("../middleware/auth");

const router = express.Router();
router.use(requireAuth);

// All clients (admin console).
router.get("/", requireRole("admin"), (req, res) => {
  const clients = db.prepare(`SELECT id, name, avatar_url AS avatarUrl, created_at FROM clients ORDER BY created_at DESC`).all();
  res.json({ clients });
});

// Only the clients this logged-in user (client/gtm/sdr) can access.
// Single query either way -- no per-client lookups.
router.get("/mine", (req, res) => {
  const { role, clientId, clientIds } = req.user;
  if (role === "admin") {
    return res.json({ clients: db.prepare(`SELECT id, name, avatar_url AS avatarUrl FROM clients ORDER BY name`).all() });
  }
  if (role === "client") {
    const clients = clientId ? db.prepare(`SELECT id, name, avatar_url AS avatarUrl FROM clients WHERE id = ?`).all(clientId) : [];
    return res.json({ clients });
  }
  if (!clientIds.length) return res.json({ clients: [] });
  const placeholders = clientIds.map(() => "?").join(",");
  const clients = db.prepare(`SELECT id, name, avatar_url AS avatarUrl FROM clients WHERE id IN (${placeholders}) ORDER BY name`).all(...clientIds);
  res.json({ clients });
});

function assertAvatarSize(avatarUrl, res) {
  // avatarUrl is a base64 data: URL, resized/compressed client-side to a
  // small square thumbnail before it's sent -- this is just a backstop.
  if (avatarUrl && avatarUrl.length > 900000) {
    res.status(400).json({ error: "Photo is too large. Try a smaller image." });
    return false;
  }
  return true;
}

router.post("/", requireRole("admin"), (req, res) => {
  const { name, avatarUrl } = req.body || {};
  if (!name || !name.trim()) return res.status(400).json({ error: "Client name is required." });
  if (!assertAvatarSize(avatarUrl, res)) return;
  const id = `cl_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  db.prepare(`INSERT INTO clients (id, name, avatar_url) VALUES (?, ?, ?)`).run(id, name.trim(), avatarUrl || null);
  const client = db.prepare(`SELECT id, name, avatar_url AS avatarUrl, created_at FROM clients WHERE id = ?`).get(id);
  res.status(201).json({ client });
});

router.patch("/:id", requireRole("admin"), (req, res) => {
  const existing = db.prepare(`SELECT * FROM clients WHERE id = ?`).get(req.params.id);
  if (!existing) return res.status(404).json({ error: "Client not found." });
  const { name, avatarUrl } = req.body || {};
  if (!assertAvatarSize(avatarUrl, res)) return;
  db.prepare(`UPDATE clients SET name = ?, avatar_url = ? WHERE id = ?`).run(
    name?.trim() || existing.name,
    avatarUrl !== undefined ? avatarUrl : existing.avatar_url,
    req.params.id
  );
  const client = db.prepare(`SELECT id, name, avatar_url AS avatarUrl, created_at FROM clients WHERE id = ?`).get(req.params.id);
  res.json({ client });
});

router.delete("/:id", requireRole("admin"), (req, res) => {
  db.prepare(`DELETE FROM clients WHERE id = ?`).run(req.params.id); // ON DELETE CASCADE cleans up leads + assignments
  res.json({ ok: true });
});

module.exports = router;
