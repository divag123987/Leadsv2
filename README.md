# Qlickleads

A lead-generation workspace for Clients, GTM Engineers, and SDRs — with an
Admin console for managing clients, user assignments, and analytics. Full
client/server app: Node/Express + SQLite API, React (Vite) frontend.

## What's inside

```
quickleads/
  backend/     Express API + SQLite database (JWT auth, pagination, bulk import)
  frontend/    React app (Vite) that talks to the API
```

## 1. Run the backend

```bash
cd backend
npm install
cp .env.example .env      # edit JWT_SECRET and default admin credentials
npm start                 # http://localhost:4000
```

On first boot it creates `quickleads.db` (SQLite file) and seeds one
**super admin** account using `DEFAULT_ADMIN_USERNAME` / `DEFAULT_ADMIN_PASSWORD`
from `.env` (defaults to `divyansh@jobqlick.com` / `DShree@123`). Login
accepts either a username or an email — whatever you put in that field.
**If you already ran this app before this update**, your database already
has an old default admin seeded and this won't overwrite it; either drop
`quickleads.db` for a clean start, or update that user's row directly
(`UPDATE users SET username='divyansh@jobqlick.com', password_hash=... WHERE role='admin'`
with a bcrypt hash) — there's no "reset admin password" UI yet.

## 2. Run the frontend

```bash
cd frontend
npm install
npm run dev                # http://localhost:5173
```

If your API isn't on `http://localhost:4000/api`, create `frontend/.env`:

```
VITE_API_URL=https://your-api-host.com/api
```

## Profile photos & editing

Every logged-in user (Client, GTM Engineer, SDR — Admin too) can click
their own name/avatar in the top bar to open a profile card: change photo,
name, and password. Photos are resized to a small square thumbnail in the
browser before upload, so nothing heavy ever hits the server. This only
ever edits `req.user`'s own row server-side — there's no way to reach
another account through this endpoint.

## Client photos

When an admin adds or edits a client, they can upload a photo the same
way — it shows next to the client's name in the admin client list and in
the top bar for anyone working that client.

## Analytics

The Admin console has an **Analytics** tab: per-client totals for
LinkedIn and Email leads, a status breakdown bar for each, priority-lead
counts, and leads added in the last 7 days. It's built from four `GROUP BY`
queries total (not once per client), so it stays fast regardless of how
many clients or leads exist.

## Priority leads

Any Client, GTM Engineer, or SDR with access to a given client can star a
lead on the LinkedIn or Email tab. Starred leads show up in that client's
shared **Priority** tab — combined across both LinkedIn and Email, newest
save first, with who saved it (`Saved by`) and when. It's shared state per
client, not per user: whoever stars it, everyone with access to that
client sees it there, same as the LinkedIn and Email tabs.

Under the hood this is two columns (`is_priority`, `priority_by`,
`priority_at`) on the existing lead tables plus one combined `UNION ALL`
query (`GET /api/leads/priority`) that joins in the saver's name — no
separate priority table, no per-row lookups.

## How access control works

- **Admin** logs in, creates **Clients**, then creates **Client / GTM
  Engineer / SDR** user accounts and assigns them to one or more clients.
- **Client** users are tied to exactly one client and always land on that
  client's workspace.
- **GTM Engineer** and **SDR** users can be assigned to multiple clients and
  get a dropdown in the top bar to switch between them.
- Every lead read/write is checked server-side (`assertClientAccess` in
  `middleware/auth.js`) against the requesting user's actual assignments —
  not just hidden in the UI — so a user can't fetch another client's leads
  by guessing an ID.

## Performance notes (what changed for scale)

- **Pagination, not "load everything."** `GET /api/leads/:type` takes
  `page` / `pageSize` / `search` and returns a page of rows plus a total
  count — two indexed queries, regardless of how many leads a client has.
- **Indexes match the access pattern.** `(client_id, created_at DESC)` on
  both lead tables means "this client's leads, newest first" is an index
  range scan, not a table scan + sort.
