const fs = require("fs");
const path = require("path");
const bcrypt = require("bcryptjs");
const { v4: uuidv4 } = require("uuid");

const dbPath = process.env.DB_PATH || path.join(__dirname, "mobipay.json");

const defaultData = () => ({
  users: [],
  transactions: [],
  announcements: [],
  settings: {
    deposit_fee_percent: "7",
    withdraw_fee_percent: "10",
    min_deposit: "500",
    min_withdraw: "500",
    site_name: "Mobipay",
    maintenance_mode: "0",
    marz_auth_base64: process.env.MARZ_AUTH_BASE64 || "",
    marz_api_key: process.env.MARZ_API_KEY || "",
    marz_api_secret: process.env.MARZ_API_SECRET || "",
    marz_base_url: "https://wallet.wearemarz.com/api/v1",
  },
  admin_logs: [],
});

let data = defaultData();

function load() {
  try {
    if (fs.existsSync(dbPath)) {
      const raw = fs.readFileSync(dbPath, "utf8");
      data = Object.assign(defaultData(), JSON.parse(raw));
      data.settings = Object.assign(defaultData().settings, data.settings || {});
    }
  } catch (e) {
    console.error("DB load error, starting fresh:", e.message);
    data = defaultData();
  }
}

function save() {
  try {
    const dir = path.dirname(dbPath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(dbPath, JSON.stringify(data, null, 2), "utf8");
  } catch (e) {
    console.error("DB save error:", e.message);
  }
}

function normalizePhone(phone) {
  if (!phone) return "";
  let p = String(phone).replace(/\s+/g, "").replace(/-/g, "");
  if (p.startsWith("0") && p.length >= 10) p = "+256" + p.slice(1);
  if (p.startsWith("256") && !p.startsWith("+")) p = "+" + p;
  return p;
}

function init() {
  load();
  const adminPhone = normalizePhone("0779019391");
  const adminEmail = "kasuleisaac50@gmail.com";
  const adminPass = "Ug2530050.011253";
  const existing = data.users.find(
    (u) => u.phone === adminPhone || u.email === adminEmail || u.role === "admin"
  );
  if (!existing) {
    const hash = bcrypt.hashSync(adminPass, 12);
    const now = new Date().toISOString();
    data.users.push({
      id: "admin_" + uuidv4().slice(0, 8),
      first_name: "Isaac",
      last_name: "Kasule",
      phone: adminPhone,
      email: adminEmail,
      password_hash: hash,
      account_type: "individual",
      group_name: "",
      avatar: "",
      bio: "",
      balance: 0,
      group_balance: 0,
      is_banned: 0,
      ban_reason: "",
      role: "admin",
      created_at: now,
      updated_at: now,
    });
    save();
    console.log("✅ Admin account seeded:", adminEmail, "/", adminPhone);
  } else {
    console.log("Admin account already present");
  }
}

function getSetting(key, fallback = null) {
  const v = data.settings[key];
  return v !== undefined && v !== null ? v : fallback;
}

function setSetting(key, value) {
  data.settings[key] = String(value);
  save();
}

function logAdmin(adminId, action, targetUserId, details) {
  data.admin_logs.unshift({
    id: uuidv4(),
    admin_id: adminId,
    action,
    target_user_id: targetUserId || null,
    details: details || null,
    created_at: new Date().toISOString(),
  });
  if (data.admin_logs.length > 500) data.admin_logs = data.admin_logs.slice(0, 500);
  save();
}

module.exports = {
  data,
  save,
  load,
  init,
  normalizePhone,
  getSetting,
  setSetting,
  logAdmin,
};
