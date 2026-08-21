require("dotenv").config();
const express = require("express");
const cors = require("cors");

const authRoutes = require("./routes/auth");
const clientRoutes = require("./routes/clients");
const userRoutes = require("./routes/users");
const leadRoutes = require("./routes/leads");
const profileRoutes = require("./routes/profile");
const analyticsRoutes = require("./routes/analytics");

const app = express();
app.use(cors({ origin: process.env.CORS_ORIGIN || "*" }));
app.use(express.json({ limit: "5mb" })); // generous limit to allow pasted CSV bulk-uploads and small avatar photos

app.get("/api/health", (req, res) => res.json({ ok: true, service: "quickleads-api" }));

app.use("/api/auth", authRoutes);
app.use("/api/clients", clientRoutes);
app.use("/api/users", userRoutes);
app.use("/api/leads", leadRoutes);
app.use("/api/profile", profileRoutes);
app.use("/api/analytics", analyticsRoutes);

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: "Something went wrong on the server." });
});

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => console.log(`QuickLeads API listening on http://localhost:${PORT}`));
