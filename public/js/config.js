/**
 * Mobipay client config
 * API is same-origin when served by the Node server.
 * MarzPay credentials are now server-side only (admin settings).
 */
window.MOBIPAY_CONFIG = {
  apiBase: "/api",
  depositFeePercent: 7,
  withdrawFeePercent: 10
};
