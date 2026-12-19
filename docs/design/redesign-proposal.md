# Human Maintenance Manual: UX critique and redesign proposal

**Status:** Proposal · **Date:** 19 December 2026 · **Scope:** frontend IA, provenance and state patterns, chart and card hierarchy, mobile PWA ergonomics. No backend contract changes are needed except where marked **[API]**.

---

## 0. Summary

The app's taste is good. It uses a dark, quiet palette, tabular numerals (`.num`), skeletons that keep the layout steady, and a Patterns section that already says "association, not proof". The problems are structural rather than cosmetic:

1. **The IA mirrors the database, not the day.** There are six peer tabs (Water sits level with Progress), the same week/month calendar is built three times with three different colour languages, and plan and actual live in separate cards with nothing joining them.
2. **Provenance is close to invisible.** Only `ActivityCard` shows a source, as a muted word in the corner. Claude-written plans, coaching notes and macro targets carry no authorship. Nothing tells you when Garmin or intervals.icu last synced. Demo mode leaves no trace outside Settings.
3. **Colour is doing the prescribing.** Readiness bars use traffic-light red/yellow/green plus a purple "Prime" band, and Nutrition and Hydration calendars tint days by hitting a target. Each is a small verdict, which cuts against *evidence over prescription*.
4. **Progress is one long scroll of nine equal-weight cards**, and each one stays hidden (`opacity: 0`) until it scrolls into view. Nothing ranks them, there's no shared time range, and you can't jump between sections.

The proposal below keeps the visual language and changes the skeleton: **four destinations, one shared day/plan model, a single provenance system, and a two-tier chart grammar.**

---

## 1. Critique against the five principles

### P1 Evidence over prescription

| Where | What happens now | Why it conflicts |
|---|---|---|
| `ReadinessCard` | Bars go red, yellow, green or purple on hand-picked thresholds per metric (Garmin bands for sleep, ±% bands for HRV/RHR, 1.3/1.8 for ACWR). The band label "Prime" sits on a coloured pill. | Every metric gets a verdict colour, and the thresholds differ by metric, so "green" never means the same thing twice. The `tanh` curve pivoting at 60% is clever but invisible: the bar's length can't be read as a quantity. |
| `Nutrition` / `Hydration` calendars | Days take a calorie ring or hydration tint relative to target. | This is a streak heatmap by another name. Over months it rewards hitting the number, not reading the data. |
| `SummaryBar` | Activity shows **"Done"** or **"–"**. | A binary completion state is gamification, and it hides how the session compared with the plan. |
| `Activity` calendar | Day cells take diagonal multi-type gradient fills. | Decorative density with no quantity behind it, and it fights the selected/today states for attention. |
| Patterns | Shows r and n with a caveat. **Good.** Non-significant pairs are listed in muted text. | Keep this. It's the model for everything else. |

### P2 Transparent provenance

- `ActivityCard` shows `Garmin` / `Strava` / `Manual` in the corner. Planned cards (`WorkoutPlanCard`, `RunPlanCard`) and `MealPlanCard` show **no author**, though Claude wrote nearly all of them through MCP.
- `CoachingCard` shows only a time (`14:02`). There's no "Claude", no date, and no link to the context it read.
- Macro, calorie and hydration targets come from `plan_context`, which Claude writes, but they look like app constants.
- `body_weight_logs.source` exists (migration 012) and is never displayed.
- Edits aren't legible. When a user changes the eaten time or ticks off exercises in a planned workout, nothing marks the value as overridden.
- Deleting uses an unconfirmed `×` and the same `useDismissPlannedActivity` path for **actual** synced activities, so a Garmin record can vanish without trace.

### P3 Calm reconciliation of plan vs reality

- Plan and actual are **siblings in a list**, not a pair. A planned 5×5 squat session and the Garmin strength activity that fulfilled it render as two unrelated cards.
- `MealPlanCard` is `readOnly` on any day other than today. You can't fix yesterday's eaten time, which is exactly when post-hoc fixes happen.
- `CommonMealPicker` only appears for today and future days, for the same reason.
- No "swapped", "skipped" or "partial" states exist. The only states are eaten/not-eaten and done/not-done.

