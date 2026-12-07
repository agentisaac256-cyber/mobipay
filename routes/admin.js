const express = require("express");
const bcrypt = require("bcryptjs");
const { v4: uuidv4 } = require("uuid");
const { data, save, getSetting, setSetting, logAdmin } = require("../db/database");
const { adminRequired, publicUser } = require("../middleware/auth");

const router = express.Router();
router.use(adminRequired);

router.get("/stats", (req, res) => {
  const users = data.users.filter((u) => u.role === "user").length;
  const banned = data.users.filter((u) => u.is_banned).length;
  const totalBalance = data.users.reduce((s, u) => s + Number(u.balance || 0), 0);
  const txCount = data.transactions.length;
  const deposits = data.transactions.filter((t) => t.type === "deposit" && t.status === "completed").reduce((s, t) => s + Number(t.net || 0), 0);
  const withdrawals = data.transactions.filter((t) => t.type === "withdraw" && t.status === "completed").reduce((s, t) => s + Number(t.amount || 0), 0);
  const recentTx = data.transactions
    .slice()
    .sort((a, b) => (b.created_at || "").localeCompare(a.created_at || ""))
    .slice(0, 15)
    .map((t) => {
      const u = data.users.find((x) => x.id === t.user_id);
      return { ...t, first_name: u?.first_name, last_name: u?.last_name, user_phone: u?.phone };
    });
  res.json({ users, banned, totalBalance, txCount, deposits, withdrawals, recentTx });
});

router.get("/users", (req, res) => {
  const q = (req.query.q || "").trim().toLowerCase();
  let rows = data.users.slice().sort((a, b) => (b.created_at || "").localeCompare(a.created_at || ""));
  if (q) {
    rows = rows.filter((u) =>
      [u.phone, u.email, u.first_name, u.last_name, u.group_name].some((f) => String(f || "").toLowerCase().includes(q))
    );
  }
  res.json({
    users: rows.slice(0, 200).map((u) => ({
      ...publicUser(u),
      isBanned: !!u.is_banned,
      banReason: u.ban_reason || "",
      role: u.role,
    })),
  });
});

router.get("/users/:id", (req, res) => {
  const u = data.users.find((x) => x.id === req.params.id);
  if (!u) return res.status(404).json({ error: "User not found" });
  const txs = data.transactions.filter((t) => t.user_id === u.id).sort((a, b) => (b.created_at || "").localeCompare(a.created_at || "")).slice(0, 100);
  res.json({ user: { ...publicUser(u), isBanned: !!u.is_banned, banReason: u.ban_reason }, transactions: txs });
});

router.post("/users/:id/add-funds", (req, res) => {
  const amount = Number(req.body.amount);
  const note = (req.body.note || "Admin credit").trim();
  if (!amount || amount <= 0) return res.status(400).json({ error: "Amount must be positive" });
  const u = data.users.find((x) => x.id === req.params.id);
  if (!u) return res.status(404).json({ error: "User not found" });
  const txId = "tx_" + uuidv4().slice(0, 12);
  const now = new Date().toISOString();
  u.balance = Number(u.balance) + amount;
  u.updated_at = now;
  data.transactions.push({
    id: txId, user_id: u.id, type: "admin_credit", amount, fee: 0, net: amount,
    status: "completed", description: note, created_at: now,
  });
  logAdmin(req.user.id, "add_funds", u.id, `+${amount} · ${note}`);
  save();
  res.json({ ok: true, user: publicUser(u), txId });
});

router.post("/users/:id/deduct-funds", (req, res) => {
  const amount = Number(req.body.amount);
  const note = (req.body.note || "Admin debit").trim();
  if (!amount || amount <= 0) return res.status(400).json({ error: "Amount must be positive" });
  const u = data.users.find((x) => x.id === req.params.id);
  if (!u) return res.status(404).json({ error: "User not found" });
  if (Number(u.balance) < amount) return res.status(400).json({ error: "User has insufficient balance" });
  const txId = "tx_" + uuidv4().slice(0, 12);
  const now = new Date().toISOString();
  u.balance = Number(u.balance) - amount;
  u.updated_at = now;
  data.transactions.push({
    id: txId, user_id: u.id, type: "admin_debit", amount, fee: 0, net: amount,
    status: "completed", description: note, created_at: now,
  });
  logAdmin(req.user.id, "deduct_funds", u.id, `-${amount} · ${note}`);
  save();
  res.json({ ok: true, user: publicUser(u), txId });
});

