# Mobipay (Web Service)

Payments + savings for Ugandans with a **secure admin panel** and **SQLite database**.

## Admin login
- **Phone:** 0779019391  
- **Email:** kasuleisaac50@gmail.com  
- **Password:** Ug2530050.011253  

Admin URL: `https://YOUR-APP.onrender.com/admin`

## Features
### Users
- Register / login (JWT)
- Wallet deposit (MarzPay collect) & withdraw (MarzPay send)
- Profile, transactions, announcements

### Admin
- Dashboard stats
- Search users
- Add / deduct funds
- Ban / unban accounts
- Force-complete pending deposits
- Publish announcements
- Fees, limits, MarzPay credentials, maintenance mode
- Admin action logs

## Deploy on Render (Web Service)

1. **New → Web Service**
2. Connect this repo (or upload)
3. Settings:
   - **Runtime:** Node
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
4. Add Environment Variable (recommended):
   - `JWT_SECRET` = any long random string
5. Deploy

After deploy:
- Site: `https://xxx.onrender.com`
- Admin: `https://xxx.onrender.com/admin`

> Free Render disks are ephemeral. For production persistence, attach a **Render Disk** mounted at `/data` and set `DB_PATH=/data/mobipay.db`, or use Render PostgreSQL (requires code change).

## Local run

```bash
npm install
npm start
# http://localhost:3000
# http://localhost:3000/admin
```

## Security notes
- Passwords hashed with bcrypt
- Admin routes require JWT + `role=admin`
- MarzPay secrets live **only on the server** (Admin → Settings)
- Change `JWT_SECRET` in production
