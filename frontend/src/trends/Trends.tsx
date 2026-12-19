import { useMemo, useState } from 'react';
import { PageHeader } from '../shell/Shell.tsx';
import { useLog } from '../shell/LogSheets.tsx';
import { Trace, Bars, type Point } from '../ui/Trace.tsx';
import { Metric, Mini, Section } from './parts.tsx';
import Running from './Running.tsx';
import { Segmented, Skeleton } from '../ui/controls.tsx';
import Provenance, { formatWhen } from '../ui/Provenance.tsx';
import { useProgress, type BodyWeightEntry, type ExerciseHistory } from '../hooks/useProgress.ts';
import { useUndoDelete } from '../ui/UndoToast.tsx';
import { Icon } from '../ui/icons.tsx';
import { useTrainingLoad } from '../hooks/useTrainingLoad.ts';
import { useReadinessSeries } from '../hooks/useReadiness.ts';
import { useCorrelations, type CorrelationResult } from '../hooks/useCorrelations.ts';
import { useWeeklyNote } from '../hooks/useToday.ts';
import { useHydrationForDateRange } from '../hooks/useHydration.ts';
import { useMealsForDateRange } from '../hooks/useMealsForDate.ts';
import { useWaterTarget } from '../lib/targets.ts';
import { addDays, dayLabel, parseDate, todayStr } from '../lib/dates.ts';

type Range = 14 | 28 | 84 | 182;
const RANGES: { value: Range; label: string }[] = [
  { value: 14, label: '2w' },
  { value: 28, label: '4w' },
  { value: 84, label: '12w' },
  { value: 182, label: '6m' },
];

const SECTIONS = [
  { id: 'recovery', label: 'Recovery' },
  { id: 'training', label: 'Training' },
  { id: 'running', label: 'Running' },
  { id: 'body', label: 'Body' },
  { id: 'intake', label: 'Intake' },
  { id: 'patterns', label: 'Patterns' },
];

function days(range: number): string[] {
  const end = todayStr();
  return Array.from({ length: range }, (_, i) => addDays(end, i - range + 1));
}

function series<T extends { date: string }>(dates: string[], rows: T[], get: (r: T) => number | null | undefined): Point[] {
  const by = new Map(rows.map((r) => [r.date, get(r)]));
  return dates.map((date) => ({ date, value: by.get(date) ?? null }));
}

function latest(points: Point[]): number | null {
  for (let i = points.length - 1; i >= 0; i--) if (points[i].value != null) return points[i].value;
  return null;
}
function average(points: Point[]): number | null {
  const v = points.map((p) => p.value).filter((x): x is number => x != null);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
}

const hm = (mins: number) => `${Math.floor(mins / 60)}h${String(Math.round(mins % 60)).padStart(2, '0')}`;

