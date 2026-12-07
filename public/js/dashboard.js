(function () {
  var session = MobipayAuth.requireAuth();
  if (!session) return;

  var balanceVisible = true;
  var pendingAvatarData = null; // data URL while editing

  function formatUGX(n) {
    return MobipayAuth.formatUGX(n);
  }

  function initials(s) {
    return ((s.firstName && s.firstName[0]) || "") + ((s.lastName && s.lastName[0]) || "");
  }

  function displayName(s) {
    if (s.accountType === "group" && s.groupName) return s.groupName;
    return s.firstName + " " + s.lastName;
  }

  function applyUserUI(s) {
    session = s;
    var name = displayName(s);
    document.getElementById("sidebarName").textContent = name;
    document.getElementById("sidebarMeta").textContent =
      (s.accountType === "group" ? "SACCO / Group · " : "Individual · ") + "Uganda · UGX";

    document.getElementById("welcomeTitle").textContent = "Welcome, " + s.firstName;
    document.getElementById("welcomeSub").textContent =
      s.accountType === "group"
        ? "Managing " + (s.groupName || "your group") + " · Start by inviting members and collecting savings."
        : "Your wallet starts at zero. Deposit or receive money to begin.";

    // Balances — always from stored user (new users = 0)
    var bal = typeof s.balance === "number" ? s.balance : 0;
    var gbal = typeof s.groupBalance === "number" ? s.groupBalance : 0;
    document.getElementById("balanceValue").textContent = balanceVisible ? formatUGX(bal) : "••••••••";
    document.getElementById("groupBalanceValue").textContent = balanceVisible ? formatUGX(gbal) : "••••••••";
    document.getElementById("balanceSub").textContent =
      bal > 0 ? "Personal wallet · Uganda" : "Personal wallet · No deposits yet";
    document.getElementById("groupBalanceSub").textContent =
      gbal > 0 ? "Group wallets" : "No groups yet";

    document.getElementById("monthContribValue").textContent = formatUGX(0);
    document.getElementById("monthContribSub").textContent = "Start saving to see activity";

    // Sidebar avatar
    var sideAv = document.getElementById("sidebarAvatar");
    if (sideAv) {
      if (s.avatar) {
        sideAv.innerHTML = '<img src="' + s.avatar + '" alt="" />';
      } else {
        sideAv.textContent = initials(s).toUpperCase() || "M";
      }
    }

    // Settings form fields
    document.getElementById("setFirstName").value = s.firstName || "";
    document.getElementById("setLastName").value = s.lastName || "";
    document.getElementById("setPhone").value = s.phone || "";
    document.getElementById("setEmail").value = s.email || "";
    document.getElementById("setBio").value = s.bio || "";
    document.getElementById("setGroupName").value = s.groupName || "";
    document.getElementById("setAccountType").value =
      s.accountType === "group" ? "SACCO / Group" : "Individual";
    document.getElementById("setGroupWrap").style.display =
      s.accountType === "group" ? "block" : "none";
    document.getElementById("setPassword").value = "";

    renderSettingsAvatar(s.avatar, s);
  }

  function renderSettingsAvatar(avatar, s) {
    var img = document.getElementById("settingsAvatarImg");
    var fallback = document.getElementById("settingsAv");
    var removeBtn = document.getElementById("removeAvatarBtn");
    if (avatar) {
      img.src = avatar;
      img.style.display = "block";
      fallback.style.display = "none";
      removeBtn.style.display = "inline-flex";
    } else {
      img.style.display = "none";
      img.removeAttribute("src");
      fallback.style.display = "grid";
      fallback.textContent = initials(s || session).toUpperCase() || "—";
      removeBtn.style.display = "none";
    }
  }

  // Inject sidebar avatar element if missing
  (function setupSidebarAvatar() {
    var userBox = document.querySelector(".sidebar-user");
    if (!userBox || document.getElementById("sidebarAvatar")) return;
    var row = document.createElement("div");
    row.className = "sidebar-user-row";
    var av = document.createElement("div");
    av.className = "sidebar-avatar";
    av.id = "sidebarAvatar";
    av.textContent = "M";
    var text = document.createElement("div");
    text.innerHTML = userBox.innerHTML;
    userBox.innerHTML = "";
    row.appendChild(av);
    row.appendChild(text);
    userBox.appendChild(row);
  })();

  applyUserUI(session);

  // Clock
  var now = new Date();
  document.getElementById("welcomeDate").textContent = now.toLocaleDateString("en-UG", {
    weekday: "long", year: "numeric", month: "long", day: "numeric"
  });
  function tick() {
    document.getElementById("welcomeTime").textContent =
      new Date().toLocaleTimeString("en-UG", { hour: "2-digit", minute: "2-digit", second: "2-digit" }) + " EAT";
  }
  tick();
  setInterval(tick, 1000);

  // Balance toggle
  document.getElementById("toggleBalance").addEventListener("click", function () {
    balanceVisible = !balanceVisible;
    applyUserUI(session);
  });

  // Navigation
  var titles = {
    overview: "Dashboard",
    transactions: "Transactions",
    statements: "Statements",
    groups: "My Groups",
    contributions: "Contributions",
    goals: "Savings Goals",
    members: "Members",
    deposit: "Deposit",
    withdraw: "Withdraw",
    send: "Send Money",
    links: "Payment Links",
    airtime: "Airtime & Data",
    bills: "Bill Payments",
    settings: "Settings"
  };

  function showView(name) {
    document.querySelectorAll(".view-panel").forEach(function (p) {
      p.classList.remove("active");
    });
    var panel = document.getElementById("view-" + name);
    if (panel) panel.classList.add("active");
    document.querySelectorAll(".nav-item").forEach(function (n) {
      n.classList.toggle("active", n.getAttribute("data-view") === name);
    });
    document.getElementById("pageTitle").textContent = titles[name] || "Dashboard";
    document.getElementById("sidebar").classList.remove("open");
    if (name === "settings") {
      pendingAvatarData = null;
      applyUserUI(MobipayAuth.getSession());
      document.getElementById("avatarInput").value = "";
      hideSettingsMsg();
    }
    if (name === "deposit" || name === "withdraw" || name === "transactions" || name === "overview") {
      if (typeof refreshPaymentUI === "function") refreshPaymentUI();
    }
  }

  document.querySelectorAll("[data-view]").forEach(function (el) {
    el.addEventListener("click", function (e) {
      e.preventDefault();
      showView(el.getAttribute("data-view"));
    });
  });

  document.getElementById("menuBtn").addEventListener("click", function () {
    document.getElementById("sidebar").classList.toggle("open");
  });

  document.getElementById("logoutBtn").addEventListener("click", function () {
    MobipayAuth.logout();
  });

  // --- Settings: avatar upload ---
  document.getElementById("avatarInput").addEventListener("change", function (e) {
    var file = e.target.files && e.target.files[0];
    if (!file) return;
    if (!/^image\/(jpeg|png|webp)$/i.test(file.type)) {
      showSettingsMsg("Please choose a JPG, PNG or WebP image.", true);
      return;
    }
    if (file.size > 1.2 * 1024 * 1024) {
      showSettingsMsg("Image is too large. Please use a file under 1MB.", true);
      return;
    }
    var reader = new FileReader();
    reader.onload = function () {
      var dataUrl = reader.result;
      // Resize lightly via canvas to keep localStorage small
      var img = new Image();
      img.onload = function () {
        var max = 256;
        var w = img.width;
        var h = img.height;
        if (w > max || h > max) {
          if (w > h) {
            h = Math.round((h * max) / w);
            w = max;
          } else {
            w = Math.round((w * max) / h);
            h = max;
          }
        }
        var canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        var ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, w, h);
        pendingAvatarData = canvas.toDataURL("image/jpeg", 0.85);
        renderSettingsAvatar(pendingAvatarData, session);
        showSettingsMsg("Photo ready — click Save changes to keep it.", false);
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });

  document.getElementById("removeAvatarBtn").addEventListener("click", function () {
    pendingAvatarData = "";
    renderSettingsAvatar("", session);
    showSettingsMsg("Photo will be removed when you save.", false);
  });

  function showSettingsMsg(text, isErr) {
    var el = document.getElementById("settingsMsg");
    el.style.display = "block";
    el.textContent = text;
    el.className = "settings-msg " + (isErr ? "err" : "ok");
  }
  function hideSettingsMsg() {
    var el = document.getElementById("settingsMsg");
    el.style.display = "none";
    el.textContent = "";
  }

  document.getElementById("settingsForm").addEventListener("submit", async function (e) {
    e.preventDefault();
    var opts = {
      firstName: document.getElementById("setFirstName").value.trim(),
      lastName: document.getElementById("setLastName").value.trim(),
      phone: document.getElementById("setPhone").value.trim(),
      email: document.getElementById("setEmail").value.trim(),
      bio: document.getElementById("setBio").value.trim(),
      groupName: document.getElementById("setGroupName").value.trim(),
      password: document.getElementById("setPassword").value
    };
    if (pendingAvatarData !== null) {
      opts.avatar = pendingAvatarData;
    }
    var result = await MobipayAuth.updateProfile(opts);
    if (!result.ok) {
      showSettingsMsg(result.error || "Could not save.", true);
      return;
    }
    pendingAvatarData = null;
    document.getElementById("avatarInput").value = "";
    applyUserUI(result.session);
    showSettingsMsg("Profile saved successfully.", false);
  });

  document.getElementById("settingsReset").addEventListener("click", function () {
    pendingAvatarData = null;
    document.getElementById("avatarInput").value = "";
    applyUserUI(MobipayAuth.getSession());
    hideSettingsMsg();
  });

  // --- Modals (demo actions — do not credit balance) ---
  var modal = document.getElementById("actionModal");
  var modalTitle = document.getElementById("modalTitle");
  var modalDesc = document.getElementById("modalDesc");

  var actionCopy = {
    send: { title: "Send money", desc: "Send to MTN, Airtel or bank. Balance is not changed in this demo until a real payment API is connected." },
    receive: { title: "Request money", desc: "Share your number or a payment link. Incoming funds will only appear after a real deposit." },
    contribute: { title: "Record contribution", desc: "Log a member contribution. Group balance stays at zero until real collections are wired up." },
    link: { title: "Create payment link", desc: "Fixed or open amount — share via WhatsApp." },
    airtime: { title: "Buy airtime / data", desc: "MTN or Airtel — requires wallet balance from real deposits." },
    bills: { title: "Pay a bill", desc: "UMEME, NWSC, DSTV / GOTV." },
    group: { title: "Create group wallet", desc: "Start a SACCO or savings group. New groups start with zero balance." },
    goal: { title: "New savings goal", desc: "Set a target. Progress stays at zero until you save." }
  };

  function openModal(action) {
    var c = actionCopy[action] || { title: "Action", desc: "Demo only." };
    modalTitle.textContent = c.title;
    modalDesc.textContent = c.desc;
    document.getElementById("modalPhone").value = "";
    document.getElementById("modalAmount").value = "";
    modal.classList.add("open");
  }

  document.querySelectorAll("[data-action]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      openModal(btn.getAttribute("data-action"));
    });
  });
  document.getElementById("quickSendBtn").addEventListener("click", function () {
    openModal("send");
  });
  document.getElementById("modalCancel").addEventListener("click", function () {
    modal.classList.remove("open");
  });
  document.getElementById("modalConfirm").addEventListener("click", function () {
    modal.classList.remove("open");
    alert("Action noted. No money was credited — balances stay at zero until real savings or payments are connected.");
  });
  modal.addEventListener("click", function (e) {
    if (e.target === modal) modal.classList.remove("open");
  });

  document.getElementById("refreshBtn").addEventListener("click", function () {
    var btn = this;
    btn.textContent = "Refreshing…";
    var fresh = MobipayAuth.requireAuth();
    if (fresh) applyUserUI(fresh);
    setTimeout(function () {
      btn.textContent = "Refresh";
    }, 500);
  });


  // ========== Deposits / Withdrawals (API) ==========
  function showPayMsg(id, text, isErr) {
    var el = document.getElementById(id);
    if (!el) return;
    el.style.display = "block";
    el.textContent = text;
    el.className = "settings-msg " + (isErr ? "err" : "ok");
  }

  var cachedTx = [];

  async function loadTx() {
    try {
      cachedTx = await MobipayPayments.getTransactions();
    } catch (e) {
      cachedTx = [];
    }
    return cachedTx;
  }

  function renderTxList(containerId, types) {
    var el = document.getElementById(containerId);
    if (!el) return;
    var list = cachedTx.filter(function (t) {
      return types.indexOf(t.type) >= 0;
    });
    if (!list.length) {
      el.innerHTML = '<p class="empty-hint">None yet.</p>';
      return;
    }
    el.innerHTML = list.slice(0, 15).map(function (t) {
      var statusClass = t.status === "completed" ? "success" : t.status === "failed" ? "failed" : "pending";
      var amt = t.amount != null ? t.amount : t.gross;
      return (
        '<div class="group-item" style="align-items:flex-start;">' +
        '<div class="group-info">' +
        "<strong>" +
        (t.type === "deposit" ? "Deposit" : t.type === "withdraw" ? "Withdraw" : t.type) +
        " · " +
        MobipayPayments.formatUGX(amt) +
        "</strong>" +
        "<span>" +
        (t.phone || "") +
        " · Fee " +
        MobipayPayments.formatUGX(t.fee) +
        " · Net " +
        MobipayPayments.formatUGX(t.net) +
        "<br/>" +
        new Date(t.createdAt).toLocaleString() +
        ' · <span class="status-pill ' +
        statusClass +
        '">' +
        t.status +
        "</span></span>" +
        (t.status === "pending" && t.type === "deposit"
          ? ' <button type="button" class="top-btn secondary" style="margin-top:0.4rem;padding:0.25rem 0.6rem;font-size:0.8rem;" data-check-dep="' +
            t.id +
            '">Check status</button>'
          : "") +
        "</div></div>"
      );
    }).join("");

    el.querySelectorAll("[data-check-dep]").forEach(function (btn) {
      btn.addEventListener("click", async function () {
        btn.textContent = "Checking…";
        try {
          var r = await MobipayPayments.confirmDeposit(btn.getAttribute("data-check-dep"));
          if (r.user) {
            session = r.user;
            localStorage.setItem("mobipay_user", JSON.stringify(r.user));
          }
          applyUserUI(session);
          await refreshPaymentUI();
        } catch (e) {
          alert(e.message || "Could not refresh status");
          btn.textContent = "Check status";
        }
      });
    });
  }

  async function refreshPaymentUI() {
    try {
      session = (await MobipayAuth.refreshUser()) || session;
    } catch (e) {}
    applyUserUI(session);
    await loadTx();
    renderTxList("depositHistory", ["deposit"]);
    renderTxList("withdrawHistory", ["withdraw"]);

    var all = cachedTx;
    var ov = document.getElementById("overviewTxBody");
    if (ov) {
      if (!all.length) {
        ov.innerHTML = '<p class="empty-hint">No transactions yet. Deposit money to get started — 7% fee applies.</p>';
      } else {
        ov.innerHTML =
          '<table class="tx-table"><thead><tr><th>Type</th><th>Details</th><th>Status</th><th>Amount</th></tr></thead><tbody>' +
          all.slice(0, 8).map(function (t) {
            var sign = t.type === "deposit" && t.status === "completed" ? "+" : t.type === "withdraw" ? "−" : "";
            var amt = t.type === "deposit" ? t.net : t.amount;
            return (
              "<tr><td>" +
              t.type +
              "</td><td>" +
              (t.phone || "") +
              "<br><small style='color:var(--dash-muted)'>" +
              new Date(t.createdAt).toLocaleString() +
              "</small></td><td><span class='status-pill " +
              (t.status === "completed" ? "success" : t.status === "failed" ? "failed" : "pending") +
              "'>" +
              t.status +
              "</span></td><td class='" +
              (t.type === "deposit" ? "amt-in" : "amt-out") +
              "'>" +
              sign +
              MobipayPayments.formatUGX(amt).replace("UGX ", "") +
              "</td></tr>"
            );
          }).join("") +
          "</tbody></table>";
      }
    }
    var tbody = document.getElementById("allTxBody");
    if (tbody) {
      if (!all.length) {
        tbody.innerHTML =
          '<tr><td colspan="6" style="text-align:center;color:var(--dash-muted);padding:2rem;">No transactions yet.</td></tr>';
      } else {
        tbody.innerHTML = all.map(function (t) {
          return (
            "<tr><td>" +
            new Date(t.createdAt).toLocaleDateString() +
            "</td><td>" +
            t.type +
            "</td><td>" +
            (t.description || "") +
            " · " +
            (t.phone || "") +
            "</td><td>MoMo</td><td><span class='status-pill " +
            (t.status === "completed" ? "success" : t.status === "failed" ? "failed" : "pending") +
            "'>" +
            t.status +
            "</span></td><td>" +
            MobipayPayments.formatUGX(t.type === "deposit" ? t.net : t.amount) +
            "</td></tr>"
          );
        }).join("");
      }
    }
  }

  // Deposit form
  var depForm = document.getElementById("depositForm");
  if (depForm) {
    depForm.addEventListener("submit", async function (e) {
      e.preventDefault();
      var phone = (document.getElementById("depPhone") || {}).value || session.phone;
      var amount = Number((document.getElementById("depAmount") || {}).value);
      try {
        showPayMsg("depositMsg", "Sending request to mobile money…");
        var r = await MobipayPayments.deposit(phone, amount);
        showPayMsg("depositMsg", r.message || "Approve on your phone, then tap Check status.");
        await refreshPaymentUI();
      } catch (err) {
        showPayMsg("depositMsg", err.message || "Deposit failed", true);
      }
    });
  }

  // Withdraw form
  var wdForm = document.getElementById("withdrawForm");
  if (wdForm) {
    wdForm.addEventListener("submit", async function (e) {
      e.preventDefault();
      var phone = (document.getElementById("wdPhone") || {}).value || session.phone;
      var amount = Number((document.getElementById("wdAmount") || {}).value);
      try {
        showPayMsg("withdrawMsg", "Processing withdrawal…");
        var r = await MobipayPayments.withdraw(phone, amount);
        if (r.user) {
          session = r.user;
          localStorage.setItem("mobipay_user", JSON.stringify(r.user));
        }
        showPayMsg("withdrawMsg", r.message || "Withdrawal sent.");
        applyUserUI(session);
        await refreshPaymentUI();
      } catch (err) {
        showPayMsg("withdrawMsg", err.message || "Withdraw failed", true);
      }
    });
  }

  // Fee live preview
  var depAmount = document.getElementById("depAmount");
  if (depAmount) {
    depAmount.addEventListener("input", function () {
      var g = Number(this.value) || 0;
      var net = MobipayPayments.netAfterDepositFee(g);
      var fee = MobipayPayments.feeOnDeposit(g);
      var el = document.getElementById("depFeePreview");
      if (el) {
        el.textContent = g
          ? "You pay " + MobipayPayments.formatUGX(g) + " · Fee 7% (" + MobipayPayments.formatUGX(fee) + ") · Credited " + MobipayPayments.formatUGX(net)
          : "";
      }
    });
  }
  var wdAmount = document.getElementById("wdAmount");
  if (wdAmount) {
    wdAmount.addEventListener("input", function () {
      var g = Number(this.value) || 0;
      var net = MobipayPayments.netAfterWithdrawFee(g);
      var fee = MobipayPayments.feeOnWithdraw(g);
      var el = document.getElementById("wdFeePreview");
      if (el) {
        el.textContent = g
          ? "From wallet " + MobipayPayments.formatUGX(g) + " · Fee 10% (" + MobipayPayments.formatUGX(fee) + ") · Sent " + MobipayPayments.formatUGX(net)
          : "";
      }
    });
  }

  // Pre-fill phones
  try {
    var dp = document.getElementById("depPhone");
    var wp = document.getElementById("wdPhone");
    if (dp && session.phone) dp.value = session.phone;
    if (wp && session.phone) wp.value = session.phone;
  } catch (e) {}

  // Initial load
  MobipayPayments.loadFees().then(function () {
    refreshPaymentUI();
  });

  // Load announcements into overview if container exists
  MobipayPayments.getAnnouncements().then(function (list) {
    var box = document.getElementById("announcementsBox");
    if (!box || !list.length) return;
    box.innerHTML = list.map(function (a) {
      return '<div class="group-item"><div class="group-info"><strong>' + a.title + '</strong><span>' + a.body + '</span></div></div>';
    }).join("");
  }).catch(function () {});

