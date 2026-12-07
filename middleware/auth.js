const jwt = require("jsonwebtoken");
const { data } = require("../db/database");

const JWT_SECRET = process.env.JWT_SECRET || "mobipay-change-this-secret-in-production-2026";

function signToken(user) {
  return jwt.sign({ id: user.id, role: user.role, phone: user.phone }, JWT_SECRET, {
    expiresIn: "7d",
  });
}

function findUser(id) {
  return data.users.find((u) => u.id === id) || null;
}

function authRequired(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: "Authentication required" });
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    const user = findUser(payload.id);
    if (!user) return res.status(401).json({ error: "User not found" });
    if (user.is_banned) {
      return res.status(403).json({
        error: "Account banned",
        reason: user.ban_reason || "Contact support",
      });
    }
    req.user = user;
    next();
  } catch (e) {
    return res.status(401).json({ error: "Invalid or expired token" });
  }
}

function adminRequired(req, res, next) {
  authRequired(req, res, () => {
    if (!req.user || req.user.role !== "admin") {
      return res.status(403).json({ error: "Admin access required" });
    }
    next();
  });
}

function publicUser(u) {
  if (!u) return null;
  return {
    id: u.id,
    firstName: u.first_name,
    lastName: u.last_name,
    phone: u.phone,
    email: u.email || "",
    accountType: u.account_type,
    groupName: u.group_name || "",
    avatar: u.avatar || "",
    bio: u.bio || "",
    balance: Number(u.balance) || 0,
    groupBalance: Number(u.group_balance) || 0,
    role: u.role,
    isBanned: !!u.is_banned,
    createdAt: u.created_at,
  };
}

module.exports = {
  JWT_SECRET,
  signToken,
  authRequired,
  adminRequired,
  publicUser,
  findUser,
};
