(function () {
  const API = "/api";
  let token = localStorage.getItem("mobipay_admin_token") || "";
  let adminUser = null;

  const $ = (id) => document.getElementById(id);

  function fmt(n) {
    return "UGX " + Number(n || 0).toLocaleString("en-UG");
  }
  function fmtTime(iso) {
    if (!iso) return "—";
    try {
      return new Date(iso).toLocaleString();
    } catch {
      return iso;
    }
  }

  async function api(path, opts = {}) {
    const headers = { "Content-Type": "application/json", ...(opts.headers || {}) };
    if (token) headers.Authorization = "Bearer " + token;
    const res = await fetch(API + path, { ...opts, headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || res.statusText);
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  function showApp() {
    $("loginView").hidden = true;
    $("appView").hidden = false;
    $("adminName").textContent = adminUser
      ? adminUser.firstName + " " + adminUser.lastName + " · Admin"
      : "Admin";
    switchView("overview");
  }

  function showLogin() {
    $("loginView").hidden = false;
    $("appView").hidden = true;
  }

  // Login
  $("loginForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    $("loginErr").textContent = "";
    try {
      const data = await api("/auth/login", {
        method: "POST",
        body: JSON.stringify({
          identifier: $("loginId").value.trim(),
          password: $("loginPass").value,
        }),
      });
      if (data.user.role !== "admin") {
        throw new Error("This account is not an admin");
      }
      token = data.token;
      adminUser = data.user;
      localStorage.setItem("mobipay_admin_token", token);
      showApp();
    } catch (err) {
      $("loginErr").textContent = err.message || "Login failed";
    }
  });

  $("logoutBtn").addEventListener("click", () => {
    token = "";
    adminUser = null;
    localStorage.removeItem("mobipay_admin_token");
    showLogin();
  });

  // Navigation
  document.querySelectorAll(".sidebar .nav").forEach((a) => {
    a.addEventListener("click", (e) => {
      e.preventDefault();
      switchView(a.dataset.view);
    });
  });

  function switchView(name) {
    document.querySelectorAll(".view").forEach((v) => (v.hidden = true));
    document.querySelectorAll(".sidebar .nav").forEach((n) => n.classList.remove("active"));
    const el = $("view-" + name);
    if (el) el.hidden = false;
    const nav = document.querySelector(`.sidebar .nav[data-view="${name}"]`);
    if (nav) nav.classList.add("active");
    $("pageTitle").textContent =
      { overview: "Overview", users: "Users", announcements: "Announcements", settings: "Settings", logs: "Admin logs" }[
        name
      ] || name;
    if (name === "overview") loadOverview();
    if (name === "users") loadUsers();
    if (name === "announcements") loadAnnouncements();
    if (name === "settings") loadSettings();
    if (name === "logs") loadLogs();
  }

  $("refreshBtn").addEventListener("click", () => {
    const active = document.querySelector(".sidebar .nav.active");
    if (active) switchView(active.dataset.view);
  });

  // Overview
  async function loadOverview() {
    try {
      const s = await api("/admin/stats");
      $("statsGrid").innerHTML = [
        ["Users", s.users],
        ["Banned", s.banned],
        ["Total balances", fmt(s.totalBalance)],
        ["Transactions", s.txCount],
        ["Deposits (net)", fmt(s.deposits)],
        ["Withdrawals", fmt(s.withdrawals)],
      ]
        .map(
          ([label, val]) =>
            `<div class="stat"><div class="label">${label}</div><div class="val">${val}</div></div>`
        )
        .join("");

      $("recentTxBody").innerHTML = (s.recentTx || [])
        .map((t) => {
          const name = ((t.first_name || "") + " " + (t.last_name || "")).trim() || t.user_phone || "—";
          const stClass =
            t.status === "completed" ? "ok" : t.status === "failed" ? "bad" : "warn";
          const completeBtn =
            t.status === "pending" && t.type === "deposit"
              ? `<button class="btn sm" data-complete="${t.id}">Complete</button>`
              : "";
          return `<tr>
            <td>${fmtTime(t.created_at)}</td>
            <td>${esc(name)}</td>
            <td>${esc(t.type)}</td>
            <td>${fmt(t.type === "deposit" ? t.net : t.amount)}</td>
            <td><span class="badge ${stClass}">${esc(t.status)}</span></td>
            <td>${completeBtn}</td>
          </tr>`;
        })
        .join("");

      $("recentTxBody").querySelectorAll("[data-complete]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          if (!confirm("Mark this deposit as completed and credit the user?")) return;
          try {
            await api("/admin/transactions/" + btn.dataset.complete + "/complete", {
              method: "POST",
            });
            loadOverview();
          } catch (e) {
            alert(e.message);
          }
        });
      });
    } catch (e) {
      if (e.status === 401 || e.status === 403) {
        token = "";
        localStorage.removeItem("mobipay_admin_token");
        showLogin();
      } else alert(e.message);
    }
  }

  // Users
  let searchTimer;
  $("userSearch").addEventListener("input", () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => loadUsers($("userSearch").value.trim()), 300);
  });

  async function loadUsers(q) {
    try {
      const data = await api("/admin/users" + (q ? "?q=" + encodeURIComponent(q) : ""));
      $("usersBody").innerHTML = (data.users || [])
        .map((u) => {
          const status = u.isBanned
            ? `<span class="badge bad">Banned</span>`
            : u.role === "admin"
            ? `<span class="badge muted">Admin</span>`
            : `<span class="badge ok">Active</span>`;
          const actions =
            u.role === "admin"
              ? "—"
              : `
            <button class="btn sm" data-add="${u.id}" data-name="${esc(u.firstName)}">+ Funds</button>
            <button class="btn sm" data-deduct="${u.id}">− Funds</button>
            ${
              u.isBanned
                ? `<button class="btn sm" data-unban="${u.id}">Unban</button>`
                : `<button class="btn sm danger" data-ban="${u.id}">Ban</button>`
            }
          `;
          return `<tr>
            <td>${esc(u.firstName)} ${esc(u.lastName)}${u.groupName ? "<br><small>" + esc(u.groupName) + "</small>" : ""}</td>
            <td>${esc(u.phone)}<br><small>${esc(u.email || "")}</small></td>
            <td>${fmt(u.balance)}</td>
            <td>${esc(u.accountType)}</td>
            <td>${status}</td>
            <td>${actions}</td>
          </tr>`;
        })
        .join("");

      bindUserActions();
    } catch (e) {
      alert(e.message);
    }
  }

  function bindUserActions() {
    $("usersBody").querySelectorAll("[data-add]").forEach((btn) => {
      btn.addEventListener("click", () =>
        openModal("Add funds", `
          <p>Credit balance for this user.</p>
          <label>Amount (UGX)</label>
          <input type="number" id="mAmount" min="1" step="100" />
          <label>Note</label>
          <input type="text" id="mNote" value="Admin credit" />
        `, async () => {
          const amount = Number($("mAmount").value);
          const note = $("mNote").value;
          await api("/admin/users/" + btn.dataset.add + "/add-funds", {
            method: "POST",
            body: JSON.stringify({ amount, note }),
          });
          loadUsers($("userSearch").value.trim());
        })
      );
    });
    $("usersBody").querySelectorAll("[data-deduct]").forEach((btn) => {
      btn.addEventListener("click", () =>
        openModal("Deduct funds", `
          <p>Debit balance from this user.</p>
          <label>Amount (UGX)</label>
          <input type="number" id="mAmount" min="1" step="100" />
          <label>Note</label>
          <input type="text" id="mNote" value="Admin debit" />
        `, async () => {
          const amount = Number($("mAmount").value);
          const note = $("mNote").value;
          await api("/admin/users/" + btn.dataset.deduct + "/deduct-funds", {
            method: "POST",
            body: JSON.stringify({ amount, note }),
          });
          loadUsers($("userSearch").value.trim());
        })
      );
    });
    $("usersBody").querySelectorAll("[data-ban]").forEach((btn) => {
      btn.addEventListener("click", () =>
        openModal("Ban account", `
          <label>Reason</label>
          <input type="text" id="mReason" value="Violated terms" />
        `, async () => {
          await api("/admin/users/" + btn.dataset.ban + "/ban", {
            method: "POST",
            body: JSON.stringify({ reason: $("mReason").value }),
          });
          loadUsers($("userSearch").value.trim());
        })
      );
    });
    $("usersBody").querySelectorAll("[data-unban]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!confirm("Unban this user?")) return;
        await api("/admin/users/" + btn.dataset.unban + "/unban", { method: "POST" });
        loadUsers($("userSearch").value.trim());
      });
    });
  }

  // Announcements
  async function loadAnnouncements() {
    const data = await api("/admin/announcements");
    $("annList").innerHTML = (data.announcements || [])
      .map(
        (a) => `
      <div class="ann-item">
        <div>
          <h4>${esc(a.title)} ${a.is_active ? '<span class="badge ok">Active</span>' : '<span class="badge muted">Off</span>'}</h4>
          <p>${esc(a.body)}</p>
          <small>${fmtTime(a.created_at)}</small>
        </div>
        <div>
          <button class="btn sm" data-toggle="${a.id}" data-active="${a.is_active}">${a.is_active ? "Disable" : "Enable"}</button>
          <button class="btn sm danger" data-del="${a.id}">Delete</button>
        </div>
      </div>`
      )
      .join("") || "<p class='msg'>No announcements yet.</p>";

    $("annList").querySelectorAll("[data-toggle]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await api("/admin/announcements/" + btn.dataset.toggle, {
          method: "PATCH",
          body: JSON.stringify({ is_active: btn.dataset.active === "1" ? 0 : 1 }),
        });
        loadAnnouncements();
      });
    });
    $("annList").querySelectorAll("[data-del]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!confirm("Delete announcement?")) return;
        await api("/admin/announcements/" + btn.dataset.del, { method: "DELETE" });
        loadAnnouncements();
      });
    });
  }

  $("annForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      await api("/admin/announcements", {
        method: "POST",
        body: JSON.stringify({
          title: $("annTitle").value.trim(),
          body: $("annBody").value.trim(),
        }),
      });
      $("annTitle").value = "";
      $("annBody").value = "";
      loadAnnouncements();
    } catch (err) {
      alert(err.message);
    }
  });

  // Settings
  async function loadSettings() {
    const data = await api("/admin/settings");
    const s = data.settings || {};
    $("setDepFee").value = s.deposit_fee_percent || 7;
    $("setWdFee").value = s.withdraw_fee_percent || 10;
    $("setMinDep").value = s.min_deposit || 500;
    $("setMinWd").value = s.min_withdraw || 500;
    $("setSiteName").value = s.site_name || "Mobipay";
    $("setMaint").value = s.maintenance_mode || "0";
    $("setMarzB64").value = "";
    $("setMarzB64").placeholder = s.marz_auth_base64_set ? "Set (hidden) — paste to replace" : "Not set";
    $("setMarzKey").value = s.marz_api_key || "";
    $("setMarzSecret").value = "";
    $("setMarzUrl").value = s.marz_base_url || "";
    $("settingsMsg").textContent = "";
  }

  $("settingsForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const body = {
      deposit_fee_percent: $("setDepFee").value,
      withdraw_fee_percent: $("setWdFee").value,
      min_deposit: $("setMinDep").value,
      min_withdraw: $("setMinWd").value,
      site_name: $("setSiteName").value,
      maintenance_mode: $("setMaint").value,
      marz_base_url: $("setMarzUrl").value,
      marz_api_key: $("setMarzKey").value,
    };
    if ($("setMarzB64").value.trim()) body.marz_auth_base64 = $("setMarzB64").value.trim();
    if ($("setMarzSecret").value.trim()) body.marz_api_secret = $("setMarzSecret").value.trim();
    try {
      await api("/admin/settings", { method: "PUT", body: JSON.stringify(body) });
      $("settingsMsg").textContent = "Settings saved.";
      $("settingsMsg").className = "msg ok";
    } catch (err) {
      $("settingsMsg").textContent = err.message;
      $("settingsMsg").className = "msg err";
    }
  });

  // Logs
  async function loadLogs() {
    const data = await api("/admin/logs");
    $("logsBody").innerHTML = (data.logs || [])
      .map(
        (l) => `<tr>
        <td>${fmtTime(l.created_at)}</td>
        <td>${esc(l.action)}</td>
        <td>${esc(l.target_user_id || "—")}</td>
        <td>${esc(l.details || "")}</td>
      </tr>`
      )
      .join("");
  }

  // Modal
  let modalOkHandler = null;
  function openModal(title, html, onOk) {
    $("modalTitle").textContent = title;
    $("modalBody").innerHTML = html;
    $("modal").hidden = false;
    modalOkHandler = onOk;
  }
  $("modalCancel").addEventListener("click", () => {
    $("modal").hidden = true;
    modalOkHandler = null;
  });
  $("modalOk").addEventListener("click", async () => {
    if (!modalOkHandler) return;
    try {
      await modalOkHandler();
      $("modal").hidden = true;
      modalOkHandler = null;
    } catch (e) {
      alert(e.message);
    }
  });

  function esc(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // Boot
  (async () => {
    if (!token) {
      showLogin();
      return;
    }
    try {
      const data = await api("/auth/me");
      if (data.user.role !== "admin") throw new Error("Not admin");
      adminUser = data.user;
      showApp();
    } catch {
      token = "";
      localStorage.removeItem("mobipay_admin_token");
      showLogin();
    }
  })();
})();
