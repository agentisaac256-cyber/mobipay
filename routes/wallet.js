const express = require("express");
const { v4: uuidv4 } = require("uuid");
const { data, save, getSetting, normalizePhone } = require("../db/database");
const { authRequired, publicUser } = require("../middleware/auth");

const router = express.Router();

function depositFeePercent() { return Number(getSetting("deposit_fee_percent", 7)) || 7; }
function withdrawFeePercent() { return Number(getSetting("withdraw_fee_percent", 10)) || 10; }
function minDeposit() { return Number(getSetting("min_deposit", 500)) || 500; }
function minWithdraw() { return Number(getSetting("min_withdraw", 500)) || 500; }
function netAfterDepositFee(gross) { return Math.floor(Number(gross) * (1 - depositFeePercent() / 100)); }
function feeOnDeposit(gross) { return Number(gross) - netAfterDepositFee(gross); }
function netAfterWithdrawFee(w) { return Math.floor(Number(w) * (1 - withdrawFeePercent() / 100)); }
function feeOnWithdraw(w) { return Number(w) - netAfterWithdrawFee(w); }

function authHeader() {
  const b64 = (getSetting("marz_auth_base64") || "").trim().replace(/^Basic\s+/i, "");
  if (b64) return "Basic " + b64;
  const key = getSetting("marz_api_key");
  const secret = getSetting("marz_api_secret");
  if (key && secret) return "Basic " + Buffer.from(key + ":" + secret).toString("base64");
  return null;
}

