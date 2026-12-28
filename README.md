# Human Maintenance Manual

A single-user health and performance tracking app. Claude acts as the intelligence layer — writing meal plans, planning workouts, tracking injuries/illness, and generating coaching notes via an MCP server. The app itself is deliberately "dumb": a logging UI and a data store, with no built-in planning logic of its own.

Built for one person, but designed so anyone can fork it and adapt it to their own body, goals, and routines.

### Purpose

- **You log, sync, or ask Claude to write** — hydration, workouts, meals, body weight/composition, and illness/injury incidents can all be entered by hand in the UI, synced automatically from Garmin, or written on your behalf by Claude through MCP tools.
- **Claude is the coach** — it reads your history and profile (via MCP tools like `get_week`, `get_plan_context`, `get_exercise_weights`) and writes meal plans, workout plans, and coaching notes back into the database. The app just renders whatever Claude (or you) put there.
- **The app has no opinions** — there's no built-in nutrition or training algorithm. All "intelligence" — macro targets, progressive overload, meal variety, injury-aware programming — comes from Claude, driven by prompts you (or a scheduler) send it.

### What's in the app

| Screen | What it shows |
|--------|---------------|
| **Home** | Today at a glance: hydration, planned meals and macros, activities, the day's coaching note, and a readiness card |
| **Hydration** | Quick-log water and see today's total against target |
| **Activity** | Planned and logged sessions (gym and run plans), editable by hand |
| **Nutrition** | The meal plan, marking meals eaten (with an editable eaten time), and common-meal quick picks |
| **Progress** | Weekly readout, weekly volume, training load (ACWR), 30-day readiness, exercise progress, 5K times, body weight/composition, wellness (sleep, resting HR, HRV, VO2 max, steps), and statistically guarded patterns across them |
| **Settings** | Push notification and reminder settings, and a demo-data mode for trying the UI without any data |

There is also a `/oauth/consent` page, the screen where you approve an MCP client's access (see [Connecting Claude via MCP](#6-connecting-claude-via-mcp)).

### Scope

