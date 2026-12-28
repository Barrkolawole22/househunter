# Deploying GoodNeighbour

Three addresses, two servers:

| Address | What | Runs |
| --- | --- | --- |
| `https://househunter.ng` | Homepage and public pages (How it works, Fees, Contact, legal) | the **frontend** |
| `https://app.househunter.ng` | The app: browse, post, wallet, `/admin`, `/cs` | the **same frontend** |
| `https://api.househunter.ng` | The API (Fastify) | the **backend** |

The frontend is one Next.js deployment that answers both `househunter.ng` and
`app.househunter.ng`. `frontend/proxy.ts` decides which pages each address shows:
`househunter.ng/login` goes to `app.househunter.ng/login`, `app.househunter.ng/fees` goes
to `househunter.ng/fees`, and `www.` goes to the bare domain. On your laptop (no
addresses set) everything stays on `localhost:3000` as before.

## 1. Settings

On the live servers, from the `househunter` folder:

```
node setup-env.js --apply --domain househunter.ng
```

That sets:

- **frontend** (`frontend/.env.local`, or the hosting dashboard's environment variables):
  - `NEXT_PUBLIC_SITE_URL=https://househunter.ng`
  - `NEXT_PUBLIC_APP_URL=https://app.househunter.ng`
  - `NEXT_PUBLIC_API_URL=https://api.househunter.ng`
- **backend** (`backend/.env`):
  - `FRONTEND_URL=https://app.househunter.ng` (links in emails, Paystack returns)
  - `ALLOWED_ORIGINS=https://househunter.ng,https://www.househunter.ng,https://app.househunter.ng`
  - `NODE_ENV=production`, plus your live keys. `node setup-env.js` lists what's missing.

`NEXT_PUBLIC_*` values are built into the frontend, so rebuild it after changing them.

## 2. Frontend (Vercel is the simplest)

1. vercel.com > Add New > Project > import `Barrkolawole22/househunter`.
2. Root directory: `frontend`. Framework: Next.js.
3. Add the three `NEXT_PUBLIC_*` variables (and `NEXT_PUBLIC_GOOGLE_CLIENT_ID`,
   `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`).
4. Settings > Domains: add `househunter.ng`, `www.househunter.ng` and `app.househunter.ng`
   to the **same** project.

Any Node host works too: `npm ci && npm run build && npm start` in `frontend`, with
both domains pointed at it.

## 3. Backend

Any server that keeps running (a VPS, Render, Railway):

```
cd backend
npm ci
npm run build
npm start
```

- Database: MongoDB Atlas (it's a replica set, which the wallet needs).
- `STORAGE_DRIVER=s3` with Cloudflare R2, or uploads are lost when the server is redeployed.
- Run scheduled jobs (`RUN_SCHEDULED_JOBS`) on exactly one backend copy.
- Put it behind HTTPS at `api.househunter.ng`.

## 4. DNS (at your .ng registrar)

| Name | Type | Points to |
| --- | --- | --- |
| `@` (househunter.ng) | A / ALIAS | frontend host (Vercel shows the value) |
| `www` | CNAME | frontend host |
| `app` | CNAME | frontend host |
| `api` | A or CNAME | backend server |

## 5. Outside services

- **Google sign-in**: in Google Cloud > Credentials, add `https://app.househunter.ng`
  under Authorized JavaScript origins.
- **Paystack**: webhook URL `https://api.househunter.ng/api/webhooks/paystack`.
- **Brevo**: authenticate `househunter.ng` for sending email (SPF/DKIM).

## Staff accounts

On the backend server: `cd backend` then
`npm run create-admin -- you@househunter.ng admin "Your Name"` (or `cs`).
Staff sign in at `https://app.househunter.ng/login`.

## Updating

Run `powershell -ExecutionPolicy Bypass -File .\push-to-github.ps1` on your laptop.
Vercel redeploys the frontend automatically; pull and restart the backend on its server.
