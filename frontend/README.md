# GoodNeighbour frontend

Next.js 16 (App Router, Turbopack), React 19, Tailwind CSS v4. Talks to the Fastify
backend in `../backend` over its JSON API.

## Run it locally

```powershell
cd backend ; npm install ; npm run dev      # API on http://localhost:4000
cd frontend ; npm install ; npm run dev     # site on http://localhost:3000
```

The backend needs MongoDB running as a **replica set** (MongoDB Atlas works out of the box).

## Settings

`frontend/.env.local` (read at build time, so restart or rebuild after changes):

| Setting | What it's for |
| --- | --- |
| `NEXT_PUBLIC_API_URL` | Backend address. Defaults to this page's host on port 4000. |
| `NEXT_PUBLIC_SITE_URL` | Your live site address (for link-preview images). |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | Same as the backend's `GOOGLE_CLIENT_ID`; shows the Google button. |
| `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` | Browser key for maps, restricted to your site. |
| `NEXT_PUBLIC_MAP_TILE_URL` / `_ATTRIBUTION` | Optional map tile provider (OpenStreetMap if blank). |

From the `househunter` folder, `node setup-env.js` fills what can be generated and lists
what only you can fill.

## Where things are

- `app/` pages. Public site: `/welcome`, `/how-it-works`, `/fees`, `/contact`,
  `/community-guidelines`, legal pages. Staff: `/admin` (admins) and `/cs` (customer support).
- `components/site/` the public-site header, footer and styles.
- `components/admin/` staff screens, including the shared support inbox.
- `lib/api/` one file per backend area; `lib/types.ts` shared types.
- `lib/legal-config.ts` company details and figures quoted on the legal pages.

## Staff accounts

From `backend`: `npm run create-admin -- you@example.com admin "Your Name"` (or `cs`).
It asks for the password. Staff set up two-step sign-in under Security.

## Applying a batch

Each batch zip holds only changed files plus a `BATCH-NN-README.txt` with the exact
command. Extract it in the `househunter` folder, then restart both servers.
