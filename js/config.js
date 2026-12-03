/**
 * MarzPay credentials — live keys for Mobipay deposits & withdrawals
 *
 * WARNING: This file contains your secret. Do not publish the site publicly
 * without moving API calls to a private server. Anyone who downloads this
 * can use your MarzPay account.
 */
window.MOBIPAY_CONFIG = {
  // Ready-made Base64 (API Key:Secret)
  marzAuthBase64: "bWFyel9VRnN5NkVWemNSbXFrRFdDOnViMThCUlc4UEVDdmd6aW5TNUNTQW5jcWdMdWk2WHBG",

  apiKey: "marz_UFsy6EVzcRmqkDWC",
  apiSecret: "ub18BRW8PECvgzinS5CSAncqgLui6XpF",

  baseUrl: "https://wallet.wearemarz.com/api/v1",
  country: "UG",

  // Fees
  depositFeePercent: 7,   // pay 10,000 → credit 9,300
  withdrawFeePercent: 10  // wallet 10,000 → send 9,000 to phone
};
