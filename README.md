# Mobipay

Payments + savings for Ugandans (individuals, SACCOs, groups).

## Fees
- **Deposit:** 7% — user pays 10,000 UGX → **9,300** credited after successful MoMo payment
- **Withdraw:** 10% — take 10,000 from wallet → **9,000** sent to phone

Balances stay **0** until a real successful deposit is confirmed.

## MarzPay setup (required for live MoMo)
1. Open `js/config.js`
2. Paste your **Base64 Authorization Header** into `marzAuthBase64`  
   **or** set `apiKey` + `apiSecret`
3. Save and reload the dashboard

```js
marzAuthBase64: "PASTE_BASE64_HERE",
```

**Security:** never publish `config.js` with real secrets on a public host. Prefer a server proxy in production.

## Flow
1. Register / sign in
2. **Deposit** → MarzPay collect-money → approve on phone → status poll → wallet credited (minus 7%)
3. **Withdraw** → wallet debited → MarzPay send-money net amount (minus 10%)

## Pages
- `index.html` — marketing
- `register.html` / `login.html` — auth
- `dashboard/` — wallet, deposit, withdraw, groups, settings (photo + profile)

WhatsApp: +256 779 019 391
