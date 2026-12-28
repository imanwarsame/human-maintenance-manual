# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

### Development
```bash
# Run both frontend and backend
npm run dev:frontend   # Vite dev server on :5173
npm run dev:backend    # Express + MCP server on :3000 (tsx watch)
```

### Build
```bash
npm run build          # Build both frontend and backend
npm run build:frontend # TypeScript check + Vite bundle
npm run build:backend  # tsc → dist/
```

No lint or test scripts are configured.

### Deployment
Both services run on **Railway**, in one project, and auto-deploy from `main` — nothing needs triggering by hand after merging. Watch patterns mean a change under `backend/` only rebuilds the backend, and a change under `frontend/` only rebuilds the frontend. See the README's Deploying section for the full settings.

- **Backend** builds from the repository root (`npm run build:backend`, start `npm run start --workspace=backend`, healthcheck `/health`). It needs a persistent process, so it can't be serverless or sleep.
- **Frontend** is a static site: Railway's root directory is `/frontend`, the build command is `npm run build`, and there is **no start command and no healthcheck**. Do **not** add a `start` script to `frontend/package.json`: Railway uses it as the start command, which turns the static site back into a running Node container that is billed for its memory.
- Because the frontend builds from `frontend/`, it can't see the root `package-lock.json` and uses its own `frontend/package-lock.json`. After changing `frontend/package.json`, run `npm install` **and** `npm run lock:frontend`, or the Railway build fails at `npm ci`.
- The frontend has a Content Security Policy (`frontend/vite.config.ts`, plus headers in `frontend/Caddyfile.template` and `frontend/public/_headers`). Calling a new external host means adding it to `connect-src`.

## Architecture

This is a **monorepo health-tracking app** for a single user (Iman). Claude acts as the intelligence layer — writing meal plans, workout plans, coaching notes, and tracking illness/injury incidents — while the app is the logging UI and data store.

```
frontend/ (React/Vite)  ──JWT──▶  backend/ (Express + MCP)  ──▶  Supabase (Postgres)
                                        ▲
                                 Claude via MCP/HTTP
```

### Frontend (`frontend/src/`)

- **Router**: React Router v7 in `App.tsx`. Auth gate → magic link login, then 6 protected routes: `/` (Home), `/hydration`, `/activity`, `/nutrition`, `/progress`, `/settings`.
- **State**: TanStack Query v5 — no Redux/Zustand. Custom hooks in `hooks/` wrap all queries and mutations. Query keys: `['today']`, `['hydration']`, `['meals']`, etc.
- **API client**: `api/client.ts` — thin fetch wrapper that auto-injects the Supabase JWT bearer token.
- **Styling**: Tailwind CSS v3.

### Backend (`backend/src/`)

Single Node.js process running Express + MCP server together.

- `index.ts` — app entry point, mounts routes at `/api/*`, `/mcp`, `/garmin/*`
- `api/` — REST handlers: `activities`, `bodyWeight`, `coaching`, `exerciseWeights`, `hydration`, `meals`, `planContext`, `progress`, `push`, `today`, `week`, `wellness`, `trainingLoad`, `readiness`, `correlations`
- `db/queries/` — all Supabase query functions (never query from route handlers directly)
- `mcp/server.ts` — MCP server (stateless streamable HTTP transport at `/mcp`) with 44 tools across 13 modules: `summaryTools`, `hydrationTools`, `activityTools`, `mealTools`, `coachingTools`, `planContextTools`, `bodyCompositionTools`, `healthIncidentTools`, `wellnessTools`, `trainingLoadTools`, `readinessTools`, `digestTools`, `correlationTools`
- `mcp/auth.ts` — OAuth 2.1 resource-server auth for `/mcp`: Supabase Auth is the authorization server; verifies the access token and requires `ALLOWED_USER_ID`; serves `/.well-known/oauth-protected-resource`. Consent UI is the frontend `/oauth/consent` route
- `middleware/` — `errorHandler` (generic messages to clients, details to the log), `rateLimit` (300 requests/min per IP), `auth` (JWT verification for REST routes; only `ALLOWED_USER_ID` is accepted)
- `garmin/` — Garmin → intervals.icu → app activity + wellness sync (5-min polling + on-demand sync endpoints)
- `scheduler/` — cron-based hydration and mobility reminder jobs (web push)

### Database (Supabase)

Migrations in `supabase/migrations/`, applied in order — later ones depend on earlier ones:
1. `001_enums.sql` — custom enum types
2. `002_tables.sql` — core tables: `hydration_logs`, `activities`, `meal_plans`, `meal_completions`, `meal_deviations`, `coaching_notes`, `plan_context`
3. `003_indexes.sql` — performance indexes
4. `004_rls.sql` — row-level security policies
5. `005_planned_activities.sql` / `005_remove_deviations.sql` — `is_planned` flag on `activities`; drops the unused `meal_deviations` table
6. `006_exercise_weights.sql` — `exercise_weights` table
7. `007_body_weight.sql` — `body_weight_logs` table
8. `008_push_subscriptions.sql` — `push_subscriptions` table
9. `009_body_composition.sql` — adds `body_fat_pct`/`muscle_mass_kg` to `body_weight_logs`
10. `010_health_incidents.sql` — `health_incidents`, `health_incident_updates` tables
11. `011_wellness.sql` — `wellness_logs` table (synced from intervals.icu)
12. `012_body_weight_source.sql` — adds `source` column to `body_weight_logs`
13. `013_session_rpe.sql` — adds optional `session_rpe` override to `activities`, used by training-load (ACWR) computation
14. `014_meal_completion_unique.sql` — one completion row per meal plan
15. `015_revoke_client_grants.sql` — removes all `anon`/`authenticated` rights on `public`, now and for future tables. The frontend must never query tables directly

Frontend uses the **anon key** (auth-gated). Backend uses the **service role key** (never exposed to frontend).

## Key Patterns

**Adding a new data operation:**
1. Add a query function in `backend/src/db/queries/`
2. Add a REST route handler in `backend/src/api/`
3. Add an MCP tool in `backend/src/mcp/tools/` and register it in `mcp/server.ts`
4. Add a React Query hook in `frontend/src/hooks/`
5. Consume in the relevant screen component

**React Query mutations** always invalidate the affected query keys on success to keep the UI in sync.

**TypeScript** is strict on both sides. Frontend `tsconfig.json` has `noUnusedLocals` and `noUnusedParameters` set to error.
