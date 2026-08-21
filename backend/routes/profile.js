const express = require("express");
const bcrypt = require("bcryptjs");
const db = require("../db");
const { requireAuth } = require("../middleware/auth");

const router = express.Router();
router.use(requireAuth);

// A user can only ever edit themselves through this route -- no id param,
// always req.user.id, so there's no way to reach another account.
router.patch("/me", (req, res) => {
  const { name, avatarUrl, currentPassword, newPassword } = req.body || {};
  const user = db.prepare(`SELECT * FROM users WHERE id = ?`).get(req.user.id);
  if (!user) return res.status(404).json({ error: "Account not found." });

  let passwordHash = user.password_hash;
  if (newPassword) {
    if (!currentPassword || !bcrypt.compareSync(currentPassword, user.password_hash)) {
      return res.status(400).json({ error: "Current password is incorrect." });
    }
    if (newPassword.length < 6) return res.status(400).json({ error: "New password must be at least 6 characters." });
    passwordHash = bcrypt.hashSync(newPassword, 10);
  }

  // avatarUrl is a data: URL (base64) capped client-side to a small square
  // thumbnail before it ever reaches here, so this stays cheap to store.
  if (avatarUrl && avatarUrl.length > 900000) {
    return res.status(400).json({ error: "Photo is too large. Try a smaller image." });
  }

  db.prepare(`UPDATE users SET name = ?, avatar_url = ? WHERE id = ?`).run(
    name?.trim() || user.name,
    avatarUrl !== undefined ? avatarUrl : user.avatar_url,
    user.id
  );
  if (newPassword) db.prepare(`UPDATE users SET password_hash = ? WHERE id = ?`).run(passwordHash, user.id);

  const updated = db.prepare(`SELECT id, name, username, role, client_id, avatar_url FROM users WHERE id = ?`).get(user.id);
  res.json({
    user: {
      id: updated.id,
      name: updated.name,
      username: updated.username,
      role: updated.role,
      clientId: updated.client_id || null,
      avatarUrl: updated.avatar_url || null,
    },
  });
});

module.exports = router;
