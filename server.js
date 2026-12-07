require("dotenv").config();
const path = require("path");
const express = require("express");
const helmet = require("helmet");
const cors = require("cors");
const morgan = require("morgan");
const rateLimit = require("express-rate-limit");

const { init } = require("./db/database");
const authRoutes = require("./routes/auth");
const walletRoutes = require("./routes/wallet");
const adminRoutes = require("./routes/admin");

init();

const app = express();
const PORT = process.env.PORT || 3000;

app.use(helmet({
  contentSecurityPolicy: false, // allow inline scripts in existing HTML
  crossOriginEmbedderPolicy: false,
}));
app.use(cors());
app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(morgan("tiny"));

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 40,
  message: { error: "Too many attempts, try again later" },
});

app.use("/api/auth/login", authLimiter);
app.use("/api/auth/register", authLimiter);

app.use("/api/auth", authRoutes);
app.use("/api/wallet", walletRoutes);
app.use("/api/admin", adminRoutes);

// Health
app.get("/api/health", (req, res) => {
  res.json({ ok: true, service: "mobipay", time: new Date().toISOString() });
});

// Admin panel static
app.use("/admin", express.static(path.join(__dirname, "admin")));
app.get("/admin/*", (req, res) => {
  res.sendFile(path.join(__dirname, "admin", "index.html"));
});

// Public frontend
app.use(express.static(path.join(__dirname, "public")));

// SPA-ish fallback for dashboard
app.get("/dashboard/*", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "dashboard", "index.html"));
});

// Catch-all for frontend routes
app.get("*", (req, res, next) => {
  if (req.path.startsWith("/api")) return next();
  const file = path.join(__dirname, "public", req.path);
  res.sendFile(path.join(__dirname, "public", "index.html"), (err) => {
    if (err) next();
  });
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: "Internal server error" });
});

app.listen(PORT, () => {
  console.log(`Mobipay running on http://localhost:${PORT}`);
  console.log(`Admin panel: http://localhost:${PORT}/admin`);
});
