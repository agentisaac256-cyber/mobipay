/**
 * Mobipay wallet — API-backed deposits / withdrawals
 */
(function (global) {
  function cfg() {
    return global.MOBIPAY_CONFIG || {};
  }

  function depositFeePercent() {
    return Number(cfg().depositFeePercent) || 7;
  }
  function withdrawFeePercent() {
    return Number(cfg().withdrawFeePercent) || 10;
  }

  function netAfterDepositFee(gross) {
    var fee = depositFeePercent() / 100;
    return Math.floor(Number(gross) * (1 - fee));
  }
  function feeOnDeposit(gross) {
    return Number(gross) - netAfterDepositFee(gross);
  }
  function netAfterWithdrawFee(walletAmount) {
    var fee = withdrawFeePercent() / 100;
    return Math.floor(Number(walletAmount) * (1 - fee));
  }
  function feeOnWithdraw(walletAmount) {
    return Number(walletAmount) - netAfterWithdrawFee(walletAmount);
  }

  function formatUGX(n) {
    return global.MobipayAuth.formatUGX(n);
  }

  async function getTransactions() {
    var data = await global.MobipayAuth.api("/wallet/transactions");
    return data.transactions || [];
  }

  async function deposit(phone, amount) {
    return global.MobipayAuth.api("/wallet/deposit", {
      method: "POST",
      body: { phone: phone, amount: amount }
    });
  }

  async function confirmDeposit(txId, force) {
    return global.MobipayAuth.api("/wallet/deposit/" + encodeURIComponent(txId) + "/confirm", {
      method: "POST",
      body: { force: !!force }
    });
  }

  async function withdraw(phone, amount) {
    return global.MobipayAuth.api("/wallet/withdraw", {
      method: "POST",
      body: { phone: phone, amount: amount }
    });
  }

  async function getAnnouncements() {
    var data = await global.MobipayAuth.api("/wallet/announcements");
    return data.announcements || [];
  }

  async function loadFees() {
    try {
      var data = await global.MobipayAuth.api("/wallet/fees");
      if (data.depositFeePercent != null) cfg().depositFeePercent = data.depositFeePercent;
      if (data.withdrawFeePercent != null) cfg().withdrawFeePercent = data.withdrawFeePercent;
      return data;
    } catch (e) {
      return null;
    }
  }

  global.MobipayPayments = {
    depositFeePercent: depositFeePercent,
    withdrawFeePercent: withdrawFeePercent,
    netAfterDepositFee: netAfterDepositFee,
    feeOnDeposit: feeOnDeposit,
    netAfterWithdrawFee: netAfterWithdrawFee,
    feeOnWithdraw: feeOnWithdraw,
    formatUGX: formatUGX,
    getTransactions: getTransactions,
    deposit: deposit,
    confirmDeposit: confirmDeposit,
    withdraw: withdraw,
    getAnnouncements: getAnnouncements,
    loadFees: loadFees,
    hasCredentials: function () { return true; }
  };
})(window);
