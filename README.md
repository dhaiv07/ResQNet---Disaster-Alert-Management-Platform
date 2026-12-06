# RESQNET · District-level disaster response for Jammu and Kashmir

RESQNET is a district-level decision-support system for disaster response. It fuses
**citizen reports**, **official weather warnings** and **live resource inventory** into a
single geospatial situation picture, then uses a **transparent multi-factor allocation
engine** to recommend which rescue team should respond to which incident first, and
where surplus relief supplies should be redirected.

It covers all 20 districts of Jammu and Kashmir, India.

- Stack: Next.js 16 (App Router) · React 19 · TypeScript · Leaflet maps · Supabase (Postgres + Auth)
- Hosting: Vercel (`vercel.json` included, functions pinned to Mumbai `bom1`)

---

## Run it locally

Requires **Node.js 20.9 or later**.

```bash
npm install
npm run dev
```

Open http://localhost:3000 (landing page) or http://localhost:3000/console (operations console).

No database setup is needed for local work: without Supabase keys the app stores both
workspaces in `.data/workspaces.json`. Delete that file to reset the exercise data.

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server on port 3000 |
| `npm run build` / `npm start` | Production build and server |
| `npm run lint` · `npm run typecheck` | ESLint and TypeScript checks |
| `npm test` | API smoke tests (start the app first; `BASE_URL=https://… npm test` for a deployment) |

---

## What the system does

### Situation map
A real, zoomable map (OpenStreetMap streets, Esri satellite imagery, OpenTopoMap terrain)
that goes down to street level. A bundled shaded-relief map is used automatically when tile
servers are unreachable.

- District boundaries for all 20 districts; click one for a summary or to focus it.
- Layers: **Combined**, **Incidents**, **Weather** (districts tinted by warning level),
  **Inventory** (depots coloured by shortfall/surplus and dashed lines for proposed
  redirections), **Seismic** (epicentres sized by magnitude) and **Teams**.
- **Find my location** shows a live blue dot with an accuracy circle and keeps following the
  device. Your location is shown even outside Jammu and Kashmir.

### Citizen reports
Report district, hazard, severity, people affected and a description. Device location is
optional: **Attach my location** fills in the district from the coordinates. The server checks
the coordinates against the bundled district polygons and rejects a location in a different
district or outside Jammu and Kashmir.

### Rescue allocation (transparent scoring)
Each open incident gets a priority score out of 100:

| Factor | Points |
| --- | --- |
| Severity (critical / high / moderate) | 45 / 30 / 15 |
| People affected (linear up to 150) | up to 25 |
| Largest local relief shortfall in the district | up to 15 |
| Active weather warning (critical / high / moderate) | 15 / 10 / 5 |

Higher scores are served first; earlier reports break ties. Each available team is proposed
once: specialists get 55 match points and general teams 40, proximity adds up to 35 (falling to
zero at 200 km from the team's base to the incident, using the reported position when one was
shared, otherwise the district headquarters) and crew size adds up to 10. A coordinator
confirms each dispatch. Closing an incident releases its team.

### Relief redistribution
Record **allocated** and **required** units of food, medical and shelter kits per district.
Units allocated above a district's requirement are surplus and are redirected to districts
that are short:

1. Receiving districts are ordered by their most urgent open incident score, then by the share
   of their requirement still unmet.
2. Each receiver draws from the **closest** donor holding the same resource.
3. A donor never gives below its own requirement.

Each proposal explains itself (shortfall, priority, donor surplus, distance). Approve one
transfer or **Approve all**; both balances and the transfer history are updated together.
Surplus with no matching shortfall anywhere is listed separately.

### Alerts
- Automatic alerts for critical/high reports, dispatches, closures, relief shortfalls,
  redirections, new official weather warnings and recorded earthquakes.
- Coordinators can send a district or all-district alert from the **Alert center**.
- New alerts appear as in-app notices; opted-in browsers also get system notifications while the
  console is open (via `public/notifications.js`).
- **Near you**: once the device location is known, open critical/high incidents in your
  district or within 25 km, and warnings for your district, are shown in a banner and notified.

### Official feeds (live workspace)
While the live workspace is open it checks NDMA SACHET CAP bulletins for Jammu and Kashmir and
the USGS earthquake catalogue (past 7 days, epicentre inside a mapped district) every 5 minutes.

### Workspaces
**Exercise mode** has sample incidents, teams and stock for practice. The **live workspace**
starts empty. Switch from the console header.

---

## API

