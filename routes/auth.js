const express = require("express");
const bcrypt = require("bcryptjs");
const { v4: uuidv4 } = require("uuid");
const { data, save, normalizePhone } = require("../db/database");
const { signToken, authRequired, publicUser } = require("../middleware/auth");

const router = express.Router();

router.post("/register", (req, res) => {
  try {
    const { firstName, lastName, phone, email, password, accountType, groupName, terms } = req.body;
    if (!firstName || !lastName) return res.status(400).json({ error: "First and last name are required" });
    const phoneNorm = normalizePhone(phone);
    if (!phoneNorm || phoneNorm.length < 12) {
      return res.status(400).json({ error: "Enter a valid Uganda phone number (e.g. +256 7XX XXX XXX)" });
    }
    if (!password || password.length < 8) return res.status(400).json({ error: "Password must be at least 8 characters" });
    if (!terms) return res.status(400).json({ error: "Please accept the Terms and Privacy Policy" });
    if (accountType === "group" && !(groupName || "").trim()) {
      return res.status(400).json({ error: "Please enter your SACCO or group name" });
    }
    const emailNorm = (email || "").trim().toLowerCase();
    if (data.users.some((u) => u.phone === phoneNorm || (emailNorm && u.email === emailNorm))) {
      return res.status(409).json({ error: "An account with this phone or email already exists. Please sign in." });
    }
    const now = new Date().toISOString();
    const user = {
      id: "u_" + uuidv4().slice(0, 12),
      first_name: firstName.trim(),
      last_name: lastName.trim(),
      phone: phoneNorm,
      email: emailNorm,
      password_hash: bcrypt.hashSync(password, 12),
      account_type: accountType === "group" ? "group" : "individual",
      group_name: (groupName || "").trim(),
      avatar: "",
      bio: "",
      balance: 0,
      group_balance: 0,
      is_banned: 0,
      ban_reason: "",
      role: "user",
      created_at: now,
      updated_at: now,
    };
    data.users.push(user);
    save();
    res.status(201).json({ token: signToken(user), user: publicUser(user) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Registration failed" });
  }
});

router.post("/login", (req, res) => {
  try {
    const { identifier, password } = req.body;
    if (!identifier || !password) return res.status(400).json({ error: "Enter your phone/email and password" });
    const phoneNorm = normalizePhone(identifier);
    const emailNorm = String(identifier).trim().toLowerCase();
    const user = data.users.find(
      (u) => u.phone === phoneNorm || (u.email && u.email === emailNorm)
    );
    if (!user || !bcrypt.compareSync(password, user.password_hash)) {
      return res.status(401).json({ error: "Incorrect phone/email or password" });
    }
    if (user.is_banned) {
      return res.status(403).json({ error: "Account banned", reason: user.ban_reason || "Contact support" });
    }
    res.json({ token: signToken(user), user: publicUser(user) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Login failed" });
  }
});

router.get("/me", authRequired, (req, res) => {
  res.json({ user: publicUser(req.user) });
});

router.put("/profile", authRequired, (req, res) => {
  try {
    const { firstName, lastName, phone, email, groupName, bio, avatar, password } = req.body;
    const u = req.user;
    const fn = firstName != null ? String(firstName).trim() : u.first_name;
    const ln = lastName != null ? String(lastName).trim() : u.last_name;
    if (!fn || !ln) return res.status(400).json({ error: "First and last name are required" });
    const phoneNorm = phone != null ? normalizePhone(phone) : u.phone;
    if (!phoneNorm || phoneNorm.length < 12) return res.status(400).json({ error: "Enter a valid Uganda phone number" });
    const emailNorm = email != null ? String(email).trim().toLowerCase() : u.email || "";
    if (data.users.some((x) => x.id !== u.id && (x.phone === phoneNorm || (emailNorm && x.email === emailNorm)))) {
      return res.status(409).json({ error: "That phone or email is already used by another account" });
    }
    if (password && password.length > 0 && password.length < 8) {
      return res.status(400).json({ error: "New password must be at least 8 characters" });
    }
    u.first_name = fn;
    u.last_name = ln;
    u.phone = phoneNorm;
    u.email = emailNorm;
    if (groupName != null) u.group_name = String(groupName).trim();
    if (bio != null) u.bio = String(bio).trim().slice(0, 200);
    if (avatar !== undefined) u.avatar = avatar || "";
    if (password && password.length >= 8) u.password_hash = bcrypt.hashSync(password, 12);
    u.updated_at = new Date().toISOString();
    save();
    res.json({ user: publicUser(u) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not update profile" });
  }
});

module.exports = router;