async function marzRequest(path, method, body) {
  const header = authHeader();
  if (!header) throw new Error("MarzPay credentials not configured. Admin must set them in Settings.");
  const base = getSetting("marz_base_url") || "https://wallet.wearemarz.com/api/v1";
  const res = await fetch(base + path, {
    method,
    headers: { Authorization: header, "Content-Type": "application/json", Accept: "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const dataRes = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = (dataRes && (dataRes.message || dataRes.error || dataRes.status_message)) || "MarzPay error " + res.status;
    throw new Error(typeof msg === "string" ? msg : JSON.stringify(msg));
  }
  return dataRes;
}

router.get("/fees", authRequired, (req, res) => {
  res.json({ depositFeePercent: depositFeePercent(), withdrawFeePercent: withdrawFeePercent(), minDeposit: minDeposit(), minWithdraw: minWithdraw() });
});

router.get("/transactions", authRequired, (req, res) => {
  const rows = data.transactions
    .filter((t) => t.user_id === req.user.id)
    .sort((a, b) => (b.created_at || "").localeCompare(a.created_at || ""))
    .slice(0, 200)
    .map((t) => ({
      id: t.id, type: t.type, amount: t.amount, fee: t.fee, net: t.net,
      phone: t.phone, status: t.status, reference: t.reference,
      description: t.description, createdAt: t.created_at,
    }));
  res.json({ transactions: rows });
});

router.post("/deposit", authRequired, async (req, res) => {
  try {
    const phone = normalizePhone(req.body.phone || req.user.phone);
    const gross = Number(req.body.amount);
    if (!phone || phone.length < 12) return res.status(400).json({ error: "Valid Uganda phone required" });
    if (!gross || gross < minDeposit()) return res.status(400).json({ error: `Minimum deposit is UGX ${minDeposit()}` });
    const net = netAfterDepositFee(gross);
    const fee = feeOnDeposit(gross);
    const txId = "tx_" + uuidv4().slice(0, 12);
    const now = new Date().toISOString();
    const tx = {
      id: txId, user_id: req.user.id, type: "deposit", amount: gross, fee, net, phone,
      status: "pending", reference: null, description: `Deposit via MoMo · fee ${depositFeePercent()}%`, created_at: now,
    };
    data.transactions.push(tx);
    save();
    let marzRef = null;
    try {
      const resp = await marzRequest("/collect-money", "POST", {
        amount: gross, phone: phone.replace("+", ""), currency: "UGX", external_id: txId,
        callback_url: process.env.CALLBACK_URL || "",
      });
      marzRef = resp.transaction_id || resp.reference || resp.id || null;
      tx.reference = marzRef ? String(marzRef) : null;
      save();
    } catch (e) {
      tx.status = "failed";
      tx.description = "MarzPay: " + e.message;
      save();
      return res.status(502).json({ error: e.message, txId });
    }
    res.json({ ok: true, txId, reference: marzRef, message: "Approve the payment on your phone. Balance updates after confirmation.", net, fee, gross });
  } catch (err) {
    res.status(500).json({ error: err.message || "Deposit failed" });
  }
});

router.post("/deposit/:txId/confirm", authRequired, async (req, res) => {
  try {
    const tx = data.transactions.find((t) => t.id === req.params.txId && t.user_id === req.user.id);
    if (!tx || tx.type !== "deposit") return res.status(404).json({ error: "Deposit not found" });
    if (tx.status === "completed") return res.json({ status: "completed", user: publicUser(req.user) });
    if (tx.status === "failed") return res.json({ status: "failed" });
    let success = !!req.body.force;
    if (tx.reference && !success) {
      try {
        const d = await marzRequest("/transactions/" + encodeURIComponent(tx.reference), "GET");
        const st = (d.status || d.transaction_status || "").toLowerCase();
        if (["success", "successful", "completed", "paid"].includes(st)) success = true;
        if (["failed", "cancelled", "rejected"].includes(st)) {
          tx.status = "failed"; save();
          return res.json({ status: "failed" });
        }
      } catch (_) {}
    }
    if (success) {
      tx.status = "completed";
      req.user.balance = Number(req.user.balance) + Number(tx.net);
      req.user.updated_at = new Date().toISOString();
      save();
      return res.json({ status: "completed", user: publicUser(req.user), credited: tx.net });
    }
    res.json({ status: "pending" });
  } catch (err) {
    res.status(500).json({ error: err.message || "Confirm failed" });
  }
});

router.post("/withdraw", authRequired, async (req, res) => {
  try {
    const phone = normalizePhone(req.body.phone || req.user.phone);
    const walletAmount = Number(req.body.amount);
    if (!phone || phone.length < 12) return res.status(400).json({ error: "Valid Uganda phone required" });
    if (!walletAmount || walletAmount < minWithdraw()) return res.status(400).json({ error: `Minimum withdrawal is UGX ${minWithdraw()}` });
    if (Number(req.user.balance) < walletAmount) return res.status(400).json({ error: "Insufficient balance" });
    const net = netAfterWithdrawFee(walletAmount);
    const fee = feeOnWithdraw(walletAmount);
    const txId = "tx_" + uuidv4().slice(0, 12);
    const now = new Date().toISOString();
    req.user.balance = Number(req.user.balance) - walletAmount;
    req.user.updated_at = now;
    const tx = {
      id: txId, user_id: req.user.id, type: "withdraw", amount: walletAmount, fee, net, phone,
      status: "pending", reference: null, description: `Withdraw to phone · fee ${withdrawFeePercent()}%`, created_at: now,
    };
    data.transactions.push(tx);
    save();
    try {
      const resp = await marzRequest("/send-money", "POST", {
        amount: net, phone: phone.replace("+", ""), currency: "UGX", external_id: txId,
      });
      tx.reference = String(resp.transaction_id || resp.reference || resp.id || "");
      tx.status = "completed";
      save();
    } catch (e) {
      req.user.balance = Number(req.user.balance) + walletAmount;
      tx.status = "failed";
      tx.description = "MarzPay: " + e.message;
      save();
      return res.status(502).json({ error: e.message, txId });
    }
    res.json({ ok: true, txId, net, fee, walletAmount, user: publicUser(req.user), message: `UGX ${net.toLocaleString()} sent to ${phone}` });
  } catch (err) {
    res.status(500).json({ error: err.message || "Withdraw failed" });
  }
});

router.get("/announcements", authRequired, (req, res) => {
  const rows = data.announcements
    .filter((a) => a.is_active)
    .sort((a, b) => (b.created_at || "").localeCompare(a.created_at || ""))
    .slice(0, 20)
    .map((a) => ({ id: a.id, title: a.title, body: a.body, created_at: a.created_at }));
  res.json({ announcements: rows });
});

module.exports = router;