### P4 Tiered information density

- **Home** is close to right (readiness, note, summary, macros) but has no ranking. Readiness with five component bars takes the most space every day, even when nothing is unusual.
- **Activity / Nutrition**: the calendar comes first and the day's actionable content falls below the fold on a phone. The most frequent action, ticking a meal or logging a set, sits under a 7-cell or 35-cell grid.
- **Progress** has nine `SectionCard`s with identical chrome and a 10px uppercase title each. A dense analytical page needs *more* structure than that, not the same structure repeated.

### P5 Trust, freshness and forkability

- There's no sync indicator anywhere, even though the backend polls every 5 minutes and has on-demand sync endpoints.
- Nothing in the UI shows whether the MCP connection is set up or when Claude last wrote.
- Demo mode has no persistent banner. Screenshots taken in demo mode are indistinguishable from real data, which matters for a repo people fork.
- The empty states assume the user is already set up ("Ask Claude to plan your meals via the MCP server.") and link nowhere.
- `/oauth/consent` is clean, but it shows raw scope strings and a raw redirect URI with equal weight. It doesn't say what Claude will be able to **write**, and Approve and Deny are the same size, with the brand colour on Approve.

### Ergonomics (PWA)

- There are six bottom tabs with **9px** uppercase labels, below any legible minimum, and the 44pt target only holds up because the bar is full width.
- No `env(safe-area-inset-*)` handling: `pb-28` is a guess, and the bar sits under the iOS home indicator.
- The desktop sidebar caps content at `max-w-2xl`, so Progress charts never use a wide screen.
- `SectionCard`'s scroll-reveal sets `opacity: 0` until the section intersects. That hurts quick scanning, print, reduced-motion users and screenshotting.
- Emoji activity icons (`🏃`, `🏋️`) render differently on each platform and clash with the line-icon nav.

---

## 2. Navigation and information architecture

### 2.1 Four destinations, not six

```
Today        Plan        Trends        (Me)
 ──────       ──────      ──────        ──────
 briefing     day/week    analysis      settings, sources,
 + quick log  plan↔actual                MCP, demo, account
```

| New | Absorbs | Rationale |
|---|---|---|
| **Today** (`/`) | Home, plus the Water tab's quick-add | It's the executive briefing, with quick capture for water, weight and a common meal kept in one place. Water is an action, not a destination. |
| **Plan** (`/plan`) | Activity and Nutrition | One shared date strip, then a **day timeline** that interleaves meals and sessions in time order, each shown as plan↔actual. A segmented filter (All · Training · Food · Water) replaces separate tabs. |
| **Trends** (`/trends`) | Progress, plus hydration history | The dense analytical layer (§4). |
| **Me** (`/me`) | Settings | Shown as an avatar or initials button in the Today header on mobile and pinned at the bottom of the rail on desktop, *not* a bottom tab. Holds Sources & sync, Claude/MCP, Notifications, Demo data and Account. |

Mobile bottom bar: **three tabs** (Today · Plan · Trends) plus a central **Log** button that opens a sheet (Water · Meal · Weight · Session · Incident). Labels go to 11px sentence case.

Old routes redirect (`/activity` → `/plan?f=training`, `/nutrition` → `/plan?f=food`, `/hydration` → `/plan?f=water`, `/progress` → `/trends`), so notification deep links in `sw.ts` keep working.

### 2.2 One date model

Pull the three duplicated calendars into a single `<DateStrip>` with an expandable `<MonthSheet>`:

- **Week strip by default**, swipeable, with "Today" as a pill that only appears when you've navigated away.
- **Day marks are neutral glyphs, not verdict colours.** A small dot means planned, a filled dot means actual, and a ring means plan and actual both exist and are reconciled. At most two marks per cell. No gradients, no target tinting.
- The selected date sits in the URL (`/plan/2026-12-18`), so back, share-to-self and notification links behave.

---

## 3. Provenance and state system

### 3.1 Source glyphs (one component, everywhere)