- **Newest-first everywhere.** Every list and every fresh insert is ordered
  by `created_at DESC`, so a lead you just added or imported is always on
  page 1.
- **No N+1 queries.** The admin user list uses one `LEFT JOIN` +
  `GROUP_CONCAT` query to get every user's assigned client names, instead
  of looping per-user. Bulk CSV import runs as a single SQLite transaction
  with one prepared statement reused per row, instead of one round trip
  per lead.

## Getting this from VS Code to a live Railway deployment

This section is the exact path: open in VS Code → push to GitHub → deploy
on Railway. `backend/` and `frontend/` are two separate apps, so they
become **two separate Railway services** pointed at the same GitHub repo —
that's normal, not a mistake.

### 1. Open in VS Code

**File → Open Folder** → select this project folder.

### 2. Push to GitHub

1. Bottom-left **Accounts icon** → **Sign in with GitHub** (one-time).
2. Create an empty repo on github.com (no README/license — this folder
   already has one).
3. Open the built-in terminal (**Terminal → New Terminal**) and run, one
   line at a time:
   ```bash
   git init
   git add -A
   git commit -m "Qlickleads"
   git branch -M main
   git remote add origin https://github.com/YOUR-USERNAME/YOUR-REPO.git
   git push -u origin main
   ```
   `.gitignore` already excludes `node_modules/`, `.env`, and the SQLite
   database, so none of those get pushed.

### 3. Deploy the backend on Railway

1. Railway → **New Project** → **Deploy from GitHub repo** → pick this repo.
2. Open that service → **Settings → Source → Root Directory** → set to
   `backend`. This is the step that fixes the "Railpack could not
   determine how to build the app" error — without it, Railway looks at
   the repo root and sees two folders with no top-level `package.json`.
3. `backend/railway.json` and `backend/Procfile` already tell Railway how
   to build and start it (`node server.js`), so no extra build command is
   needed.
4. **Settings → Variables** → add:
   ```
   JWT_SECRET=<a long random string>
   DEFAULT_ADMIN_USERNAME=divyansh@jobqlick.com
   DEFAULT_ADMIN_PASSWORD=DShree@123
   CORS_ORIGIN=https://your-frontend-service.up.railway.app
   ```
   (`PORT` is set automatically by Railway — don't override it.)
5. **Settings → Volumes** → **Add Volume**, mount path `/app` (or wherever
   the service's working directory shows in its file browser). Without
   this, `quickleads.db` resets on every redeploy and you lose all data.
6. Deploy. Once it's live, copy its public URL (Settings → Networking →
   Generate Domain if you don't have one yet) — you'll need it for step 4.

### 4. Deploy the frontend on Railway

1. Same project → **New Service** → **Deploy from GitHub repo** → same repo again.
2. **Settings → Source → Root Directory** → `frontend`.
3. `frontend/railway.json` already sets the build command (`npm run
   build`) and start command (serves the built `dist/` folder). Nothing
   else to configure there.
4. **Settings → Variables** → add:
   ```
   VITE_API_URL=https://your-backend-service.up.railway.app/api
   ```
   (use the backend's real Railway URL from step 3.6, with `/api` on the end)
5. Deploy, then generate its public domain the same way.

### 5. Update CORS once both URLs exist

Go back to the **backend** service → Variables → set `CORS_ORIGIN` to the
frontend's actual Railway URL (not `*`), then redeploy the backend so the
change takes effect.

### Other hosts

Any Node host works the same way — Render, Fly.io, a VPS with pm2/nginx,
etc. The pattern is identical: backend needs a persistent disk for
`quickleads.db` and its env vars; frontend just needs `VITE_API_URL`
pointed at wherever the backend ends up. For real production scale, swap
SQLite for Postgres by replacing `db.js` — the query shapes (indexed,
paginated, batched) carry over directly.
