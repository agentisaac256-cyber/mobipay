/**
 * Mobipay auth + profile — localStorage (client-side only).
 * New accounts start with zero balance until real savings/payments exist.
 */
(function (global) {
  var STORAGE_USERS = "mobipay_users";
  var STORAGE_SESSION = "mobipay_session";

  function getUsers() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_USERS) || "[]");
    } catch (e) {
      return [];
    }
  }

  function saveUsers(users) {
    localStorage.setItem(STORAGE_USERS, JSON.stringify(users));
  }

  function normalizePhone(phone) {
    if (!phone) return "";
    var p = String(phone).replace(/\s+/g, "").replace(/-/g, "");
    if (p.startsWith("0") && p.length >= 10) p = "+256" + p.slice(1);
    if (p.startsWith("256") && !p.startsWith("+")) p = "+" + p;
    return p;
  }

  function showError(el, msg) {
    if (!el) return alert(msg);
    el.textContent = msg;
    el.classList.add("show");
  }

  function clearError(el) {
    if (!el) return;
    el.textContent = "";
    el.classList.remove("show");
  }

  function userToSession(user) {
    return {
      id: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
      phone: user.phone,
      email: user.email || "",
      accountType: user.accountType || "individual",
      groupName: user.groupName || "",
      avatar: user.avatar || "",
      bio: user.bio || "",
      createdAt: user.createdAt,
      balance: typeof user.balance === "number" ? user.balance : 0,
      groupBalance: typeof user.groupBalance === "number" ? user.groupBalance : 0
    };
  }

  function setSession(user) {
    var session = userToSession(user);
    localStorage.setItem(STORAGE_SESSION, JSON.stringify(session));
    return session;
  }

  function getSession() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_SESSION) || "null");
    } catch (e) {
      return null;
    }
  }

  function getCurrentUser() {
    var s = getSession();
    if (!s) return null;
    var users = getUsers();
    return users.find(function (u) { return u.id === s.id; }) || null;
  }

  function requireAuth() {
    var s = getSession();
    if (!s) {
      window.location.href = "../login.html";
      return null;
    }
    // Refresh session from stored user so profile edits stick
    var user = getCurrentUser();
    if (user) {
      s = setSession(user);
    }
    return s;
  }

  function logout() {
    localStorage.removeItem(STORAGE_SESSION);
    window.location.href = "../login.html";
  }

  function register(opts) {
    clearError(opts.errorEl);
    var firstName = (opts.firstName || "").trim();
    var lastName = (opts.lastName || "").trim();
    var phone = normalizePhone(opts.phone);
    var email = (opts.email || "").trim().toLowerCase();
    var password = opts.password || "";
    var accountType = opts.accountType || "individual";
    var groupName = (opts.groupName || "").trim();

    if (!firstName || !lastName) {
      return showError(opts.errorEl, "Please enter your first and last name.");
    }
    if (!phone || phone.length < 12) {
      return showError(opts.errorEl, "Enter a valid Uganda phone number (e.g. +256 7XX XXX XXX).");
    }
    if (password.length < 8) {
      return showError(opts.errorEl, "Password must be at least 8 characters.");
    }
    if (!opts.terms) {
      return showError(opts.errorEl, "Please accept the Terms and Privacy Policy.");
    }
    if (accountType === "group" && !groupName) {
      return showError(opts.errorEl, "Please enter your SACCO or group name.");
    }

    var users = getUsers();
    var exists = users.some(function (u) {
      return u.phone === phone || (email && u.email && u.email === email);
    });
    if (exists) {
      return showError(opts.errorEl, "An account with this phone or email already exists. Please sign in.");
    }

    var user = {
      id: "u_" + Date.now(),
      firstName: firstName,
      lastName: lastName,
      phone: phone,
      email: email,
      password: password,
      accountType: accountType,
      groupName: groupName,
      avatar: "",
      bio: "",
      balance: 0,
      groupBalance: 0,
      createdAt: new Date().toISOString()
    };
    users.push(user);
    saveUsers(users);
    setSession(user);
    window.location.href = "dashboard/index.html";
  }

  function login(opts) {
    clearError(opts.errorEl);
    var identifier = (opts.identifier || "").trim();
    var password = opts.password || "";

    if (!identifier || !password) {
      return showError(opts.errorEl, "Enter your phone/email and password.");
    }

    var phoneNorm = normalizePhone(identifier);
    var emailNorm = identifier.toLowerCase();
    var users = getUsers();
    var user = users.find(function (u) {
      return (u.phone === phoneNorm || (u.email && u.email === emailNorm)) && u.password === password;
    });

    if (!user) {
      return showError(opts.errorEl, "Incorrect phone/email or password. Try again or create an account.");
    }

    // Ensure older accounts have balance fields
    if (typeof user.balance !== "number") user.balance = 0;
    if (typeof user.groupBalance !== "number") user.groupBalance = 0;
    if (!user.avatar) user.avatar = "";
    if (!user.bio) user.bio = "";
    saveUsers(users);

    setSession(user);
    window.location.href = "dashboard/index.html";
  }

  /**
   * Update profile fields. opts may include:
   * firstName, lastName, email, phone, groupName, bio, avatar (data URL), password (new)
   */
  function updateProfile(opts) {
    var user = getCurrentUser();
    if (!user) {
      return { ok: false, error: "Not signed in." };
    }

    var users = getUsers();
    var idx = users.findIndex(function (u) { return u.id === user.id; });
    if (idx < 0) return { ok: false, error: "User not found." };

    var firstName = opts.firstName != null ? String(opts.firstName).trim() : user.firstName;
    var lastName = opts.lastName != null ? String(opts.lastName).trim() : user.lastName;
    if (!firstName || !lastName) {
      return { ok: false, error: "First and last name are required." };
    }

    var phone = opts.phone != null ? normalizePhone(opts.phone) : user.phone;
    if (!phone || phone.length < 12) {
      return { ok: false, error: "Enter a valid Uganda phone number." };
    }

    var email = opts.email != null ? String(opts.email).trim().toLowerCase() : (user.email || "");

    // Unique phone/email check (exclude self)
    var clash = users.some(function (u, i) {
      if (i === idx) return false;
      return u.phone === phone || (email && u.email && u.email === email);
    });
    if (clash) {
      return { ok: false, error: "That phone or email is already used by another account." };
    }

    users[idx].firstName = firstName;
    users[idx].lastName = lastName;
    users[idx].phone = phone;
    users[idx].email = email;
    if (opts.groupName != null) users[idx].groupName = String(opts.groupName).trim();
    if (opts.bio != null) users[idx].bio = String(opts.bio).trim().slice(0, 200);
    if (opts.avatar !== undefined) users[idx].avatar = opts.avatar || "";
    if (opts.password && opts.password.length >= 8) {
      users[idx].password = opts.password;
    } else if (opts.password && opts.password.length > 0 && opts.password.length < 8) {
      return { ok: false, error: "New password must be at least 8 characters." };
    }

    saveUsers(users);
    var session = setSession(users[idx]);
    return { ok: true, session: session, user: users[idx] };
  }

  function formatUGX(n) {
    var num = Number(n) || 0;
    return "UGX " + num.toLocaleString("en-UG");
  }

  global.MobipayAuth = {
    register: register,
    login: login,
    getSession: getSession,
    getCurrentUser: getCurrentUser,
    requireAuth: requireAuth,
    logout: logout,
    updateProfile: updateProfile,
    normalizePhone: normalizePhone,
    formatUGX: formatUGX
  };
})(window);
