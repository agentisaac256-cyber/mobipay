/**
 * Mobipay auth — talks to backend API, stores JWT in localStorage
 */
(function (global) {
  var TOKEN_KEY = "mobipay_token";
  var USER_KEY = "mobipay_user";

  function apiBase() {
    return (global.MOBIPAY_CONFIG && global.MOBIPAY_CONFIG.apiBase) || "/api";
  }

  function getToken() {
    return localStorage.getItem(TOKEN_KEY) || "";
  }

  function setSession(token, user) {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  }

  function clearSession() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  }

  function getSession() {
    try {
      return JSON.parse(localStorage.getItem(USER_KEY) || "null");
    } catch (e) {
      return null;
    }
  }

  async function api(path, opts) {
    opts = opts || {};
    var headers = Object.assign({ "Content-Type": "application/json" }, opts.headers || {});
    var token = getToken();
    if (token) headers.Authorization = "Bearer " + token;
    var res = await fetch(apiBase() + path, {
      method: opts.method || "GET",
      headers: headers,
      body: opts.body ? JSON.stringify(opts.body) : undefined
    });
    var data = await res.json().catch(function () { return {}; });
    if (!res.ok) {
      var err = new Error(data.error || res.statusText || "Request failed");
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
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

  function formatUGX(n) {
    return "UGX " + Number(n || 0).toLocaleString("en-UG");
  }

  function requireAuth() {
    var s = getSession();
    var token = getToken();
    if (!s || !token) {
      var path = window.location.pathname || "";
      if (path.indexOf("/dashboard") !== -1) {
        window.location.href = "/login.html";
      } else {
        window.location.href = "login.html";
      }
      return null;
    }
    return s;
  }

  function logout() {
    clearSession();
    window.location.href = "/login.html";
  }

  async function register(opts) {
    clearError(opts.errorEl);
    try {
      var data = await api("/auth/register", {
        method: "POST",
        body: {
          firstName: opts.firstName,
          lastName: opts.lastName,
          phone: opts.phone,
          email: opts.email,
          password: opts.password,
          accountType: opts.accountType,
          groupName: opts.groupName,
          terms: opts.terms
        }
      });
      setSession(data.token, data.user);
      window.location.href = "/dashboard/index.html";
    } catch (e) {
      showError(opts.errorEl, e.message);
    }
  }

  async function login(opts) {
    clearError(opts.errorEl);
    try {
      var data = await api("/auth/login", {
        method: "POST",
        body: {
          identifier: opts.identifier,
          password: opts.password
        }
      });
      setSession(data.token, data.user);
      window.location.href = "/dashboard/index.html";
    } catch (e) {
      showError(opts.errorEl, e.message);
    }
  }

  async function refreshUser() {
    try {
      var data = await api("/auth/me");
      localStorage.setItem(USER_KEY, JSON.stringify(data.user));
      return data.user;
    } catch (e) {
      if (e.status === 401 || e.status === 403) {
        clearSession();
        window.location.href = "/login.html";
      }
      return getSession();
    }
  }

  async function updateProfile(opts) {
    try {
      var data = await api("/auth/profile", { method: "PUT", body: opts });
      localStorage.setItem(USER_KEY, JSON.stringify(data.user));
      return { ok: true, user: data.user };
    } catch (e) {
      return { ok: false, error: e.message };
    }
  }

  global.MobipayAuth = {
    api: api,
    getToken: getToken,
    getSession: getSession,
    requireAuth: requireAuth,
    logout: logout,
    register: register,
    login: login,
    refreshUser: refreshUser,
    updateProfile: updateProfile,
    formatUGX: formatUGX,
    clearSession: clearSession
  };
})(window);