export default function Trends() {
  const [range, setRange] = useState<Range>(28);
  const dates = useMemo(() => days(range), [range]);
  const { data, isLoading, isError } = useProgress();

  return (
    <div className="stagger">
      <PageHeader eyebrow="Patterns, not verdicts" title="Trends" />
      <div className="sticky top-0 z-20 -mx-5 mb-5 bg-sky/85 px-5 pb-3 pt-2 backdrop-blur-xl">
        <Segmented label="Range" value={range} onChange={setRange} options={RANGES} />
        <nav className="scrollbar-none -mx-5 mt-3 flex gap-2 overflow-x-auto px-5" aria-label="Sections">
          {SECTIONS.map((s) => (
            <a
              key={s.id}
              href={`#${s.id}`}
              onClick={(e) => {
                e.preventDefault();
                document.getElementById(s.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
              className="press shrink-0 rounded-full bg-cloud px-3.5 py-1.5 text-xs font-semibold text-ink-soft shadow-lift"
            >
              {s.label}
            </a>
          ))}
        </nav>
      </div>

      <WeeklyReadout />

      {isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-56" />
          <Skeleton className="h-56" />
        </div>
      ) : isError || !data ? (
        <p className="pebble p-6 text-center text-sm text-ink-soft">Couldn't load your history. Try again in a moment.</p>
      ) : (
        <div className="space-y-10">
          <Recovery dates={dates} range={range} wellness={data.wellness} />
          <Training dates={dates} exercises={data.exerciseHistory} volume={data.weeklyVolume} />
          <Running dates={dates} runTimes={data.runTimes} />
          <Body dates={dates} weights={data.bodyWeight} />
          <Intake dates={dates} />
          <Patterns />
        </div>
      )}
    </div>
  );
}

const wearable = <Provenance kind="wearable" glyphOnly detail="Garmin via intervals.icu" />;

function WeeklyReadout() {
  const { data: note } = useWeeklyNote();
  const [open, setOpen] = useState(false);
  if (!note) return null;
  return (
    <section className="pebble relative mb-8 overflow-hidden p-5">
      <div className="absolute -left-8 -bottom-10 h-28 w-28 rounded-full bg-rest/10" aria-hidden="true" />
      <div className="relative">
        <div className="mb-2 flex items-center justify-between">
          <p className="eyebrow">This week, from Claude</p>
          <Provenance kind="claude" label={formatWhen(note.generated_at)} />
        </div>
        <p className={`whitespace-pre-wrap font-display text-[1.1rem] leading-snug ${open ? '' : 'line-clamp-3'}`}>{note.content}</p>
        <button className="mt-2 text-sm font-semibold text-sun" onClick={() => setOpen((o) => !o)}>
          {open ? 'Less' : 'Read the readout'}
        </button>
      </div>
    </section>
  );
}

function Recovery({ dates, range, wellness }: { dates: string[]; range: number; wellness: { date: string; sleep_duration_mins: number | null; sleep_score: number | null; resting_hr: number | null; hrv: number | null; vo2_max: number | null; steps: number | null }[] }) {
  const capped = range > 84 ? dates.slice(-84) : dates;
  const { data: readiness } = useReadinessSeries(capped[0], capped[capped.length - 1]);
  const ready = series(capped, readiness ?? [], (r) => r.score);
  const sleep = series(dates, wellness, (w) => w.sleep_duration_mins);
  const hrv = series(dates, wellness, (w) => w.hrv);
  const rhr = series(dates, wellness, (w) => w.resting_hr);
  const steps = series(dates, wellness, (w) => w.steps);
  const vo2 = series(dates, wellness, (w) => w.vo2_max);

  const usual = (p: Point[], f: (v: number) => string) => {
    const a = average(p);
    return a != null ? `averaging ${f(a)} over this range` : null;
  };

  return (
    <Section id="recovery" title="Recovery" blurb="Sleep and heart signals from your watch. The shaded band is your usual range for this period.">
      <Metric title="Readiness" value={latest(ready)?.toFixed(0) ?? null} usual={range > 84 ? 'showing the last 12 weeks' : usual(ready, (v) => v.toFixed(0))} source={wearable}>
        <Trace data={ready} hue="sun" format={(v) => v.toFixed(0)} label="Readiness score by day" height={110} />
      </Metric>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Metric title="Sleep" value={latest(sleep) != null ? hm(latest(sleep)!) : null} usual={usual(sleep, hm)} source={wearable}>
          <Trace data={sleep} hue="rest" format={hm} label="Sleep duration by night" />
        </Metric>
        <Metric title="HRV" value={latest(hrv)?.toFixed(0) ?? null} unit="ms" usual={usual(hrv, (v) => `${v.toFixed(0)} ms`)} source={wearable}>
          <Trace data={hrv} hue="rest" format={(v) => `${v.toFixed(0)} ms`} label="Heart rate variability by day" />
        </Metric>
        <Metric title="Resting heart rate" value={latest(rhr)?.toFixed(0) ?? null} unit="bpm" usual={usual(rhr, (v) => `${v.toFixed(0)} bpm`)} source={wearable}>
          <Trace data={rhr} hue="effort" format={(v) => `${v.toFixed(0)} bpm`} label="Resting heart rate by day" />
        </Metric>
        <Metric title="Steps" value={latest(steps)?.toLocaleString() ?? null} usual={usual(steps, (v) => Math.round(v).toLocaleString())} source={wearable}>
          <Bars data={steps} hue="ink" format={(v) => Math.round(v).toLocaleString()} label="Steps by day" />
        </Metric>
      </div>
      {vo2.some((p) => p.value != null) && (
        <Metric title="VO2 max" value={latest(vo2)?.toFixed(1) ?? null} usual={usual(vo2, (v) => v.toFixed(1))} source={wearable}>
          <Trace data={vo2} hue="effort" band={false} format={(v) => v.toFixed(1)} label="VO2 max estimate" height={70} />
        </Metric>
      )}
    </Section>
  );
}

const ACWR_WORD: Record<string, string> = {
  undertrained: 'below your recent base',
  optimal: 'in line with your recent base',
  caution: 'above your recent base',
  high_risk: 'well above your recent base',
};

function Training({
  dates,
  exercises,
  volume,
}: {
  dates: string[];
  exercises: ExerciseHistory[];
  volume: { muscle_group: string; volume: number; sets: number }[];
}) {
  const { data: load } = useTrainingLoad();
  const loadSeries = load ? series(dates.slice(-Math.min(dates.length, load.daily_loads.length)), load.daily_loads, (d) => d.load) : [];
  const maxVol = Math.max(1, ...volume.map((v) => v.volume));

  return (
    <Section id="training" title="Training" blurb="What you did, from synced sessions and the lifts you ticked off.">
      {load && (
        <Metric
          title="Daily load"
          value={load.acwr != null ? load.acwr.toFixed(2) : null}
          unit="ACWR"
          usual={
            load.confidence === 'low'
              ? `only ${load.chronic_days_available} days of history so far, so treat the ratio loosely`
              : load.band
              ? `this week's load is ${ACWR_WORD[load.band]}`
              : null
          }
        >
          {loadSeries.length > 0 && <Bars data={loadSeries} hue="effort" format={(v) => `${Math.round(v)} load`} label="Training load by day" />}
          <div className="mt-4 grid grid-cols-3 gap-2 text-center">
            <Mini label="7-day load" value={Math.round(load.acute_7d).toLocaleString()} />
            <Mini label="28-day weekly" value={Math.round(load.chronic_28d_weekly).toLocaleString()} />
            <Mini label="next 7 days" value={load.projected.acwr_next_7d != null ? load.projected.acwr_next_7d.toFixed(2) : '—'} />
          </div>
          <p className="mt-3 text-[11px] leading-relaxed text-ink-faint">
            ACWR compares the last 7 days with your 28-day average. 0.8–1.3 is a commonly cited reference range; how you respond is individual. Daily load only covers the last {load.daily_loads.length} days.
          </p>
        </Metric>
      )}

      {volume.length > 0 && (
        <Metric title="This week's volume" value={null}>
          <ul className="space-y-2.5">
            {volume.map((v) => (
              <li key={v.muscle_group} className="grid grid-cols-[5.5rem_1fr_auto] items-center gap-3 text-sm">
                <span className="truncate text-ink-soft">{v.muscle_group}</span>
                <span className="h-2.5 overflow-hidden rounded-full bg-ink/[.07]">
                  <span className="block h-full origin-left rounded-full bg-effort/80 animate-grow-x" style={{ width: `${(v.volume / maxVol) * 100}%` }} />
                </span>
                <span className="num text-xs text-ink-faint">{v.volume > 0 ? `${v.volume.toLocaleString()} kg` : `${v.sets} sets`}</span>
              </li>
            ))}
          </ul>
        </Metric>
      )}

      {exercises.length > 0 && (
        <div className="pebble p-5">
          <p className="mb-3 text-sm font-semibold text-ink-soft">Lifts · last 90 days</p>
          <ul className="divide-y hairline">
            {exercises.map((ex) => (
              <li key={ex.name} className="flex items-center gap-4 py-3">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{ex.name}</span>
                  <span className="num text-xs text-ink-faint">best {ex.pr_kg} kg</span>
                </span>
                <Spark values={ex.history.map((h) => h.weight_kg)} />
                <span className="num w-16 text-right font-display text-lg font-semibold">{ex.history[ex.history.length - 1]?.weight_kg ?? '—'}<span className="text-xs text-ink-faint"> kg</span></span>
              </li>
            ))}
          </ul>
        </div>
      )}

    </Section>
  );
}

function Spark({ values }: { values: number[] }) {
  if (values.length < 2) return <span className="w-20" />;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * 80},${22 - ((v - min) / (max - min || 1)) * 20}`).join(' ');
  return (
    <svg viewBox="0 0 80 24" className="h-6 w-20 text-effort" aria-hidden="true">
      <polyline points={pts} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * A daily series from occasional readings: real readings on their own days,
 * straight lines between them, nothing before the first or after the last.
 * `estimated[i]` says which days were filled in.
 */
function interpolate<T extends { date: string }>(
  dates: string[],
  rows: T[],
  get: (r: T) => number | null | undefined,
): { points: Point[]; estimated: boolean[] } {
  const real = rows
    .filter((r) => get(r) != null)
    .map((r) => ({ t: parseDate(r.date).getTime(), date: r.date, v: get(r) as number }))
    .sort((a, b) => a.t - b.t);
  const byDate = new Map(real.map((r) => [r.date, r.v]));
  const estimated: boolean[] = [];
  const points = dates.map((date) => {
    const exact = byDate.get(date);
    if (exact != null) {
      estimated.push(false);
      return { date, value: exact };
    }
    estimated.push(true);
    const t = parseDate(date).getTime();
    const after = real.findIndex((r) => r.t > t);
    if (after <= 0) return { date, value: null };
    const a = real[after - 1];
    const b = real[after];
    return { date, value: a.v + ((b.v - a.v) * (t - a.t)) / (b.t - a.t) };
  });
  return { points, estimated };
}

function Body({ dates, weights }: { dates: string[]; weights: BodyWeightEntry[] }) {
  const { open } = useLog();
  const { isPendingDelete } = useUndoDelete();
  const [all, setAll] = useState(false);
  const logs = weights.filter((l) => !isPendingDelete(`weigh-in-${l.date}`));
  const w = interpolate(dates, logs, (r) => r.weight_kg);
  const bf = interpolate(dates, logs, (r) => r.body_fat_pct);
  const mm = interpolate(dates, logs, (r) => r.muscle_mass_kg);
  const inRange = logs.filter((l) => l.date >= dates[0]);
  const lastReal = (rows: BodyWeightEntry[], get: (r: BodyWeightEntry) => number | null) =>
    [...rows].reverse().find((r) => get(r) != null) ?? null;

  const change = (p: Point[]) => {
    const vals = p.filter((x) => x.value != null);
    if (vals.length < 2) return null;
    const d = (vals[vals.length - 1].value as number) - (vals[0].value as number);
    return `${d >= 0 ? '+' : '−'}${Math.abs(d).toFixed(1)}`;
  };
  const lw = lastReal(logs, (r) => r.weight_kg);
  const lf = lastReal(logs, (r) => r.body_fat_pct);
  const lm = lastReal(logs, (r) => r.muscle_mass_kg);
  const since = (r: BodyWeightEntry | null) => (r ? `last weighed ${dayLabel(r.date).toLowerCase()}` : null);
  const list = [...logs].reverse();
  const shown = all ? list : list.slice(0, 5);

  return (
    <Section id="body" title="Body" blurb="Weigh-ins, from your scale or logged by hand. Lines join the days you weighed in.">
      <Metric
        title="Weight"
        value={lw ? lw.weight_kg.toFixed(1) : null}
        unit="kg"
        usual={[change(w.points) && `${change(w.points)} kg across this range`, since(lw)].filter(Boolean).join(' · ') || null}
        source={
          <button onClick={() => open('weight')} className="press rounded-full bg-mist px-3 py-1.5 text-xs font-semibold">
            Weigh in
          </button>
        }
      >
        <Trace data={w.points} estimated={w.estimated} readingName="weigh-ins" hue="rest" band={false} format={(v) => `${v.toFixed(1)} kg`} label="Body weight" />
      </Metric>
      {bf.points.some((p) => p.value != null) && (
        <Metric
          title="Body fat"
          value={lf?.body_fat_pct?.toFixed(1) ?? null}
          unit="%"
          usual={change(bf.points) ? `${change(bf.points)} points across this range` : null}
        >
          <Trace data={bf.points} estimated={bf.estimated} readingName="weigh-ins" hue="rest" band={false} format={(v) => `${v.toFixed(1)}%`} label="Body fat percentage" height={80} />
        </Metric>
      )}
      {mm.points.some((p) => p.value != null) && (
        <Metric
          title="Muscle mass"
          value={lm?.muscle_mass_kg?.toFixed(1) ?? null}
          unit="kg"
          usual={change(mm.points) ? `${change(mm.points)} kg across this range` : null}
        >
          <Trace data={mm.points} estimated={mm.estimated} readingName="weigh-ins" hue="rest" band={false} format={(v) => `${v.toFixed(1)} kg`} label="Muscle mass" height={80} />
        </Metric>
      )}
      <p className="px-1 text-[11px] leading-relaxed text-ink-faint">
        Scales estimate body fat and muscle from a small current, which shifts with hydration and time of day. Read the direction over weeks rather than any single reading.
      </p>

      {list.length > 0 && (
        <div className="pebble p-5">
          <div className="mb-1 flex items-baseline justify-between">
            <p className="text-sm font-semibold text-ink-soft">Weigh-ins</p>
            <p className="text-[11px] text-ink-faint">{inRange.length} in this range · tap one to change it</p>
          </div>
          <ul className="divide-y hairline">
            {shown.map((l) => (
              <li key={l.date}>
                <button className="press flex w-full items-center gap-3 py-3 text-left" onClick={() => open('weight', l.date)}>
                  <span className="w-24 shrink-0 text-sm font-semibold">{parseDate(l.date).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}</span>
                  <span className="num min-w-0 flex-1">
                    <span className="block text-sm">{l.weight_kg.toFixed(1)} kg</span>
                    {(l.body_fat_pct != null || l.muscle_mass_kg != null) && (
                      <span className="block truncate text-xs text-ink-faint">
                        {[
                          l.body_fat_pct != null ? `${l.body_fat_pct.toFixed(1)}% fat` : null,
                          l.muscle_mass_kg != null ? `${l.muscle_mass_kg.toFixed(1)} kg muscle` : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    )}
                  </span>
                  <Provenance
                    kind={l.source === 'garmin' ? 'wearable' : 'manual'}
                    glyphOnly
                    detail={l.source === 'garmin' ? 'From your scale via Garmin' : 'Logged or edited by hand'}
                  />
                  <Icon name="chevron" className="h-4 w-4 shrink-0 text-ink-ghost" />
                </button>
              </li>
            ))}
          </ul>
          {list.length > 5 && (
            <button className="mt-1 text-sm font-semibold text-sun" onClick={() => setAll((a) => !a)}>
              {all ? 'Show fewer' : `All ${list.length} weigh-ins`}
            </button>
          )}
        </div>
      )}
    </Section>
  );
}

function Intake({ dates }: { dates: string[] }) {
  const from = dates[0];
  const to = dates[dates.length - 1];
  const { data: water = [] } = useHydrationForDateRange(from, to);
  const { data: meals = [] } = useMealsForDateRange(from, to);
  const target = useWaterTarget();

  const waterByDay = new Map<string, number>();
  water.forEach((l) => waterByDay.set(l.date, (waterByDay.get(l.date) ?? 0) + l.amount_ml));
  const kcalByDay = new Map<string, number>();
  meals.filter((m) => m.completion).forEach((m) => kcalByDay.set(m.date, (kcalByDay.get(m.date) ?? 0) + (m.kcal ?? 0)));
  const proteinByDay = new Map<string, number>();
  meals.filter((m) => m.completion).forEach((m) => proteinByDay.set(m.date, (proteinByDay.get(m.date) ?? 0) + (m.protein_g ?? 0)));

  const wp: Point[] = dates.map((d) => ({ date: d, value: waterByDay.get(d) ?? null }));
  const kp: Point[] = dates.map((d) => ({ date: d, value: kcalByDay.get(d) ?? null }));
  const pp: Point[] = dates.map((d) => ({ date: d, value: proteinByDay.get(d) ?? null }));
  const avg = (p: Point[]) => average(p);

  return (
    <Section id="intake" title="Intake" blurb="Only what you logged. Days without a log are gaps, not zeros.">
      <Metric title="Water" value={avg(wp) != null ? (avg(wp)! / 1000).toFixed(1) : null} unit="L / day" usual={`average on logged days · target ${(target / 1000).toFixed(1)} L`}>
        <Bars data={wp} hue="water" format={(v) => `${(v / 1000).toFixed(2)} L`} reference={{ value: target, label: 'target' }} label="Water by day" />
      </Metric>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Metric title="Energy eaten" value={avg(kp) != null ? Math.round(avg(kp)!).toLocaleString() : null} unit="kcal / day" usual="average on logged days">
          <Bars data={kp} hue="fuel" format={(v) => `${Math.round(v).toLocaleString()} kcal`} label="Calories eaten by day" />
        </Metric>
        <Metric title="Protein" value={avg(pp) != null ? Math.round(avg(pp)!).toString() : null} unit="g / day" usual="average on logged days">
          <Bars data={pp} hue="fuel" format={(v) => `${Math.round(v)} g`} label="Protein eaten by day" />
        </Metric>
      </div>
    </Section>
  );
}

function Patterns() {
  const { data, isLoading } = useCorrelations();
  const [showWeak, setShowWeak] = useState(false);
  return (
    <Section id="patterns" title="Patterns" blurb="Pairs of signals that have moved together in your data. Associations, not causes.">
      {isLoading ? (
        <Skeleton className="h-32" />
      ) : !data || data.length === 0 ? (
        <p className="pebble p-5 text-sm text-ink-soft">Patterns need a few weeks of logged days before anything can be tested.</p>
      ) : (
        <>
          {data.filter((c) => c.significant).length === 0 && (
            <p className="pebble p-5 text-sm text-ink-soft">Nothing stands out yet. That's a fine answer: it fills in as you log more days.</p>
          )}
          {data
            .filter((c) => c.significant)
            .map((c) => (
              <PatternCard key={`${c.x}-${c.y}-${c.lag_days}`} c={c} />
            ))}
          {data.some((c) => !c.significant) && (
            <div className="px-1">
              <button className="text-sm font-semibold text-ink-soft" onClick={() => setShowWeak((s) => !s)} aria-expanded={showWeak}>
                {showWeak ? 'Hide' : 'Show'} {data.filter((c) => !c.significant).length} pairs without enough evidence
              </button>
              {showWeak && (
                <ul className="mt-2 space-y-1 text-xs text-ink-faint animate-appear">
                  {data
                    .filter((c) => !c.significant)
                    .map((c) => (
                      <li key={`${c.x}-${c.y}-${c.lag_days}`}>
                        {c.label}: {c.reason ?? 'not enough data yet'}
                      </li>
                    ))}
                </ul>
              )}
            </div>
          )}
        </>
      )}
    </Section>
  );
}

function PatternCard({ c }: { c: CorrelationResult }) {
  const r = c.r ?? 0;
  return (
    <div className="pebble p-5">
      <p className="font-display text-lg font-semibold leading-snug">{c.label}</p>
      <div className="mt-3 flex items-center gap-3">
        <div className="relative h-2 flex-1 rounded-full bg-ink/[.07]" aria-hidden="true">
          <span className="absolute left-1/2 top-0 h-full w-px bg-ink/25" />
          <span
            className={`absolute top-0 h-full rounded-full bg-rest animate-grow-x ${r >= 0 ? 'origin-left' : 'origin-right'}`}
            style={r >= 0 ? { left: '50%', width: `${r * 50}%` } : { right: '50%', width: `${-r * 50}%` }}
          />
        </div>
        <span className="num text-xs font-semibold text-ink-soft">r = {r.toFixed(2)}</span>
      </div>
      <p className="num mt-2 text-xs text-ink-faint">
        {c.n} days{c.lag_days ? ` · next-day effect (${c.lag_days}d lag)` : ''}
        {c.p_adjusted != null ? ` · adjusted p ${c.p_adjusted < 0.001 ? '< 0.001' : c.p_adjusted.toFixed(3)}` : ''}
      </p>
    </div>
  );
}
