const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const db = require("../db");
const { requireAuth, JWT_SECRET } = require("../middleware/auth");

const router = express.Router();

router.post("/login", (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) return res.status(400).json({ error: "Username and password are required." });

  const user = db.prepare(`SELECT * FROM users WHERE LOWER(username) = LOWER(?)`).get(String(username).trim());
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ error: "Incorrect username or password." });
  }

  const token = jwt.sign({ sub: user.id }, JWT_SECRET, { expiresIn: "12h" });

  const clientIds = db.prepare(`SELECT client_id FROM user_clients WHERE user_id = ?`).all(user.id).map((r) => r.client_id);

  res.json({
    token,
    user: {
      id: user.id,
      name: user.name,
      username: user.username,
      role: user.role,
      clientId: user.client_id || null,
      clientIds,
      avatarUrl: user.avatar_url || null,
    },
  });
});

router.get("/me", requireAuth, (req, res) => res.json({ user: req.user }));

module.exports = router;
