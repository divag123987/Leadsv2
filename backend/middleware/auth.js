const jwt = require("jsonwebtoken");
const db = require("../db");

const JWT_SECRET = process.env.JWT_SECRET || "dev-secret-change-me";

// Verifies the bearer token, then loads the current user + client
// assignments fresh from the DB in a single joined query (not from the
// token payload) so admin changes to assignments take effect immediately
// without requiring re-login.
function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: "Missing auth token." });

  let payload;
  try {
    payload = jwt.verify(token, JWT_SECRET);
  } catch (e) {
    return res.status(401).json({ error: "Invalid or expired session." });
  }

  const user = db.prepare(`SELECT id, name, username, role, client_id, avatar_url FROM users WHERE id = ?`).get(payload.sub);
  if (!user) return res.status(401).json({ error: "Account no longer exists." });

  // One query, not a loop: grab every client this user can access.
  const assignedClientIds = db
    .prepare(`SELECT client_id FROM user_clients WHERE user_id = ?`)
    .all(user.id)
    .map((r) => r.client_id);

  req.user = {
    id: user.id,
    name: user.name,
    username: user.username,
    role: user.role,
    clientId: user.client_id || null,
    clientIds: assignedClientIds,
    avatarUrl: user.avatar_url || null,
  };
  next();
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: "You don't have permission to do that." });
    }
    next();
  };
}

// Confirms the requesting user may read/write leads for a given clientId.
function assertClientAccess(user, clientId) {
  if (user.role === "admin") return true;
  if (user.role === "client") return user.clientId === clientId;
  if (user.role === "gtm" || user.role === "sdr") return user.clientIds.includes(clientId);
  return false;
}

module.exports = { requireAuth, requireRole, assertClientAccess, JWT_SECRET };