`<Provenance source="garmin|intervals|manual|claude|demo" at={timestamp} edited?={bool} />`

| Source | Glyph | Text (on tap / long-press) |
|---|---|---|
| Manual | `●` solid dot | "You · 08:14" |
| Wearable sync | `◐` half dot | "Garmin via intervals.icu · synced 08:20" |
| Claude (MCP) | `◇` outline diamond | "Claude · written 21:05 yesterday" |
| Edited | adds a `′` prime mark | "Claude plan, edited by you 12:40" |
| Demo | `▫` hatched square | "Demo data" |

Rules:
- It's a **monochrome glyph at the card's top right**, never a colour. Colour stays reserved for data.
- The **Claude** glyph also goes on every value that came from `plan_context` (targets), so "3.0 L target" reads as Claude's number, not the app's.
- Coaching and weekly notes get a byline instead of a bare time: *"Claude · Thu 18 Dec, 21:05 · read 7 days of wellness"* **[API: optional `context_summary` on coaching notes]**.

### 3.2 Plan↔actual pair card

Replace the separate plan and activity cards with one `<SessionPair>` and `<MealPair>`:

```
┌───────────────────────────────────────────────┐
│ Strength · Lower A                    ◇ → ◐   │
│ PLANNED            │ ACTUAL                    │
│ 5×5 Back squat 100 │ 5×5 100   ✓              │
│ 3×8 RDL 80         │ 3×8 85′   (edited)       │
│ 45 min             │ 52 min · ♥ 128           │
│                    │                           │
│ [ Mark skipped ]   [ Swap… ]   [ Edit actual ] │
└───────────────────────────────────────────────┘
```

- **States:** `planned` · `done` · `partial` · `swapped` · `skipped` · `unplanned`. These are neutral labels, not colours. **[API: a `status` field and a `planned_activity_id` link on actuals; matching on same day + same type covers v1 without a migration]**
- **The prescription is never overwritten.** Edits go to the actual side, and differences are marked with `′`, not hidden.
- On a phone the two columns become stacked rows: plan line, then actual line beneath it in `ink-primary`.
- Meals work the same way. Planned macros sit on the left, and on the right sit what was eaten, the eaten time and any swap. **Past days stay editable.** Drop `readOnly` and add an "Editing 17 Dec" chip in the header instead.

### 3.3 Freshness strip

There's one quiet line beneath the Today date and in the Me header:

> `◐ Garmin 4 min ago · ◇ Claude 21:05 yesterday`

- After 30 min stale it turns `ink-secondary` with "Sync now". After 6 h it becomes an inline notice, never a modal or a badge count.
- A Me → **Sources** page lists each source, when it last succeeded, the last error and a manual sync button, backed by the existing `sync_garmin` / `sync_wellness` endpoints.

### 3.4 Deletion and undo

- No bare `×`. Swipe left reveals **Hide** for a planned item and **Delete** for an actual, with a 6-second undo snackbar. Deleting a synced actual adds: "Garmin may re-import this on next sync."

---

## 4. Chart-to-card hierarchy

### 4.1 Three tiers

| Tier | Purpose | Visual | Where |
|---|---|---|---|
| **Glance** | One number and its context | Value + baseline + delta in text, an optional 7-day sparkline, no axes | Today |
| **Read** | One question answered | Small multiple or single chart with a baseline band and minimal axes | Plan day detail, top of each Trends section |
| **Study** | Exploration | Full chart, range control, tap for values, caveat footnote | Trends section detail (sheet on mobile, right pane on desktop) |

A card never contains more than one Read-tier chart. Study views are always one tap deeper.

### 4.2 Today briefing (ordered)

1. **Date · Training/Rest · freshness line**
2. **Readiness glance**: the score in large tabular numerals, the band as a plain word, and one line naming the 1–2 components furthest from baseline ("HRV 48 vs 56 avg"). The component bars collapse behind "Components" and show in full only when confidence is low or something is ≥1 SD off.
3. **Claude's note**: byline, three lines clamped, then "Read more".
4. **Today's plan, compressed**: the next 2–3 timeline items as pair rows ("13:00 Lunch · planned 650 kcal"), each with a one-tap action.
5. **Totals row**: water, kcal, protein, each `actual / target ◇`. No "Done".
6. **Open incidents**, if any: one line with the day count ("Left calf · day 4").

