/**
 * Mobipay wallet ledger + MarzPay collect/send
 * Deposit fee 7% · Withdraw fee 10%
 */
(function (global) {
  var TX_KEY = "mobipay_transactions";

  function cfg() {
    return global.MOBIPAY_CONFIG || {};
  }

  function authHeader() {
    var c = cfg();
    if (c.marzAuthBase64 && String(c.marzAuthBase64).trim()) {
      var b64 = String(c.marzAuthBase64).trim().replace(/^Basic\s+/i, "");
      return "Basic " + b64;
    }
    if (c.apiKey && c.apiSecret) {
      return "Basic " + btoa(c.apiKey + ":" + c.apiSecret);
    }
    return null;
  }

  function hasCredentials() {
    return !!authHeader();
  }

  function uuid() {
    if (crypto && crypto.randomUUID) return crypto.randomUUID();
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) {
      var r = (Math.random() * 16) | 0;
      var v = c === "x" ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  function getAllTx() {
    try {
      return JSON.parse(localStorage.getItem(TX_KEY) || "[]");
    } catch (e) {
      return [];
    }
  }

  function saveAllTx(list) {
    localStorage.setItem(TX_KEY, JSON.stringify(list));
  }

  function getUserTx(userId) {
    return getAllTx()
      .filter(function (t) { return t.userId === userId; })
      .sort(function (a, b) { return (b.createdAt || "").localeCompare(a.createdAt || ""); });
  }

  function addTx(tx) {
    var list = getAllTx();
    list.push(tx);
    saveAllTx(list);
    return tx;
  }

  function updateTx(id, patch) {
    var list = getAllTx();
    var i = list.findIndex(function (t) { return t.id === id; });
    if (i < 0) return null;
    for (var k in patch) list[i][k] = patch[k];
    saveAllTx(list);
    return list[i];
  }

  function depositFeePercent() {
    return Number(cfg().depositFeePercent) || 7;
  }
  function withdrawFeePercent() {
    return Number(cfg().withdrawFeePercent) || 10;
  }

  /** Gross paid by user → net credited after deposit fee */
  function netAfterDepositFee(gross) {
    var fee = depositFeePercent() / 100;
    return Math.floor(Number(gross) * (1 - fee));
  }

  /** Amount leaving wallet → amount sent to phone after withdraw fee */
  function netAfterWithdrawFee(walletAmount) {
    var fee = withdrawFeePercent() / 100;
    return Math.floor(Number(walletAmount) * (1 - fee));
  }

  function feeOnDeposit(gross) {
    return Number(gross) - netAfterDepositFee(gross);
  }
  function feeOnWithdraw(walletAmount) {
    return Number(walletAmount) - netAfterWithdrawFee(walletAmount);
  }

  function adjustUserBalance(userId, delta) {
    var users = JSON.parse(localStorage.getItem("mobipay_users") || "[]");
    var i = users.findIndex(function (u) { return u.id === userId; });
    if (i < 0) return null;
    users[i].balance = Math.max(0, (Number(users[i].balance) || 0) + delta);
    localStorage.setItem("mobipay_users", JSON.stringify(users));
    // refresh session
    var session = JSON.parse(localStorage.getItem("mobipay_session") || "null");
    if (session && session.id === userId) {
      session.balance = users[i].balance;
      localStorage.setItem("mobipay_session", JSON.stringify(session));
    }
    return users[i].balance;
  }

  async function marzRequest(path, options) {
    var auth = authHeader();
    if (!auth) {
      throw new Error("MarzPay credentials missing. Paste them in js/config.js");
    }
    var url = (cfg().baseUrl || "https://wallet.wearemarz.com/api/v1") + path;
    var opts = options || {};
    var headers = Object.assign(
      { Authorization: auth, Accept: "application/json" },
      opts.headers || {}
    );
    var res = await fetch(url, {
      method: opts.method || "GET",
      headers: headers,
      body: opts.body
    });
    var text = await res.text();
    var data;
    try {
      data = JSON.parse(text);
    } catch (e) {
      data = { raw: text };
    }
    if (!res.ok) {
      var msg =
        (data && (data.message || data.error || data.status_message)) ||
        "MarzPay error " + res.status;
      var err = new Error(typeof msg === "string" ? msg : JSON.stringify(msg));
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  /**
   * Start deposit: collect `gross` from phone via MarzPay.
   * On completed status, credit net (after 7%) to user wallet.
   */
  async function startDeposit(opts) {
    var userId = opts.userId;
    var phone = MobipayAuth.normalizePhone(opts.phone);
    var gross = Math.round(Number(opts.amount));
    if (!userId) throw new Error("Not signed in");
    if (!phone || phone.length < 12) throw new Error("Valid Uganda phone required");
    if (!gross || gross < 500) throw new Error("Minimum deposit is UGX 500");

    var net = netAfterDepositFee(gross);
    var fee = feeOnDeposit(gross);
    var ref = uuid();
    var tx = addTx({
      id: "tx_" + Date.now() + "_" + Math.random().toString(36).slice(2, 8),
      userId: userId,
      type: "deposit",
      status: "pending",
      gross: gross,
      fee: fee,
      net: net,
      phone: phone,
      reference: ref,
      marzUuid: null,
      description: "Deposit via mobile money",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });

    if (!hasCredentials()) {
      // Offline demo: mark pending — admin can complete; do NOT auto-credit without payment
      updateTx(tx.id, {
        status: "awaiting_payment",
        note: "No MarzPay keys in config.js — approve MoMo on phone when API is connected"
      });
      return { tx: updateTx(tx.id, {}), demo: true };
    }

    var body = {
      amount: gross,
      phone_number: phone,
      country: cfg().country || "UG",
      reference: ref,
      description: "Mobipay deposit",
      metadata: [{ userId: userId }, { txId: tx.id }]
    };

    var data = await marzRequest("/collect-money", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });

    var marzUuid =
      (data.data && data.data.transaction && data.data.transaction.uuid) ||
      (data.data && data.data.collection && data.data.collection.uuid) ||
      (data.transaction && data.transaction.uuid) ||
      null;

    updateTx(tx.id, {
      status: "pending",
      marzUuid: marzUuid,
      marzResponse: data,
      updatedAt: new Date().toISOString()
    });

    return { tx: getUserTx(userId).find(function (t) { return t.id === tx.id; }), marz: data };
  }

  /**
   * Poll collection status; if completed, credit net once.
   */
  async function refreshDepositStatus(txId) {
    var list = getAllTx();
    var tx = list.find(function (t) { return t.id === txId; });
    if (!tx || tx.type !== "deposit") throw new Error("Deposit not found");
    if (tx.status === "completed") return tx;
    if (tx.credited) return tx;

    if (!tx.marzUuid && !hasCredentials()) {
      return tx;
    }

    if (!tx.marzUuid) return tx;

    var data = await marzRequest("/collect-money/" + encodeURIComponent(tx.marzUuid), {
      method: "GET"
    });

    var status =
      (data.data && data.data.transaction && data.data.transaction.status) ||
      (data.transaction && data.transaction.status) ||
      (data.data && data.data.status) ||
      "";
    status = String(status).toLowerCase();

    if (status === "completed" || status === "success" || status === "successful") {
      if (!tx.credited) {
        adjustUserBalance(tx.userId, tx.net);
        updateTx(tx.id, {
          status: "completed",
          credited: true,
          updatedAt: new Date().toISOString(),
          marzStatus: status
        });
      }
    } else if (status === "failed" || status === "cancelled" || status === "canceled") {
      updateTx(tx.id, { status: "failed", marzStatus: status, updatedAt: new Date().toISOString() });
    } else {
      updateTx(tx.id, { marzStatus: status, updatedAt: new Date().toISOString() });
    }
    return getAllTx().find(function (t) { return t.id === txId; });
  }

  /**
   * Withdraw: debit wallet by `walletAmount`, send net (after 10%) to phone via MarzPay.
   */
  async function startWithdraw(opts) {
    var userId = opts.userId;
    var phone = MobipayAuth.normalizePhone(opts.phone);
    var walletAmount = Math.round(Number(opts.amount));
    if (!userId) throw new Error("Not signed in");
    if (!phone || phone.length < 12) throw new Error("Valid Uganda phone required");
    if (!walletAmount || walletAmount < 500) throw new Error("Minimum withdrawal is UGX 500");

    var session = MobipayAuth.getSession();
    var bal = session && session.id === userId ? Number(session.balance) || 0 : 0;
    // prefer live user record
    var user = MobipayAuth.getCurrentUser && MobipayAuth.getCurrentUser();
    if (user) bal = Number(user.balance) || 0;

    if (walletAmount > bal) throw new Error("Insufficient balance. Available: UGX " + bal.toLocaleString());

    var net = netAfterWithdrawFee(walletAmount);
    var fee = feeOnWithdraw(walletAmount);
    if (net < 100) throw new Error("Amount too small after 10% fee");

    var ref = uuid();
    var tx = addTx({
      id: "tx_" + Date.now() + "_" + Math.random().toString(36).slice(2, 8),
      userId: userId,
      type: "withdraw",
      status: "pending",
      gross: walletAmount,
      fee: fee,
      net: net,
      phone: phone,
      reference: ref,
      marzUuid: null,
      description: "Withdraw to mobile money",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });

    // Hold funds immediately
    adjustUserBalance(userId, -walletAmount);
    updateTx(tx.id, { debited: true });

    if (!hasCredentials()) {
      // Refund hold — cannot send without API
      adjustUserBalance(userId, walletAmount);
      updateTx(tx.id, {
        status: "failed",
        debited: false,
        note: "MarzPay credentials missing in js/config.js",
        updatedAt: new Date().toISOString()
      });
      throw new Error("MarzPay credentials missing. Add them in js/config.js to withdraw.");
    }

    try {
      var body = {
        amount: net,
        phone_number: phone,
        country: cfg().country || "UG",
        reference: ref,
        description: "Mobipay withdrawal"
      };
      var data = await marzRequest("/send-money", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
      });

      var marzUuid =
        (data.data && data.data.transaction && data.data.transaction.uuid) ||
        (data.transaction && data.transaction.uuid) ||
        null;

      var st =
        (data.data && data.data.transaction && data.data.transaction.status) ||
        (data.transaction && data.transaction.status) ||
        "pending";
      st = String(st).toLowerCase();

      if (st === "failed" || st === "cancelled") {
        adjustUserBalance(userId, walletAmount);
        updateTx(tx.id, {
          status: "failed",
          debited: false,
          marzUuid: marzUuid,
          marzResponse: data,
          updatedAt: new Date().toISOString()
        });
      } else if (st === "completed" || st === "success" || st === "successful") {
        updateTx(tx.id, {
          status: "completed",
          marzUuid: marzUuid,
          marzResponse: data,
          updatedAt: new Date().toISOString()
        });
      } else {
        updateTx(tx.id, {
          status: "pending",
          marzUuid: marzUuid,
          marzResponse: data,
          updatedAt: new Date().toISOString()
        });
      }
    } catch (e) {
      // refund on API error
      adjustUserBalance(userId, walletAmount);
      updateTx(tx.id, {
        status: "failed",
        debited: false,
        note: e.message,
        updatedAt: new Date().toISOString()
      });
      throw e;
    }

    return getAllTx().find(function (t) { return t.id === tx.id; });
  }

  async function refreshWithdrawStatus(txId) {
    var tx = getAllTx().find(function (t) { return t.id === txId; });
    if (!tx || tx.type !== "withdraw" || !tx.marzUuid) return tx;
    if (tx.status === "completed" || tx.status === "failed") return tx;

    var data = await marzRequest("/send-money/" + encodeURIComponent(tx.marzUuid), { method: "GET" });
    var status =
      (data.data && data.data.transaction && data.data.transaction.status) ||
      (data.transaction && data.transaction.status) ||
      "";
    status = String(status).toLowerCase();

    if (status === "completed" || status === "success" || status === "successful") {
      updateTx(tx.id, { status: "completed", updatedAt: new Date().toISOString() });
    } else if (status === "failed" || status === "cancelled") {
      if (tx.debited) {
        adjustUserBalance(tx.userId, tx.gross);
        updateTx(tx.id, { debited: false });
      }
      updateTx(tx.id, { status: "failed", updatedAt: new Date().toISOString() });
    }
    return getAllTx().find(function (t) { return t.id === txId; });
  }

  global.MobipayPayments = {
    hasCredentials: hasCredentials,
    depositFeePercent: depositFeePercent,
    withdrawFeePercent: withdrawFeePercent,
    netAfterDepositFee: netAfterDepositFee,
    netAfterWithdrawFee: netAfterWithdrawFee,
    feeOnDeposit: feeOnDeposit,
    feeOnWithdraw: feeOnWithdraw,
    getUserTx: getUserTx,
    startDeposit: startDeposit,
    startWithdraw: startWithdraw,
    refreshDepositStatus: refreshDepositStatus,
    refreshWithdrawStatus: refreshWithdrawStatus,
    formatUGX: function (n) {
      return "UGX " + (Number(n) || 0).toLocaleString("en-UG");
    }
  };
})(window);