| Endpoint | Purpose |
| --- | --- |
| `GET /api/workspace?mode=demo\|live` | Full workspace state and revision |
| `POST /api/workspace?mode=demo\|live` | Apply an action (`report`, `team`, `assign`, `resolve`, `stock`, `transfer`, `transfer-all`, `alert`, `weather`). Send the current `revision`; a stale revision returns 409. |
| `GET /api/recommendations?mode=demo\|live` | Ranked incidents with factor breakdown and proposed team, plus proposed relief transfers |
| `GET /api/health` | Active storage backend and whether Supabase sign-in is configured |

---

## Connect Supabase (database and Google sign-in)

1. **Create a project** at https://supabase.com. Choose the **Mumbai (ap-south-1)** region to
   match the Vercel functions.
2. **Create the tables.** In *SQL Editor*, run the files in `supabase/migrations/` in order:
   - `20261206000000_workspaces.sql`
   - `20261206000100_audit_and_timestamps.sql`
   - `20261206000200_relational_tables.sql`

   (With the Supabase CLI: `supabase link` then `supabase db push`.) Tables are locked down with
   row-level security; only the server, using the secret key, can read or write them.
3. **Add the keys.** Copy `.env.example` to `.env.local` and fill in the project URL, the
   publishable key and the secret key from *Project Settings > API Keys*. Restart `npm run dev`.
   `GET /api/health` should now report `"storage": "supabase"`.
4. **Enable Google sign-in.**
   - In Google Cloud Console create an OAuth client (type *Web application*). Add the
     authorized redirect URI shown in Supabase under *Authentication > Sign In / Providers >
     Google* (it looks like `https://<project-ref>.supabase.co/auth/v1/callback`).
   - Paste the Google client ID and secret into that Supabase Google provider and enable it.
   - In *Authentication > URL Configuration* set the **Site URL** to your production URL and add
     redirect URLs for `http://localhost:3000/**` and `https://<your-app>.vercel.app/**`.
5. **Grant coordinator access** for the live workspace: sign in once with Google, then run
   `supabase/seed/grant-coordinator.sql` with your email. Sign out and in again.

**Sign in with Google** lives in the profile menu (the person icon in the site header, or the
round avatar in the console bar). Until Supabase is connected, the menu explains what is
missing. Once signed in, it shows the account's name, photo, email and coordinator role.

With Supabase connected:
- Anyone can view the exercise workspace; making changes requires Google sign-in.
- The live workspace requires a signed-in account with the coordinator role.
- Every change is recorded in `workspace_events` with the account that made it.

---

## Deploy to Vercel

1. Push this folder to a GitHub repository (the `.gitignore` already excludes `node_modules`,
   `.next`, `.data` and `.env*`).
2. In Vercel, **Add New > Project** and import the repository. The framework, build command and
   region come from `vercel.json`.
3. Add the three environment variables from `.env.example` for Production and Preview.
4. Deploy, then add the deployment URL to Supabase's redirect URLs (step 4 above).

Without Supabase variables a deployment still runs the exercise workspace from temporary memory
(reset on every cold start), and the live workspace asks you to connect Supabase.

---

## Project layout

```
app/                 Pages (/, /console, /credits) and API routes
components/          Console, Leaflet situation map, dialogs, profile menu with Google sign-in
hooks/               Device location (one-shot fix + background tracking)
lib/response.ts      Scoring, team matching and relief redistribution engine
lib/actions.ts       Validated workspace actions and automatic alerts
lib/workspace-store  Supabase store with local-file / in-memory fallback
lib/weather.ts       NDMA SACHET CAP feed parser
lib/seismic.ts       USGS earthquake catalogue client
lib/geography.ts     Point-in-district lookup on the bundled boundaries
public/map/          District boundaries (GeoJSON) and offline terrain raster
supabase/            SQL migrations and the coordinator grant script
tests/               API smoke tests
```

## Data sources and credits

District boundaries: geoBoundaries gbOpen India ADM2 (ODbL). Map tiles: © OpenStreetMap
contributors, Esri World Imagery, OpenTopoMap (CC-BY-SA). Offline terrain: Mapzen Terrarium on
AWS Open Data. Weather: NDMA SACHET. Earthquakes: USGS. Full credits at `/credits`.

> Base map tiles follow OpenStreetMap's on-the-ground boundary policy. For official Government
> of India use, consider a Survey of India-compliant tile provider (for example Bhuvan or
> MapmyIndia) and change the URLs in `components/situation-map.tsx`.
