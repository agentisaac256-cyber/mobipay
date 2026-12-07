# Mobipay

Payments + savings for Ugandans (individuals, SACCOs, groups).

**Pure static site** — works on Render, Netlify, Vercel, GitHub Pages, Cloudflare Pages, any static host. No build step required.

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

**Security:** never publish `config.js` with real secrets on a public host. Anyone can view the file and use your MarzPay account. Prefer a server proxy / serverless function in production.

## Deploy (Render / Netlify / others)

This zip has `index.html` at the **root**. Upload as-is.

### Render (Static Site)
1. New → Static Site
2. Connect repo **or** drag-and-drop this folder / zip
3. **Publish directory:** leave empty / `.` (root)
4. Build command: leave empty
5. Deploy

### Netlify
- Drag the folder onto https://app.netlify.com/drop  
  **or** connect repo, publish directory = `.`

### Vercel / Cloudflare Pages / GitHub Pages
- Root directory = project root (where `index.html` lives)
- No build command needed

### Local test
```bash
npx serve .
# or
python3 -m http.server 8080
```
Then open http://localhost:8080

## Flow
1. Register / sign in (stored in browser localStorage)
2. **Deposit** → MarzPay collect-money → approve on phone → status poll → wallet credited (minus 7%)
3. **Withdraw** → wallet debited → MarzPay send-money net amount (minus 10%)

## Pages
- `index.html` — marketing
- `register.html` / `login.html` — auth
- `dashboard/` — wallet, deposit, withdraw, groups, settings (photo + profile)

WhatsApp: +256 779 019 391
