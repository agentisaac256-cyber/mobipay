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

  document.getElementById("settingsForm").addEventListener("submit", function (e) {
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
    var result = MobipayAuth.updateProfile(opts);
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


  // ========== Deposits / Withdrawals ==========
  function showPayMsg(id, text, isErr) {
    var el = document.getElementById(id);
    if (!el) return;
    el.style.display = "block";
    el.textContent = text;
    el.className = "settings-msg " + (isErr ? "err" : "ok");
  }

  function renderTxList(containerId, types) {
    var el = document.getElementById(containerId);
    if (!el || !window.MobipayPayments) return;
    var list = MobipayPayments.getUserTx(session.id).filter(function (t) {
      return types.indexOf(t.type) >= 0;
    });
    if (!list.length) {
      el.innerHTML = '<p class="empty-hint">None yet.</p>';
      return;
    }
    el.innerHTML = list.slice(0, 15).map(function (t) {
      var statusClass = t.status === "completed" ? "success" : t.status === "failed" ? "failed" : "pending";
      return (
        '<div class="group-item" style="align-items:flex-start;">' +
        '<div class="group-info">' +
        "<strong>" +
        (t.type === "deposit" ? "Deposit" : "Withdraw") +
        " · " +
        MobipayPayments.formatUGX(t.gross) +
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
          await MobipayPayments.refreshDepositStatus(btn.getAttribute("data-check-dep"));
          session = MobipayAuth.getSession();
          applyUserUI(session);
          refreshPaymentUI();
        } catch (e) {
          alert(e.message || "Could not refresh status");
          btn.textContent = "Check status";
        }
      });
    });
  }

  function refreshPaymentUI() {
    session = MobipayAuth.getSession() || session;
    applyUserUI(session);
    renderTxList("depositHistory", ["deposit"]);
    renderTxList("withdrawHistory", ["withdraw"]);

    // overview + all transactions
    var all = (window.MobipayPayments && MobipayPayments.getUserTx(session.id)) || [];
    var ov = document.getElementById("overviewTxBody");
    if (ov) {
      if (!all.length) {
        ov.innerHTML = '<p class="empty-hint">No transactions yet. Deposit money to get started — 7% fee applies.</p>';
      } else {
        ov.innerHTML =
          '<table class="tx-table"><thead><tr><th>Type</th><th>Details</th><th>Status</th><th>Amount</th></tr></thead><tbody>' +
          all.slice(0, 8).map(function (t) {
            var sign = t.type === "deposit" && t.status === "completed" ? "+" : t.type === "withdraw" ? "−" : "";
            var amt = t.type === "deposit" ? t.net : t.gross;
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
            MobipayPayments.formatUGX(t.type === "deposit" ? t.net : t.gross) +
            "</td></tr>"
          );
        }).join("");
      }
    }

    var cred = window.MobipayPayments && MobipayPayments.hasCredentials();
    var hint = document.getElementById("apiCredHint");
    if (!hint) {
      // optional
    }
  }

  // Fee live preview
  var depAmount = document.getElementById("depAmount");
  if (depAmount) {
    depAmount.addEventListener("input", function () {
      var g = Number(this.value) || 0;
      var net = MobipayPayments.netAfterDepositFee(g);
      var fee = MobipayPayments.feeOnDeposit(g);
      document.getElementById("depFeePreview").textContent = g
        ? "You pay " +
          MobipayPayments.formatUGX(g) +
          " · Fee 7% (" +
          MobipayPayments.formatUGX(fee) +
          ") · Credited " +
          MobipayPayments.formatUGX(net)
        : "";
    });
  }
  var wdAmount = document.getElementById("wdAmount");
  if (wdAmount) {
    wdAmount.addEventListener("input", function () {
      var g = Number(this.value) || 0;
      var net = MobipayPayments.netAfterWithdrawFee(g);
      var fee = MobipayPayments.feeOnWithdraw(g);
      document.getElementById("wdFeePreview").textContent = g
        ? "From wallet " +
          MobipayPayments.formatUGX(g) +
          " · Fee 10% (" +
          MobipayPayments.formatUGX(fee) +
          ") · Sent to phone " +
          MobipayPayments.formatUGX(net)
        : "";
    });
  }

  // Prefill phones
  if (document.getElementById("depPhone")) {
    document.getElementById("depPhone").value = session.phone || "";
  }
  if (document.getElementById("wdPhone")) {
    document.getElementById("wdPhone").value = session.phone || "";
  }

  var depForm = document.getElementById("depositForm");
  if (depForm) {
    depForm.addEventListener("submit", async function (e) {
      e.preventDefault();
      var btn = document.getElementById("depSubmit");
      btn.disabled = true;
      btn.textContent = "Sending prompt…";
      try {
        var result = await MobipayPayments.startDeposit({
          userId: session.id,
          phone: document.getElementById("depPhone").value,
          amount: document.getElementById("depAmount").value
        });
        if (result.demo) {
          showPayMsg(
            "depositMsg",
            "Deposit recorded as pending. Add MarzPay credentials in js/config.js so customers get a real MoMo prompt. Balance is only credited after a successful payment.",
            true
          );
        } else {
          showPayMsg(
            "depositMsg",
            "Check your phone and approve the payment. Then click Check status — your wallet is credited only after success (minus 7% fee).",
            false
          );
          // poll a few times
          var txId = result.tx && result.tx.id;
          if (txId) {
            var tries = 0;
            var timer = setInterval(async function () {
              tries++;
              try {
                var t = await MobipayPayments.refreshDepositStatus(txId);
                if (t && (t.status === "completed" || t.status === "failed" || tries >= 12)) {
                  clearInterval(timer);
                  session = MobipayAuth.getSession();
                  applyUserUI(session);
                  refreshPaymentUI();
                  if (t.status === "completed") {
                    showPayMsg("depositMsg", "Payment received. " + MobipayPayments.formatUGX(t.net) + " credited to your wallet.", false);
                  }
                }
              } catch (err) {
                if (tries >= 12) clearInterval(timer);
              }
            }, 5000);
          }
        }
        document.getElementById("depAmount").value = "";
        document.getElementById("depFeePreview").textContent = "";
        refreshPaymentUI();
      } catch (err) {
        showPayMsg("depositMsg", err.message || "Deposit failed", true);
      }
      btn.disabled = false;
      btn.textContent = "Pay with mobile money";
    });
  }

  var wdForm = document.getElementById("withdrawForm");
  if (wdForm) {
    wdForm.addEventListener("submit", async function (e) {
      e.preventDefault();
      var btn = document.getElementById("wdSubmit");
      btn.disabled = true;
      btn.textContent = "Processing…";
      try {
        await MobipayPayments.startWithdraw({
          userId: session.id,
          phone: document.getElementById("wdPhone").value,
          amount: document.getElementById("wdAmount").value
        });
        session = MobipayAuth.getSession();
        applyUserUI(session);
        refreshPaymentUI();
        showPayMsg(
          "withdrawMsg",
          "Withdrawal submitted. 10% fee deducted from wallet; net amount sent to mobile money.",
          false
        );
        document.getElementById("wdAmount").value = "";
        document.getElementById("wdFeePreview").textContent = "";
      } catch (err) {
        session = MobipayAuth.getSession();
        applyUserUI(session);
        showPayMsg("withdrawMsg", err.message || "Withdraw failed", true);
      }
      btn.disabled = false;
      btn.textContent = "Withdraw";
    });
  }

  refreshPaymentUI();



  // ========== Savings goal wizard ==========
  var wizardState = { years: null, startAmount: null, targetAmount: null };

  function showGoalsList() {
    document.getElementById("goalsListSection").style.display = "block";
    document.getElementById("goalWizardSection").style.display = "none";
    renderGoalsList();
  }

  function showGoalWizard() {
    document.getElementById("goalsListSection").style.display = "none";
    document.getElementById("goalWizardSection").style.display = "block";
    wizardState = { years: null, startAmount: null, targetAmount: null };
    document.querySelectorAll('input[name="goalYears"]').forEach(function (r) { r.checked = false; });
    document.querySelectorAll('input[name="goalStart"]').forEach(function (r) { r.checked = false; });
    document.getElementById("yearsOtherWrap").style.display = "none";
    document.getElementById("startOtherWrap").style.display = "none";
    document.getElementById("goalYearsOther").value = "";
    document.getElementById("goalStartOther").value = "";
    document.getElementById("goalNameInput").value = "";
    goWizardStep(1);
  }

  function goWizardStep(step) {
    [1, 2, 3].forEach(function (n) {
      var pane = document.getElementById("wizardStep" + n);
      if (pane) pane.style.display = n === step ? "block" : "none";
    });
    document.querySelectorAll(".w-step").forEach(function (el) {
      var s = Number(el.getAttribute("data-step"));
      el.classList.toggle("active", s === step);
      el.classList.toggle("done", s < step);
    });
    if (step === 3) fillReview();
  }

  function fillReview() {
    var name = session.firstName || "there";
    document.getElementById("wizardReviewIntro").textContent =
      "Well done " + name + ", setting targets helps you see the path to success. You can update targets at any time.";
    var years = wizardState.years;
    var start = wizardState.startAmount;
    var target = MobipayGoals.suggestedTarget(start, years);
    wizardState.targetAmount = target;
    document.getElementById("reviewTarget").textContent = MobipayGoals.formatUGX(target);
    document.getElementById("reviewYears").textContent = years + (years === 1 ? " year" : " years");
    document.getElementById("reviewStart").textContent = MobipayGoals.formatUGX(start);
  }

  function renderGoalsList() {
    var el = document.getElementById("goalsListBody");
    if (!el || !window.MobipayGoals) return;
    var list = MobipayGoals.forUser(session.id);
    var ov = document.getElementById("overviewGoals");
    if (!list.length) {
      el.innerHTML =
        '<p class="empty-hint">No goals yet. Create one with the wizard to set your target wealth and starting investment.</p>';
      if (ov) {
        ov.innerHTML =
          '<p class="empty-hint">No savings goals yet. Set a target for school fees, emergency funds or long-term wealth.</p>';
      }
      return;
    }
    el.innerHTML = list
      .map(function (g) {
        var pct = g.targetAmount > 0 ? Math.min(100, Math.round((g.currentAmount / g.targetAmount) * 100)) : 0;
        return (
          '<div class="goal-card-item">' +
          '<div class="goal-card-top">' +
          "<div><strong>" +
          (g.name || "Wealth goal") +
          "</strong></div>" +
          '<button type="button" class="top-btn secondary" style="padding:0.25rem 0.6rem;font-size:0.8rem;" data-del-goal="' +
          g.id +
          '">Remove</button>' +
          "</div>" +
          '<div class="goal-meta">' +
          "<span>Target <b>" +
          MobipayGoals.formatUGX(g.targetAmount) +
          "</b></span>" +
          "<span>Horizon <b>" +
          g.years +
          " years</b></span>" +
          "<span>Initial <b>" +
          MobipayGoals.formatUGX(g.startAmount) +
          "</b></span>" +
          "<span>Saved <b>" +
          MobipayGoals.formatUGX(g.currentAmount) +
          "</b></span>" +
          "</div>" +
          '<div class="goal-bar"><div style="width:' +
          pct +
          '%"></div></div>' +
          '<div style="font-size:0.8rem;color:var(--dash-muted);margin-top:0.35rem;">' +
          pct +
          "% of target</div>" +
          "</div>"
        );
      })
      .join("");

    el.querySelectorAll("[data-del-goal]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (!confirm("Remove this goal?")) return;
        MobipayGoals.remove(btn.getAttribute("data-del-goal"), session.id);
        renderGoalsList();
      });
    });

    if (ov) {
      ov.innerHTML = list
        .slice(0, 3)
        .map(function (g) {
          var pct = g.targetAmount > 0 ? Math.min(100, Math.round((g.currentAmount / g.targetAmount) * 100)) : 0;
          return (
            '<div class="goal-item">' +
            '<div class="goal-top"><strong>' +
            (g.name || "Wealth goal") +
            "</strong><span>" +
            MobipayGoals.formatUGX(g.currentAmount) +
            " / " +
            MobipayGoals.formatUGX(g.targetAmount) +
            "</span></div>" +
            '<div class="goal-bar"><div style="width:' +
            pct +
            '%"></div></div></div>'
          );
        })
        .join("");
    }
  }

  var startBtn = document.getElementById("startGoalWizardBtn");
  if (startBtn) startBtn.addEventListener("click", showGoalWizard);
  var cancelBtn = document.getElementById("cancelGoalWizardBtn");
  if (cancelBtn) cancelBtn.addEventListener("click", showGoalsList);

  // Also from quick action data-action=goal
  document.querySelectorAll('[data-action="goal"]').forEach(function (btn) {
    btn.addEventListener("click", function (e) {
      e.preventDefault();
      e.stopImmediatePropagation();
      showView("goals");
      showGoalWizard();
    });
  });

  // Other radios
  document.querySelectorAll('input[name="goalYears"]').forEach(function (r) {
    r.addEventListener("change", function () {
      document.getElementById("yearsOtherWrap").style.display = this.value === "other" ? "block" : "none";
    });
  });
  document.querySelectorAll('input[name="goalStart"]').forEach(function (r) {
    r.addEventListener("change", function () {
      document.getElementById("startOtherWrap").style.display = this.value === "other" ? "block" : "none";
    });
  });

  document.getElementById("wizardNext1").addEventListener("click", function () {
    var sel = document.querySelector('input[name="goalYears"]:checked');
    if (!sel) {
      alert("Please select how many years.");
      return;
    }
    var y = sel.value;
    if (y === "other") {
      y = Number(document.getElementById("goalYearsOther").value);
      if (!y || y < 1 || y > 50) {
        alert("Enter a valid number of years (1–50).");
        return;
      }
    } else {
      y = Number(y);
    }
    wizardState.years = y;
    goWizardStep(2);
  });

  document.getElementById("wizardBack2").addEventListener("click", function () {
    goWizardStep(1);
  });

  document.getElementById("wizardNext2").addEventListener("click", function () {
    var sel = document.querySelector('input[name="goalStart"]:checked');
    if (!sel) {
      alert("Please select a starting amount.");
      return;
    }
    var a = sel.value;
    if (a === "other") {
      a = Number(document.getElementById("goalStartOther").value);
      if (!a || a < 1000) {
        alert("Enter a valid starting amount (at least UGX 1,000).");
        return;
      }
    } else {
      a = Number(a);
    }
    wizardState.startAmount = a;
    goWizardStep(3);
  });

  document.getElementById("wizardBack3").addEventListener("click", function () {
    goWizardStep(2);
  });

  document.getElementById("wizardSaveGoal").addEventListener("click", function () {
    if (!wizardState.years || !wizardState.startAmount) {
      alert("Please complete the previous steps.");
      return;
    }
    var target = wizardState.targetAmount || MobipayGoals.suggestedTarget(wizardState.startAmount, wizardState.years);
    var name = (document.getElementById("goalNameInput").value || "").trim() || "Wealth goal";
    MobipayGoals.create({
      userId: session.id,
      name: name,
      years: wizardState.years,
      startAmount: wizardState.startAmount,
      targetAmount: target
    });
    showGoalsList();
    alert("Goal targets saved.");
  });

  // When opening goals view, show list
  var _origShowView = showView;
  // already defined showView — hook via data-view listener is fine; call render on goals
  document.querySelectorAll('[data-view="goals"]').forEach(function (el) {
    el.addEventListener("click", function () {
      setTimeout(function () {
        showGoalsList();
      }, 0);
    });
  });

  renderGoalsList();

})();
