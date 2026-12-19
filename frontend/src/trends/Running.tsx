import { useState } from 'react';
import { Bars, Trace, type Point } from '../ui/Trace.tsx';
import Provenance from '../ui/Provenance.tsx';
import { Icon } from '../ui/icons.tsx';
import { Skeleton } from '../ui/controls.tsx';
import { DetailSheets } from '../plan/details.tsx';
import { useActivitiesForDateRange } from '../hooks/useActivitiesForDateRange.ts';
import type { RunTimeEntry } from '../hooks/useProgress.ts';
import { parseDate, todayStr, weekOf } from '../lib/dates.ts';
import type { Activity } from '../types/index.ts';
import { Metric, Mini, Section } from './parts.tsx';

// Running, told in five cards, each answering one question:
//   How much am I running?          weekly distance and how many runs
//   Is my aerobic engine improving? distance covered per heartbeat
//   How hard are my runs?           time in easy, moderate and hard heart-rate zones
//   Where is my 5 km?               best effort, plus an estimate from recent runs
//   What did I do lately?           the last few runs, tap for the whole session
// All of it is descriptive: what happened, from synced sessions.

function mmss(secs: number): string {
  const s = Math.round(secs);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`;
}

function movingSecs(a: Activity): number | null {
  return a.raw_json?.moving_time ?? (a.duration_mins ? a.duration_mins * 60 : null);
}

/** Seconds per km. */
function pace(a: Activity): number | null {
  const t = movingSecs(a);
  return t && a.distance_km ? t / a.distance_km : null;
}

/** Metres covered per heartbeat, using hill-adjusted speed when intervals.icu has it. */
function metresPerBeat(a: Activity): number | null {
  const hr = a.avg_hr ?? a.raw_json?.average_heartrate ?? null;
  const speed = a.raw_json?.gap ?? a.raw_json?.average_speed ?? (pace(a) ? 1000 / (pace(a) as number) : null);
  if (!hr || !speed || (a.distance_km ?? 0) < 2) return null;
  return (speed * 60) / hr;
}

/** Steps per minute; Garmin and Strava report strides (one foot), so double those. */
function cadence(a: Activity): number | null {
  const c = a.raw_json?.average_cadence;
  if (!c) return null;
  return Math.round(c < 120 ? c * 2 : c);
}

/** Riegel's endurance formula: T2 = T1 × (D2 / D1)^1.06. */
function riegel(secs: number, km: number, toKm: number): number {
  return secs * Math.pow(toKm / km, 1.06);
}

export default function Running({ dates, runTimes }: { dates: string[]; runTimes: RunTimeEntry[] }) {
  const { data = [], isLoading } = useActivitiesForDateRange(dates[0], todayStr());
  const [open, setOpen] = useState<Activity | null>(null);
  const runs = data
    .filter((a) => a.type === 'run' && !a.is_planned && (a.distance_km ?? 0) > 0)
    .sort((a, b) => a.date.localeCompare(b.date));

  if (isLoading) return <Skeleton className="h-56" />;

  return (
    <Section id="running" title="Running" blurb="From the runs your watch synced. What happened, not a score.">
      {runs.length === 0 ? (
        <p className="pebble p-5 text-sm text-ink-soft">No runs synced in this range yet.</p>
      ) : (
        <>
          <Volume dates={dates} runs={runs} />
          <Efficiency runs={runs} />
          <Intensity runs={runs} />
        </>
      )}
      <FiveK runs={runs} efforts={runTimes.filter((r) => r.date >= dates[0])} />
      {runs.length > 0 && <Recent runs={runs} onOpen={setOpen} />}
      <DetailSheets meal={null} activity={open} onClose={() => setOpen(null)} />
    </Section>
  );
}

function Volume({ dates, runs }: { dates: string[]; runs: Activity[] }) {
  const weeks: string[] = [];
  for (const d of dates) {
    const w = weekOf(d)[0];
    if (!weeks.includes(w)) weeks.push(w);
  }
  const km = new Map<string, number>();
  const count = new Map<string, number>();
  for (const r of runs) {
    const w = weekOf(r.date)[0];
    km.set(w, (km.get(w) ?? 0) + (r.distance_km ?? 0));
    count.set(w, (count.get(w) ?? 0) + 1);
  }
  const points: Point[] = weeks.map((w) => ({ date: w, value: km.get(w) ?? 0 }));
  const total = runs.reduce((s, r) => s + (r.distance_km ?? 0), 0);
  const longest = runs.reduce((m, r) => Math.max(m, r.distance_km ?? 0), 0);
  const perWeek = total / Math.max(1, weeks.length);
  return (
    <Metric title="Distance" value={perWeek.toFixed(1)} unit="km / week" usual={`average over ${weeks.length} weeks`}>
      <Bars data={points} hue="effort" format={(v) => `${v.toFixed(1)} km · week of`} label="Running distance by week" height={72} />
      <div className="mt-4 grid grid-cols-3 gap-2 text-center">
        <Mini label="runs" value={String(runs.length)} />
        <Mini label="total km" value={total.toFixed(1)} />
        <Mini label="longest km" value={longest.toFixed(1)} />
      </div>
    </Metric>
  );
}

function Efficiency({ runs }: { runs: Activity[] }) {
  const pts = runs.map((r) => ({ date: r.date, value: metresPerBeat(r) })).filter((p) => p.value != null) as { date: string; value: number }[];
  if (pts.length < 2) return null;
  const last = pts[pts.length - 1].value;
  const mean = pts.reduce((s, p) => s + p.value, 0) / pts.length;
  return (
    <Metric
      title="Distance per heartbeat"
      value={last.toFixed(2)}
      unit="m / beat"
      usual={`last run · ${mean.toFixed(2)} on average across ${pts.length} runs`}
      source={<Provenance kind="wearable" glyphOnly detail="Pace and heart rate from Garmin via intervals.icu" />}
    >
      <Trace data={pts} hue="effort" band={pts.length >= 5} format={(v) => `${v.toFixed(2)} m/beat`} label="Metres covered per heartbeat, run by run" height={80} />
      <p className="mt-3 text-[11px] leading-relaxed text-ink-faint">
        How far each heartbeat carries you, using hill-adjusted pace where available. It tends to rise as aerobic fitness builds. Heat,
        tiredness and interval sessions pull a single run down, so watch the run of dots, not one.
      </p>
    </Metric>
  );
}

const MIX = [
  { key: 'easy', label: 'Easy', zones: 'Z1–2', cls: 'bg-rest' },
  { key: 'moderate', label: 'Moderate', zones: 'Z3', cls: 'bg-fuel' },
  { key: 'hard', label: 'Hard', zones: 'Z4+', cls: 'bg-effort' },
] as const;

function Intensity({ runs }: { runs: Activity[] }) {
  const mins = { easy: 0, moderate: 0, hard: 0 };
  let counted = 0;
  for (const r of runs) {
    const z = r.raw_json?.icu_hr_zone_times;
    if (!z || z.length === 0) continue;
    counted++;
    z.forEach((secs, i) => {
      const k = i <= 1 ? 'easy' : i === 2 ? 'moderate' : 'hard';
      mins[k] += secs / 60;
    });
  }
  const total = mins.easy + mins.moderate + mins.hard;
  if (!counted || total < 1) return null;
  const pct = (k: keyof typeof mins) => Math.round((mins[k] / total) * 100);
  return (
    <Metric title="How hard" value={`${pct('easy')}%`} unit="easy" usual={`of ${Math.round(total)} running minutes, across ${counted} runs`}>
      <div className="flex h-3 overflow-hidden rounded-full bg-ink/[.07]" aria-hidden="true">
        {MIX.map((m, i) => (
          <span
            key={m.key}
            className={`h-full origin-left animate-grow-x ${m.cls}`}
            style={{ width: `${(mins[m.key] / total) * 100}%`, animationDelay: `${i * 120}ms` }}
          />
        ))}
      </div>
      <ul className="mt-3 grid grid-cols-3 gap-2 text-sm">
        {MIX.map((m) => (
          <li key={m.key}>
            <span className="flex items-center gap-1.5 font-semibold">
              <span className={`h-2 w-2 rounded-full ${m.cls}`} />
              {m.label}
            </span>
            <span className="num text-xs text-ink-faint">
              {pct(m.key)}% · {Math.round(mins[m.key])} min · {m.zones}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-[11px] leading-relaxed text-ink-faint">
        Time in your intervals.icu heart-rate zones. Many endurance plans keep most running easy and a little hard; the right mix is
        a training decision, not a score.
      </p>
    </Metric>
  );
}

function FiveK({ runs, efforts }: { runs: Activity[]; efforts: RunTimeEntry[] }) {
  const best = efforts.length ? efforts.reduce((a, b) => (b.elapsed_secs < a.elapsed_secs ? b : a)) : null;
  const latest = efforts.length ? efforts[efforts.length - 1] : null;
  // The run of 3–10 km whose pace projects to the quickest 5 km.
  const candidates = runs
    .filter((r) => (r.distance_km ?? 0) >= 3 && (r.distance_km ?? 0) <= 10 && movingSecs(r))
    .map((r) => ({ r, est: riegel(movingSecs(r) as number, r.distance_km as number, 5) }));
  const top = candidates.length ? candidates.reduce((a, b) => (b.est < a.est ? b : a)) : null;
  if (!best && !top) return null;
  const day = (d: string) => parseDate(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

  return (
    <Metric
      title="5 km"
      value={best ? mmss(best.elapsed_secs) : top ? `~${mmss(top.est)}` : null}
      usual={best ? `best 5 km effort in this range, ${day(best.date)}` : 'estimate: no full 5 km effort in this range yet'}
    >
      <div className="grid grid-cols-3 gap-2 text-center">
        <Mini label="best effort" value={best ? mmss(best.elapsed_secs) : '—'} />
        <Mini label="latest effort" value={latest ? mmss(latest.elapsed_secs) : '—'} />
        <Mini label="estimate" value={top ? `~${mmss(top.est)}` : '—'} />
      </div>
      {efforts.length > 1 && (
        <div className="mt-4">
          <Trace data={efforts.map((e) => ({ date: e.date, value: e.elapsed_secs }))} hue="effort" band={false} format={mmss} label="5 km efforts" height={70} />
        </div>
      )}
      {top && (
        <p className="mt-3 text-[11px] leading-relaxed text-ink-faint">
          The estimate scales your quickest run of 3–10 km in this range ({top.r.distance_km} km on {day(top.r.date)}, {mmss(pace(top.r) ?? 0)}/km) to
          5 km with Riegel's formula. It assumes you could hold the effort, so treat it as a rough guide. Efforts come from the fastest 5 km inside any run.
        </p>
      )}
    </Metric>
  );
}

function Recent({ runs, onOpen }: { runs: Activity[]; onOpen: (a: Activity) => void }) {
  const [all, setAll] = useState(false);
  const list = [...runs].reverse();
  const shown = all ? list : list.slice(0, 5);
  return (
    <div className="pebble p-5">
      <p className="mb-1 text-sm font-semibold text-ink-soft">Recent runs</p>
      <ul className="divide-y hairline">
        {shown.map((r) => {
          const p = pace(r);
          const c = cadence(r);
          return (
            <li key={r.id}>
              <button className="press flex w-full items-center gap-3 py-3 text-left" onClick={() => onOpen(r)}>
                <span className="w-20 shrink-0">
                  <span className="block text-sm font-semibold">{parseDate(r.date).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}</span>
                  <span className="num block text-xs text-ink-faint">{r.distance_km?.toFixed(1)} km</span>
                </span>
                <span className="num min-w-0 flex-1">
                  <span className="block text-sm">{p ? `${mmss(p)} /km` : '—'}</span>
                  <span className="block truncate text-xs text-ink-faint">
                    {[r.avg_hr ? `${r.avg_hr} bpm` : null, c ? `${c} steps/min` : null].filter(Boolean).join(' · ')}
                  </span>
                </span>
                <Icon name="chevron" className="h-4 w-4 shrink-0 text-ink-ghost" />
              </button>
            </li>
          );
        })}
      </ul>
      {list.length > 5 && (
        <button className="mt-1 text-sm font-semibold text-sun" onClick={() => setAll((a) => !a)}>
          {all ? 'Show fewer' : `All ${list.length} runs in this range`}
        </button>
      )}
    </div>
  );
}