- **Single-user by design.** There's no multi-tenancy, no user table, no per-user rows — one Supabase project is one person's data. See [Adapting for yourself](#12-adapting-for-yourself) for what multi-user support would take.
- **Not a general fitness platform.** No social features, no coaching marketplace, no third-party athlete data beyond what Garmin/intervals.icu provides.
- **Auth is single-user.** Magic-link login for the app, and OAuth 2.1 (with Supabase Auth as the authorisation server) for Claude/MCP clients. Both the REST API and `/mcp` accept only the one Supabase user named in `ALLOWED_USER_ID`; anyone else gets a 403.

## Architecture

```
Frontend (React/Vite PWA)  ──REST──▶  Backend (Express + MCP)  ──▶  Supabase (Postgres)
                                              ▲
                                       Claude (via MCP/HTTP)
```

- **Frontend**: React 19, mobile-responsive PWA, 6 screens (Home, Hydration, Activity, Nutrition, Progress, Settings) plus the OAuth consent page
- **Backend**: Single Node.js/Express process — REST API on `/api`, MCP server on `/mcp`, Garmin sync endpoints on `/garmin`
- **Database**: Supabase (Postgres). Service key lives only in the backend.
- **Auth**: Supabase magic link for the frontend. Claude connects to `/mcp` with OAuth 2.1: Supabase Auth issues the tokens, the backend verifies them, and the frontend's `/oauth/consent` page is where you approve a client. No static tokens.
- **Activity & wellness sync**: Garmin → intervals.icu (via Garmin's built-in integration) → this app via the intervals.icu API
- **Push notifications**: Web push (VAPID) for hydration and mobility reminders, configured on the Settings screen

---

## Prerequisites

- [Node.js](https://nodejs.org) 20+
- A [Supabase](https://supabase.com) account (free tier works)
- A hosting provider for deployment (see [Deploying](#4-deploying))
- An [intervals.icu](https://intervals.icu) account (free — optional, for Garmin activity sync)
- Claude Desktop or Claude.ai with MCP support

---

## 1. Supabase setup

### Create the project

1. Go to [supabase.com](https://supabase.com) and create a new project.
2. Note your **Project URL**, **anon key**, and **service role key** from Project Settings → API.

### Run the migrations

Open the SQL Editor in your Supabase dashboard and run each migration file in this exact order:

```
supabase/migrations/001_enums.sql
supabase/migrations/002_tables.sql
supabase/migrations/003_indexes.sql
supabase/migrations/004_rls.sql
supabase/migrations/005_planned_activities.sql
supabase/migrations/005_remove_deviations.sql
supabase/migrations/006_exercise_weights.sql
supabase/migrations/007_body_weight.sql
supabase/migrations/008_push_subscriptions.sql
supabase/migrations/009_body_composition.sql
supabase/migrations/010_health_incidents.sql
supabase/migrations/011_wellness.sql
supabase/migrations/012_body_weight_source.sql
supabase/migrations/013_session_rpe.sql
supabase/migrations/014_meal_completion_unique.sql
supabase/migrations/015_revoke_client_grants.sql
```

Paste each file's contents into the SQL editor and click Run. Order matters — later migrations depend on earlier ones.

### Auth setup

1. In Supabase dashboard → Authentication → Providers, confirm **Email** is enabled.
2. Go to Authentication → URL Configuration. Set the **Site URL** to your frontend URL (e.g. `https://your-frontend.example.com`) and add `https://your-frontend.example.com/**` to **Redirect URLs**. The Site URL matters twice: magic links return to it, and the OAuth consent page address is built from it.
3. The app uses magic link (passwordless) login — no password setup needed.
4. Sign in once so your user exists, then copy your user's UUID from Authentication → Users. This is `ALLOWED_USER_ID` below. Consider disabling new sign-ups in your Supabase Auth settings, since the app is single-user (the allow-list already blocks other users from your data either way).
5. Set up the OAuth server for Claude — see [Connecting Claude via MCP](#6-connecting-claude-via-mcp).

---

## 2. Environment variables

### Backend (`backend/.env`)

```env
# Server
PORT=3000
APP_URL=http://localhost:3000          # Public URL of the backend (update after deploying). Also published in the OAuth metadata MCP clients read
FRONTEND_URL=http://localhost:5173     # Public URL of the frontend (update after deploying). The only origin CORS allows

# Supabase
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_KEY=your-service-role-key   # Never expose this to the frontend

# Single-user allow-list: only this Supabase user may use /api and /mcp.
# Find the id in Supabase → Authentication → Users. If unset, the backend refuses every API and MCP request (503).
ALLOWED_USER_ID=your-supabase-user-uuid

# Optional: a long random string for running the sync and backfill endpoints with curl
# (/garmin/*). Without it they accept only your signed-in session token.
SYNC_ADMIN_TOKEN=a-long-random-string   # e.g. openssl rand -hex 32

# Garmin activity + wellness sync via intervals.icu (optional — skip if not syncing)
INTERVALS_ICU_API_KEY=your-intervals-icu-api-key   # intervals.icu → Settings → Developer Settings
INTERVALS_ICU_ATHLETE_ID=i123456                   # Optional — defaults to the key's owner

# Push notifications (optional — skip if not using web push)
VAPID_PUBLIC_KEY=your-vapid-public-key
VAPID_PRIVATE_KEY=your-vapid-private-key
VAPID_SUBJECT=mailto:you@example.com
```

Generate VAPID keys with:
```bash
npx web-push generate-vapid-keys
```

### Frontend (`frontend/.env`)

```env
VITE_API_URL=http://localhost:3000           # Backend URL
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key        # Safe to expose — RLS enforced
VITE_VAPID_PUBLIC_KEY=your-vapid-public-key # Same value as the backend's VAPID_PUBLIC_KEY (needed for push)
```

`VITE_*` values are baked in when the frontend is **built**, so changing one means redeploying the frontend.

---

## 3. Local development

```bash
npm install           # installs all workspaces

# Run in separate terminals:
npm run dev:backend   # Express on :3000
npm run dev:frontend  # Vite on :5173
```

Open `http://localhost:5173`, enter your email, and check your inbox for the magic link.

---

## 4. Deploying

The frontend and backend deploy as two services built from the same repository. The repo is an npm workspaces monorepo with one lockfile at the root. The backend builds from the **repository root** and selects its workspace with a script. The frontend builds from its own `frontend/` directory (see [Frontend](#frontend)).

> **Current hosting: both services run on Railway, in one project.** Each is connected to the `main` branch of the GitHub repo, so a merge to `main` redeploys it automatically — nothing to trigger by hand. A watch pattern on each service means a backend-only change doesn't rebuild the frontend, and vice versa.
>
> | Service | Root directory | Build command | Start command | Watch patterns | Healthcheck |
> |---|---|---|---|---|---|
> | `backend` | repository root | `npm run build:backend` | `npm run start --workspace=backend` | `backend/**`, `package.json`, `package-lock.json` | `/health` |
> | `frontend` | `/frontend` | `npm run build` | none (static site) | `frontend/**`, `package.json`, `package-lock.json` | none |
>
> Railway shows a deploy as failed, and keeps serving the previous one, if the build fails or the healthcheck doesn't pass.
>
> The frontend is a **static site**: the build produces plain files and the service has no start command, so Railway serves them with a small Caddy web server (about 70 MB of memory, compared with about 200 MB when the frontend ran `serve` under `npm`). Railway can go one step further and serve a static site from its CDN with no container at all, which is free. For an existing service that is a manual switch: open the frontend service in the Railway dashboard and use the **Switch to Website** banner at the top of the Deployments tab, if it is shown. The backend needs a running process, so it is billed for the memory it uses.

### Backend

The backend needs a persistent process (not serverless), since it also runs a 5-minute polling loop for Garmin/wellness sync and scheduled reminder jobs. Railway, Render, Fly.io, or any platform that runs a long-lived Node.js process will work.

1. Push your repo to GitHub.
2. Create a service from the repo, with the build and start commands above, and make sure dev dependencies are installed during the build (TypeScript is needed to compile). Don't set `NODE_ENV=production` as a build-time variable, because it makes `npm ci` skip them.
3. Add all backend environment variables in the service's dashboard.
4. Generate a public domain, then set `APP_URL` to it.

Run **one** backend at a time. The reminder jobs and Garmin polling run inside the process, so two copies send duplicate push notifications.

### Frontend

Any static host works — the frontend builds to a static bundle (`frontend/dist`) with no server-side code. Don't give the service a start command on Railway, or it is run as an ordinary service and billed for the memory it uses.

1. Create a service from the repo. On Railway, set the service's **Root Directory** to `/frontend`, the build command to `npm run build`, and leave the start command and healthcheck empty. Railway then detects the output as a static site and serves it with Caddy. Routing is client-side, so the **Fallback file** setting must be `index.html` (Railway detects this for Vite automatically); check that a direct visit to a route such as `/hydration` loads the app.
2. Add the frontend environment variables. Point `VITE_API_URL` at the backend URL. On Railway this can be a reference to the backend service's public domain.
3. Attach your custom domain if you have one. With a DNS provider such as GoDaddy that means adding the CNAME and TXT verification records the host shows you; the certificate is issued automatically once DNS resolves.
4. Set `FRONTEND_URL` on the backend to the frontend URL (the backend allows exactly one CORS origin).
5. Update Supabase's Site URL and Redirect URLs to the frontend URL (see [Auth setup](#auth-setup)).

Because the frontend builds from `frontend/`, the build can't see the root `package-lock.json`. It has its own `frontend/package-lock.json`, so every deploy installs exactly the versions recorded there. **After changing `frontend/package.json`, refresh both lockfiles**, or the deploy fails at `npm ci`:

```bash
npm install
npm run lock:frontend
```

The frontend's security headers live in `frontend/Caddyfile.template` (used while the service runs as a Caddy container) and `frontend/public/_headers` (used if you switch it to a Railway Website). The rest of the Content Security Policy is added at build time by `frontend/vite.config.ts` and allows connections only to `VITE_API_URL` and `VITE_SUPABASE_URL`, so a new third-party service has to be added there.

`frontend/package.json` deliberately has **no `start` script**. Railway uses a `start` script as the service's start command, which turns the static site into a running container that is billed for its memory. To preview the production build locally, use `npm run preview --workspace=frontend`; on a host that needs a long-running process, serve `frontend/dist` with any static file server in single-page-app mode (for example `npx serve -s dist`).

Push notification subscriptions belong to a site address. If you move the frontend to a new domain, re-enable notifications on the new one (and reinstall the PWA if you had added it to a home screen).

### Health check

```
GET https://your-backend.example.com/health
```

---

## 5. Garmin activity & wellness sync (via intervals.icu)

Activity and wellness sync flow: **Garmin → intervals.icu** (via Garmin's built-in integration) **→ this app**, which polls the intervals.icu API every 5 minutes.

> **Why intervals.icu?** Strava's API is now restricted to paid subscribers, Garmin's official Connect Developer Program is closed to new applicants, and Garmin blocks automated password logins to Garmin Connect. [intervals.icu](https://intervals.icu) is a free training platform that is an approved Garmin partner — Garmin Connect pushes every activity to it automatically, and it exposes a free, stable REST API.

### Setup

1. Create a free account at [intervals.icu](https://intervals.icu).
2. In intervals.icu, go to Settings → scroll to **Garmin** under Integrations and connect your Garmin Connect account. Existing history syncs across automatically.
3. Still in Settings, scroll to **Developer Settings** and generate an **API key**. Set it as `INTERVALS_ICU_API_KEY` on the backend. (Your athlete id — shown in the URL as `i123456` — can go in `INTERVALS_ICU_ATHLETE_ID`, but it defaults to the key's owner.)
4. Backfill existing activities. The sync endpoints need authentication: send `SYNC_ADMIN_TOKEN` (or your Supabase session's access token) as a bearer token:

```bash
curl -X POST https://your-backend.example.com/garmin/sync-all -H "Authorization: Bearer $SYNC_ADMIN_TOKEN"
```

New activities appear within ~5 minutes of your watch syncing (backend polls intervals.icu). Trigger an immediate sync with `POST /garmin/sync` (same bearer token) or by asking Claude to run the `sync_garmin` MCP tool.

Activities previously synced from Strava are kept; the Garmin sync skips any day/type that already has a Strava-sourced entry, so the backfill won't create duplicates.

For runs of 5 km or more, the sync fetches the activity's GPS streams from intervals.icu and computes the fastest contiguous 5 km — stored as a Strava-compatible `best_efforts` entry so 5K PB tracking keeps working.

Manual activity entry via the Activity screen is always available without any sync configured.

### Wellness data

The same credentials also pull daily wellness data from intervals.icu — sleep duration, sleep score, resting heart rate, HRV, VO2 max, and steps — shown on the Progress screen. This data is sync-only (no manual entry form): if a day is wrong or missing, it's corrected by re-syncing, not by hand-editing. Trigger an immediate sync with `POST /garmin/sync-wellness` or the `sync_wellness` MCP tool; `POST /garmin/sync-all` backfills wellness alongside activities.

Weight and body fat reported by intervals.icu also flow into the existing `body_weight_logs` table (used by the Body Weight section), but only on days without a manual entry — a manual log or edit via the Progress screen always takes precedence and is never overwritten by sync. Muscle mass isn't reported by intervals.icu and stays manual-only.

---

## 6. Connecting Claude via MCP

Claude connects to the backend MCP server over the streamable HTTP transport (a single stateless `/mcp` endpoint — no session persistence). Access uses **OAuth 2.1**, with Supabase Auth as the authorisation server and your backend as the resource server:

1. A client calls `/mcp` without a token and gets a `401` pointing at `/.well-known/oauth-protected-resource`.
2. That metadata names Supabase as the authorisation server, and the client finds its endpoints there.
3. The client sends you to Supabase, which redirects to the app's **`/oauth/consent`** page. You sign in (magic link) and approve.
4. The client exchanges the code for a token and calls `/mcp` with it. The backend checks the token with Supabase and requires the user to match `ALLOWED_USER_ID`.

There is no static token to leak or rotate.

### Supabase setup

1. **Enable the OAuth server.** Authentication → OAuth Server: enable it and set the **Authorization Path** to `/oauth/consent` (it is joined to your Site URL).
2. **Leave dynamic client registration off.** With it on, any MCP client can register itself with your project. You would still have to approve each one, but it is better not to allow it for a single-user app.
3. **Register one client for Claude.** Authentication → OAuth Apps → Add a new client:
   - **Redirect URIs:** Claude's callback, `https://claude.ai/api/mcp/auth_callback`. Add `https://claude.com/api/mcp/auth_callback` too if your Claude app uses that host.
   - **Client type:** Confidential.
   - **Token endpoint authentication method:** `client_secret_post`. Claude sends the secret in the request body, and Supabase rejects it with `client is registered for 'client_secret_basic' but 'client_secret_post' was used` if this is left at the default.
   - Copy the client ID and secret. The secret is shown once.
4. Check discovery works: `https://<project-ref>.supabase.co/.well-known/oauth-authorization-server/auth/v1` should return JSON.

### Claude (web, desktop and mobile)

In Claude → Settings → Connectors, add a custom connector:

- **URL:** `https://your-backend.example.com/mcp`
- **Advanced settings:** the OAuth client ID and secret from the step above.

Claude opens a browser window to sign in and approve on your `/oauth/consent` page. After that the MCP tools are available in new conversations.

### Other MCP clients

Any client that supports MCP over streamable HTTP with OAuth 2.1 (authorisation code flow with PKCE) can connect using the same URL. Register it as its own client in Supabase with that client's redirect URI. The MCP spec is model-agnostic.

### Troubleshooting

| Symptom | Likely cause |
|---|---|
| "Automatic client registration isn't supported" | Dynamic registration is off and no client ID/secret was entered in the connector's advanced settings |
| "Couldn't finish connecting" after you approve | Check Supabase's Auth logs. A `client_secret_basic` / `client_secret_post` mismatch (see above) or a redirect URI that isn't registered are the usual causes |
| `401` on `/mcp` after a successful sign-in | The backend logs `MCP auth rejected: …` with the reason |
| `403` | The token belongs to a user other than `ALLOWED_USER_ID` |
| `503` | `ALLOWED_USER_ID` is not set on the backend |

---

## 7. Personalising for yourself

When you first set up the system, tell Claude to populate your profile via the MCP tools. Start a conversation with Claude with your MCP server connected and run something like:

```
Use update_plan_context to set up my profile with the following information:
[paste your details]
```

### Goals and targets

The `plan_context` table is a key/value store that Claude reads before generating plans. Suggested keys to set:

| Key | Example value | Description |
|-----|--------------|-------------|
| `name` | `"Alex"` | Your name |
| `macro_targets` | `{"kcal": 2400, "protein_g": 180, "carbs_g": 250, "fat_g": 80}` | Daily nutrition targets |
| `training_structure` | `{"mon": "strength", "tue": "cardio", "wed": "rest", "thu": "strength", "fri": "cardio", "sat": "long_run", "sun": "rest"}` | Weekly training schedule |
| `dietary_preferences` | `["high protein", "no shellfish", "gluten free"]` | Food preferences and restrictions |
| `goal` | `"Build strength while maintaining 80kg body weight"` | Current primary goal |
| `notes` | `"Tends to skip breakfast when busy. Prefers batch-cooked lunches."` | Any context Claude should factor in |

Tell Claude to set these by describing yourself in plain language and asking it to populate `plan_context` accordingly.

### Injury history

Store injury context in `plan_context` so Claude can factor it into workout planning:

```
Use update_plan_context to add an entry with key "injury_history" and value:
{
  "current": ["mild left knee pain — avoid deep squats and running over 5km"],
  "past": ["right shoulder impingement (2023) — fully resolved"]
}
```

Claude reads this when using `plan_workout` and `get_plan_context`, and will automatically adjust exercise selection and loading.

### Exercise weights

The `exercise_weights` table tracks your current working weights. Claude updates these when writing workout plans and can adjust progression over time. Seed initial values by telling Claude your current lifts:

```
Record my current working weights in exercise_weights:
Squat: 100kg, Bench: 80kg, Deadlift: 140kg, OHP: 55kg
```

---

## 8. Push notifications

The app supports web push notifications for hydration and mobility reminders. Enable via Claude:

```
Use update_plan_context to set:
- reminders_enabled: true
- reminder_interval_hours: 2        (push every N hours between 8am–10pm)
- mobility_reminders_enabled: true
- mobility_reminder_time: "08:00"   (HH:MM, 24h)
```

Then open the app in your browser and accept the notification permission prompt. Notifications are delivered even when the app is closed (as long as the browser is running).

The VAPID keys must be set in the backend env vars, and the public key also as `VITE_VAPID_PUBLIC_KEY` on the frontend, for push to work.

---

## 9. Claude routines

These prompts are designed to be run on a schedule — via a cron job, Home Assistant automation, Claude's scheduled tasks feature, or manually. Claude connects to the MCP server and calls tools to read your data and write back plans and notes.

### Sunday evening — Weekly meal plan

Claude reviews last week's data and writes the coming week's meals.

**Prompt:**
```
Call get_plan_context, then get_week.

Review last week's meal adherence. Write a full 7-day meal plan using write_meal_plan, accounting for:
- Training days vs rest days (use the training_structure from plan_context)
- Macro targets from plan_context
- Any dietary preferences or restrictions
- Variety — don't repeat the same meals from last week

Then write a weekly coaching note using write_coaching_note summarising the nutrition theme for the week ahead.
```

### Sunday evening — Weekly workout plan

Claude plans the week's training sessions.

**Prompt:**
```
Call get_plan_context and get_week.

Write a 7-day workout plan using plan_workout for each training day in the schedule. Account for:
- Current working weights from get_exercise_weights
- Any injuries or restrictions in plan_context
- Last week's training load and consistency from get_week
- Progressive overload where appropriate

Rest days should be marked as such. Include warm-up notes for any sessions involving the injury history.
```

### Daily morning — Coaching note

Claude reviews yesterday and writes today's note.

**Prompt:**
```
Call get_today and get_week.

Write a daily coaching note for today using write_coaching_note covering:
- What to train today (from plan_context training schedule)
- Any nutrition flags from yesterday (missed meals)
- Hydration reminder if yesterday's total was under 2500ml
- One practical focus for the day

Keep it under 150 words. Practical and direct.
```

### Weekly review

Claude reviews trends and adjusts targets if needed.

**Prompt:**
```
Call get_week and get_month.

Summarise:
- Hydration trend (average ml/day, improving or declining)
- Meal adherence rate
- Training frequency and consistency
- Body weight trend if data is available

If macro targets or training structure need adjusting based on the trend, use update_plan_context to update them. Then write a weekly coaching note with your findings and any changes made.
```

### Sunday evening — "State of You" digest

Claude writes a narrative weekly readout in one tool call, using training load (ACWR), readiness, nutrition, hydration, body composition, and incident data — comparing this week against the prior week.

**Prompt:**
```
Call get_weekly_digest_data with from = last Monday and to = today.

Write a 250-350 word narrative weekly readout covering: training load and ACWR
trend vs the prior week; readiness trend and what drove it; nutrition
adherence and macro gaps; body-composition delta; open or newly resolved
health incidents; and one concrete focus for the week ahead. Lead with what
changed, not with numbers.

Do not invent data — if a field is null or data_quality.confidence is "low",
say so plainly rather than narrating noise as trend.

Then call write_coaching_note with note_type: "weekly" and today's date.
```

To automate this, create a Routine (a scheduled trigger that fires the prompt above into a fresh Claude session) targeting Sunday evening in your local timezone — for example `0 16 * * 0` UTC for 18:00 CEST. Re-check the cron expression at DST changeovers, since it's stored in UTC. The Routine needs access to your MCP connector to reach your data, so authorise the connector through OAuth first (see [§6](#6-connecting-claude-via-mcp)); the old static bearer token no longer exists.

---

## 10. MCP tools reference

The backend exposes 44 tools to Claude across 13 modules (`backend/src/mcp/tools/`).

### Summary
| Tool | Description |
|------|-------------|
| `get_today` | A day's hydration logs, planned meals + completion status, activities, coaching note (today unless `date` is given) |
| `get_week` | Last 7 days: hydration, meals, activities, coaching notes |
| `get_month` | Last 30 days rolled up by week |
| `get_period_data` | Meal macros, body composition, and activity data across any custom date range |

### Hydration
| Tool | Description |
|------|-------------|
| `log_water` | Log a hydration entry (ml), optionally at a given time |
| `update_water_log` | Correct a water log's amount or time |
| `delete_water_log` | Delete a water log |
| `get_hydration` | Get hydration logs for a date |

### Activity
| Tool | Description |
|------|-------------|
| `log_activity` | Log a manual activity session |
| `plan_workout` | Write a planned workout (gym exercises or a run plan) for a date |
| `update_activity` | Update an existing activity record |
| `delete_activity` | Delete an activity |
| `replace_day_activities` | Replace all activities for a given day |
| `clear_activities` | Clear all activities for a date or date range |
| `get_activities` | Return recent activity sessions |
| `get_exercise_weights` | Return current working weights per exercise |
| `sync_garmin` | Trigger a manual Garmin activity sync (via intervals.icu) |

### Meals
| Tool | Description |
|------|-------------|
| `write_meal_plan` | Write one or more planned meals (additive) |
| `update_meal_plan` | Update an existing planned meal (name, type, amounts), on any day |
| `mark_meal_eaten` | Mark a planned meal as eaten |
| `unmark_meal_eaten` | Take the eaten mark off a meal |
| `delete_meal` | Delete a meal plan entry |
| `replace_day_meals` | Replace all meals for a given day |

### Coaching
| Tool | Description |
|------|-------------|
| `get_coaching_note` | Return a coaching note for a date |
| `write_coaching_note` | Write a coaching note (daily or weekly) |

### Plan context
| Tool | Description |
|------|-------------|
| `get_plan_context` | Return all plan context entries (profile, targets, schedule) |
| `update_plan_context` | Upsert a plan context entry by key |

### Body composition
| Tool | Description |
|------|-------------|
| `get_body_composition` | Retrieve weight, body fat %, and muscle mass logs over a date range |
| `log_body_composition` | Log or update body composition for a date |
| `delete_body_composition` | Delete the weigh-in for a date |

### Health incidents (illness/injury)
| Tool | Description |
|------|-------------|
| `log_incident` | Log a new illness or injury so it can inform coaching, meal, and workout plans |
| `get_incidents` | Retrieve past and current incidents |
| `get_incident` | Get a single incident with its logged progress updates |
| `update_incident` | Update fields on an existing incident |
| `resolve_incident` | Mark an incident as resolved |
| `delete_incident` | Delete an incident and its progress updates |
| `add_incident_update` | Add a dated recovery progress note to an incident |

### Wellness
| Tool | Description |
|------|-------------|
| `get_wellness` | Retrieve daily sleep, resting HR, HRV, VO2 max, and steps synced from intervals.icu |
| `sync_wellness` | Trigger a manual wellness sync (via intervals.icu) |

### Training load
| Tool | Description |
|------|-------------|
| `get_training_load` | ACWR (acute:chronic workload ratio), injury-risk band, monotony/strain, and projected load for a date |
| `get_load_series` | Zero-filled daily training load series for a date range |

### Readiness
| Tool | Description |
|------|-------------|
| `get_readiness` | Composite 0-100 daily readiness score from HRV, resting HR, sleep, and ACWR vs the user's own rolling baseline, adjusted for open health incidents |

### Weekly digest
| Tool | Description |
|------|-------------|
| `get_weekly_digest_data` | Everything needed to write a weekly "State of You" readout in one call: training/readiness trend vs the prior week, wellness, nutrition, hydration, body comp, incidents, and prior notes |

### Correlations
| Tool | Description |
|------|-------------|
| `get_correlations` | Lagged correlations between wellness, training, nutrition, and readiness metrics (default 180-day window), filtered by sample size, strength, and Holm-Bonferroni-corrected significance. Associations, not causal claims — shown on the Progress screen as "Patterns" |

---

## 11. Data schema

Tables created by the migrations:

| Table | Description |
|-------|-------------|
| `hydration_logs` | Water intake entries |
| `activities` | Training sessions (Garmin-synced or manual). `is_planned` flag distinguishes planned vs logged; optional `session_rpe` overrides the effort used for training load (ACWR). |
| `meal_plans` | Claude-written or manual meal plan entries |
| `meal_completions` | Timestamps when meals were eaten (one row per meal; editing the time updates it) |
| `coaching_notes` | Daily and weekly notes from Claude |
| `plan_context` | Key/value store for profile, targets, training schedule |
| `exercise_weights` | Current working weights per exercise |
| `body_weight_logs` | Daily weight, body fat %, and muscle mass. `source` column marks `manual` vs synced entries. |
| `push_subscriptions` | Web push subscription endpoints for notifications |
| `health_incidents` | Illness/injury records (type, severity, status, dates, symptoms, treatment) |
| `health_incident_updates` | Dated recovery progress notes attached to a `health_incidents` row |
| `wellness_logs` | Daily sleep, resting HR, HRV, VO2 max, and steps synced from intervals.icu |

Full column definitions are in `supabase/migrations/002_tables.sql` and subsequent migration files.

---

## 12. Adapting for yourself

The system was built for one person but the only hardcoded assumptions are in `plan_context`. Everything else (meals, workouts, targets, preferences) lives in the database and is set by Claude at your direction.

**To make it yours:**
1. Deploy the infrastructure following steps 1–6, including `ALLOWED_USER_ID` and the Supabase OAuth setup.
2. Log in with your email address.
3. Connect Claude to the MCP server (OAuth, §6).
4. Tell Claude about yourself — goals, schedule, dietary preferences, injuries, current fitness level — and ask it to populate `plan_context`.
5. Ask Claude to write your first week of meals and workouts.
6. Set up the recurring routines (step 9) on whatever scheduler you prefer.

The app has no concept of a specific user beyond the single Supabase project. If you want multi-user support, you'd need to add a `user_id` column to each table and update the RLS policies — it's architecturally straightforward but not included by default.