### 4.3 Readiness: replace verdict colour with baseline geometry

- Every component bar becomes a **deviation strip**: a centre line at the 28-day mean, a shaded ±1 SD band, and a dot for today. One encoding for every metric, so it reads the same across HRV, RHR, sleep and ACWR.
- Colour is only for **out-of-band** (a single accent), not for "good" or "bad". Inverted metrics are flipped so right always means "more recovered", with the axis label saying so.
- ACWR keeps its 0.8–1.3 reference zone drawn as a band with a footnote ("Gabbett 2016 reference range; individual response varies").
- The headline band word stays ("Moderate"), but it goes in a neutral pill. Drop the purple "Prime" treatment.

### 4.4 Trends page structure

```
Trends                         [ 4w | 12w | 6m | 1y ]  ← one shared range
─────────────────────────────────────────────────────
Weekly readout (Claude ◇)                    collapsed
─────────────────────────────────────────────────────
TRAINING      Volume · ACWR · 5K · Exercise progress
RECOVERY      Readiness · Sleep · HRV · RHR
BODY          Weight · Composition
INTAKE        Kcal & protein vs target · Hydration
PATTERNS      Guarded correlations
```

- **Sticky section index** (horizontal chips on mobile, a left mini-TOC on desktop) to jump between groups.
- Each group opens with a **Read-tier small-multiples row** sharing one x-axis, then a "Details" disclosure for Study views.
- **Charts share a grammar**: a baseline band (28-day mean ± 1 SD) on every physiological series, a dashed line for any `plan_context` target with a `◇`, gaps (not interpolation) for missing days, and points with a hollow mark where the source is manual.
- **Patterns get a stricter card**. Each card leads with plain language, then gives `r`, `n`, lag and CI in a mono footnote, and always ends "Association only. Confounders include …". Underpowered pairs go in a collapsed "Not enough data yet (6)" list, not muted noise.
- **Remove scroll-reveal opacity.** Render everything immediately and keep the deferred *fetch* for correlations.

---

## 5. Responsive, mobile-first PWA ergonomics

| Concern | Proposal |
|---|---|
| Safe areas | `viewport-fit=cover`. The bottom bar takes `padding-bottom: env(safe-area-inset-bottom)` and the header takes `env(safe-area-inset-top)`. Replace `pb-28` with a measured bar height variable. |
| Thumb zone | Primary actions (Log, Mark eaten, Mark done) sit in the bottom third. The date strip stays at the top but collapses to a single-line date after you scroll. |
| Touch targets | ≥44×44 pt. Calendar cells in month view grow to 40px tall, and labels are at least 11px. |
| Log sheet | A bottom sheet with large tappable presets (250/500/750 ml, recent meals, "same as last Tuesday" for sessions). It works offline: writes queue in IndexedDB, show a `pending ↑` glyph, and replay on reconnect. |
| Breakpoints | **< 640**: single column, bottom bar. **640–1024**: rail nav (icons + labels), single column up to 720px. **≥ 1024**: rail plus a **two-pane layout**, list on the left and detail (pair card or Study chart) on the right. Trends uses a 2-column small-multiples grid. |
| Motion | Honour `prefers-reduced-motion`. Remove the staggered `fade-up-1..4` delays on Home, because the briefing should be readable on the first frame. |
| Icons | Replace emoji with the existing 1.5-stroke line icon set, plus 8 sport glyphs. |
| Light mode | Optional, using the same tokens. Charts get tested in both modes. |
| Install & notifications | Push reminders deep link to `/plan/<date>#meal-<id>` and open the pair card with its action focused. |

---

## 6. Trust surfaces

### 6.1 `/oauth/consent`

