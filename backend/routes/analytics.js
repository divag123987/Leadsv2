const express = require("express");
const db = require("../db");
const { requireAuth, requireRole } = require("../middleware/auth");

const router = express.Router();
router.use(requireAuth, requireRole("admin"));

// GET /api/analytics/clients
// Four GROUP BY queries total, no matter how many clients exist -- each
// query scans one table once and buckets by client_id (+ status where
// relevant), then everything is assembled in memory keyed by client id.
router.get("/clients", (req, res) => {
  const clients = db.prepare(`SELECT id, name, avatar_url AS avatarUrl FROM clients ORDER BY name`).all();

  const linkedinByStatus = db.prepare(`SELECT client_id, status, COUNT(*) AS n FROM linkedin_leads GROUP BY client_id, status`).all();
  const emailByStatus = db.prepare(`SELECT client_id, status, COUNT(*) AS n FROM email_leads GROUP BY client_id, status`).all();
  const linkedinPriority = db.prepare(`SELECT client_id, COUNT(*) AS n FROM linkedin_leads WHERE is_priority = 1 GROUP BY client_id`).all();
  const emailPriority = db.prepare(`SELECT client_id, COUNT(*) AS n FROM email_leads WHERE is_priority = 1 GROUP BY client_id`).all();
  const recent7d = db.prepare(`
    SELECT client_id, COUNT(*) AS n FROM (
      SELECT client_id, created_at FROM linkedin_leads WHERE created_at >= datetime('now', '-7 days')
      UNION ALL
      SELECT client_id, created_at FROM email_leads WHERE created_at >= datetime('now', '-7 days')
    ) GROUP BY client_id
  `).all();

  const bucket = (rows) => rows.reduce((acc, r) => { (acc[r.client_id] ||= {})[r.status] = r.n; return acc; }, {});
  const counter = (rows) => rows.reduce((acc, r) => { acc[r.client_id] = r.n; return acc; }, {});

  const liByClient = bucket(linkedinByStatus);
  const emByClient = bucket(emailByStatus);
  const liPriorityByClient = counter(linkedinPriority);
  const emPriorityByClient = counter(emailPriority);
  const recentByClient = counter(recent7d);

  const sum = (obj) => Object.values(obj || {}).reduce((a, b) => a + b, 0);

  const data = clients.map((c) => {
    const linkedinStatus = liByClient[c.id] || {};
    const emailStatus = emByClient[c.id] || {};
    const linkedinTotal = sum(linkedinStatus);
    const emailTotal = sum(emailStatus);
    return {
      clientId: c.id,
      clientName: c.name,
      avatarUrl: c.avatarUrl,
      linkedinTotal,
      emailTotal,
      total: linkedinTotal + emailTotal,
      linkedinByStatus: linkedinStatus,
      emailByStatus: emailStatus,
      priorityTotal: (liPriorityByClient[c.id] || 0) + (emPriorityByClient[c.id] || 0),
      addedLast7Days: recentByClient[c.id] || 0,
    };
  });

  res.json({ data });
});

module.exports = router;