router.post("/users/:id/ban", (req, res) => {
  const reason = (req.body.reason || "Violated terms").trim();
  const u = data.users.find((x) => x.id === req.params.id);
  if (!u) return res.status(404).json({ error: "User not found" });
  if (u.role === "admin") return res.status(400).json({ error: "Cannot ban admin" });
  u.is_banned = 1;
  u.ban_reason = reason;
  u.updated_at = new Date().toISOString();
  logAdmin(req.user.id, "ban", u.id, reason);
  save();
  res.json({ ok: true });
});

router.post("/users/:id/unban", (req, res) => {
  const u = data.users.find((x) => x.id === req.params.id);
  if (!u) return res.status(404).json({ error: "User not found" });
  u.is_banned = 0;
  u.ban_reason = "";
  u.updated_at = new Date().toISOString();
  logAdmin(req.user.id, "unban", u.id, "");
  save();
  res.json({ ok: true });
});

router.post("/transactions/:id/complete", (req, res) => {
  const tx = data.transactions.find((t) => t.id === req.params.id);
  if (!tx) return res.status(404).json({ error: "Transaction not found" });
  if (tx.status === "completed") return res.json({ ok: true, message: "Already completed" });
  tx.status = "completed";
  if (tx.type === "deposit") {
    const u = data.users.find((x) => x.id === tx.user_id);
    if (u) {
      u.balance = Number(u.balance) + Number(tx.net);
      u.updated_at = new Date().toISOString();
    }
  }
  logAdmin(req.user.id, "force_complete_tx", tx.user_id, tx.id);
  save();
  res.json({ ok: true });
});

router.get("/announcements", (req, res) => {
  res.json({ announcements: data.announcements.slice().sort((a, b) => (b.created_at || "").localeCompare(a.created_at || "")) });
});

router.post("/announcements", (req, res) => {
  const title = (req.body.title || "").trim();
  const body = (req.body.body || "").trim();
  if (!title || !body) return res.status(400).json({ error: "Title and body required" });
  const id = "ann_" + uuidv4().slice(0, 8);
  data.announcements.unshift({
    id, title, body, is_active: 1, created_by: req.user.id, created_at: new Date().toISOString(),
  });
  logAdmin(req.user.id, "create_announcement", null, title);
  save();
  res.status(201).json({ ok: true, id });
});

router.patch("/announcements/:id", (req, res) => {
  const a = data.announcements.find((x) => x.id === req.params.id);
  if (!a) return res.status(404).json({ error: "Not found" });
  if (req.body.is_active != null) a.is_active = req.body.is_active ? 1 : 0;
  if (req.body.title != null) a.title = String(req.body.title).trim();
  if (req.body.body != null) a.body = String(req.body.body).trim();
  save();
  res.json({ ok: true });
});

router.delete("/announcements/:id", (req, res) => {
  const i = data.announcements.findIndex((x) => x.id === req.params.id);
  if (i >= 0) data.announcements.splice(i, 1);
  logAdmin(req.user.id, "delete_announcement", null, req.params.id);
  save();
  res.json({ ok: true });
});

router.get("/settings", (req, res) => {
  const settings = { ...data.settings };
  if (settings.marz_api_secret) settings.marz_api_secret = "********";
  if (settings.marz_auth_base64 && settings.marz_auth_base64.length > 8) {
    settings.marz_auth_base64_set = "yes";
    settings.marz_auth_base64 = settings.marz_auth_base64.slice(0, 6) + "…";
  }
  res.json({ settings });
});

router.put("/settings", (req, res) => {
  const allowed = [
    "deposit_fee_percent", "withdraw_fee_percent", "min_deposit", "min_withdraw",
    "site_name", "maintenance_mode", "marz_auth_base64", "marz_api_key", "marz_api_secret", "marz_base_url",
  ];
  const body = req.body || {};
  for (const key of allowed) {
    if (body[key] !== undefined && body[key] !== null) {
      if (String(body[key]).includes("********") || String(body[key]).endsWith("…")) continue;
      setSetting(key, body[key]);
    }
  }
  logAdmin(req.user.id, "update_settings", null, JSON.stringify(Object.keys(body)));
  res.json({ ok: true });
});

router.get("/logs", (req, res) => {
  res.json({ logs: data.admin_logs.slice(0, 100) });
});

router.post("/users/:id/reset-password", (req, res) => {
  const newPass = (req.body.password || "").trim();
  if (newPass.length < 8) return res.status(400).json({ error: "Password must be at least 8 characters" });
  const u = data.users.find((x) => x.id === req.params.id);
  if (!u) return res.status(404).json({ error: "User not found" });
  u.password_hash = bcrypt.hashSync(newPass, 12);
  u.updated_at = new Date().toISOString();
  logAdmin(req.user.id, "reset_password", u.id, "");
  save();
  res.json({ ok: true });
});

module.exports = router;