```
┌─────────────────────────────────────────┐
│ HMM  Connect Claude to your manual       │
│                                         │
│ Claude (claude.ai) is asking to:        │
│   ✓ Read   activity, meals, wellness,   │
│            body composition, incidents  │
│   ✎ Write  meal plans, workout plans,   │
│            coaching notes, targets      │
│   ✗ Cannot change your login or delete  │
│     your account                        │
│                                         │
│ Signed in as  you@example.com            │
│ Returns to    claude.ai  (details ▾)    │
│                                         │
│ [ Deny ]          [ Allow access ]      │
│ You can revoke this any time in Me →    │
│ Claude.                                  │
└─────────────────────────────────────────┘
```

- Scopes map to plain-language **read / write / cannot** lines. The raw scopes and the full redirect URI go behind "details".
- The redirect host is shown **bold and alone**. If it isn't on a small known list, show a warning line.
- Deny and Allow get equal visual weight. Allow is not pre-focused.
- **Me → Claude** shows when the connection was made, when Claude last read and last wrote, and the last 20 MCP writes as a log ("◇ write_meal_plan · 3 meals · 18 Dec 21:04") **[API: a lightweight `mcp_audit` table]**, plus a revoke link.

### 6.2 Demo mode and forkability

- A **persistent 24px banner** across every screen in demo mode: `▫ Demo data, nothing here is real · Exit`. Every value carries the `▫` provenance glyph.
- **First-run empty states** in setup order, each linking to the right page in Me:
  1. "Connect a wearable": intervals.icu setup with a "Skip, I'll log manually" option.
  2. "Connect Claude": the MCP URL with copy, plus a one-paragraph explanation of what Claude writes.
  3. "Or explore with demo data."
- Per-screen empty states name the **source that would fill them**. In Trends → Recovery: "Needs ≥14 days of wellness from intervals.icu (3 so far)". A progress fraction stands in for a blank card.
- Nothing personal is hard-coded. Copy says "you", and `README` screenshots come from demo mode with the banner visible.

---

## 7. Design tokens and components to add

| Token / component | Notes |
|---|---|
| `--accent-data` (one hue) and `--accent-out-of-band` | Replaces the ad-hoc red/yellow/green/purple and the nine `TYPE_BG` colours. Sport types become glyphs, not hues. |
| `--baseline-band` | 8% ink fill used by every chart. |
| `<Provenance>` | §3.1 |
| `<SessionPair>`, `<MealPair>` | §3.2 |
| `<DateStrip>`, `<MonthSheet>` | §2.2, replacing three copies |
| `<FreshnessLine>` | §3.3 |
| `<DeviationStrip>` | §4.3 |
| `<StatGlance>`, `<ReadChart>`, `<StudySheet>` | §4.1 tiers |
| `<LogSheet>` with an offline queue | §5 |
| `<Caveat>` | Footnote style for patterns, ACWR and low-confidence readiness. |

---

## 8. Phasing

| Phase | Ships | Risk |
|---|---|---|
| **1: Trust & hygiene** (frontend only) | Provenance glyphs, freshness line, demo banner, consent rewrite, safe areas, remove scroll-reveal, 11px labels, undo on delete, editable past meals | Low |
| **2: IA** | Today/Plan/Trends/Me, Log sheet, shared `DateStrip`, route redirects | Medium: touches every screen. Do it as one release behind a `?ui=v2` flag. |
| **3: Reconciliation** | Pair cards, plan↔actual matching (heuristic first), states | Medium. **[API]** `status` and link fields, so the backend needs a manual deploy on Render. |
| **4: Analytical layer** | Trends grouping, shared range, deviation strips, Study sheets, two-pane desktop | Medium |
| **5: Audit** | `mcp_audit` log, Me → Claude page | Low. **[API]** |

### Success signals (checked by hand, not tracked)

- Today answers "how am I, what's next, what has Claude said" in one screen without scrolling on a 390×844 viewport.
- Every number on screen can answer "where did this come from?" within one tap.
- A forker running demo mode can't mistake it for real data, and can reach a connected state from the empty states alone.
- No screen colours a day or a metric "good" or "bad" without a stated baseline.
