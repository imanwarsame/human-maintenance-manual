import { useState } from 'react';
import { useReadiness, type ReadinessComponent } from '../hooks/useReadiness.ts';
import { Deviation } from '../ui/Trace.tsx';
import { Skeleton } from '../ui/controls.tsx';
import { Count } from '../lib/motion.tsx';
import Provenance from '../ui/Provenance.tsx';

// How you woke up, read against yourself. Each signal is a dot on a track:
// the shaded band is your usual range (your 28-day mean ± 1 SD) and right is
// always "more recovered". Inside the band the dot stays neutral: that's just
// you, normal. Outside it, it takes a muted sage (better than usual) or clay
// (worse than usual), never anything louder.

const BAND_WORD = { low: 'Low', moderate: 'Moderate', good: 'Good', prime: 'High' } as const;

function fmt(c: ReadinessComponent, v: number): string {
  if (c.metric === 'sleep_duration_mins') {
    const m = Math.round(v);
    return `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`;
  }
  if (c.metric === 'acwr') return v.toFixed(2);
  return Number.isInteger(v) ? String(v) : v.toFixed(1);
}

function spread(c: ReadinessComponent): number | null {
  if (c.baseline_sd != null && c.baseline_sd > 0) return c.baseline_sd;
  // Older servers only send z, which is zeroed near normal; recover what we can.
  if (c.baseline_mean == null || c.z == null || c.z === 0) return null;
  const sd = Math.abs((c.value - c.baseline_mean) / c.z);
  return Number.isFinite(sd) && sd > 0 ? sd : null;
}

type Tone = 'better' | 'worse' | null;

function toneOf(c: ReadinessComponent, sd: number | null): Tone {
  // Training load: only a spike above 1.3 counts against you; a low ratio
  // means fresh, not unready.
  if (c.metric === 'acwr') return c.value > 1.3 ? 'worse' : null;
  if (sd == null || c.baseline_mean == null) return null;
  let d = (c.value - c.baseline_mean) / sd;
  if (c.metric === 'resting_hr') d = -d; // lower is more recovered
  if (Math.abs(d) <= 1) return null;
  return d > 0 ? 'better' : 'worse';
}

const TONE_TEXT = { better: 'text-better', worse: 'text-worse' } as const;

export default function Condition() {
  const { data, isLoading } = useReadiness();
  const [open, setOpen] = useState(false);
  if (isLoading) return <Skeleton className="h-40" />;
  if (!data || data.score == null || !data.band) {
    return (
      <section className="pebble p-5">
        <p className="eyebrow">How you woke up</p>
        <p className="mt-2 text-sm text-ink-soft">
          Readiness appears once a couple of weeks of sleep and heart-rate data have synced from intervals.icu.
        </p>
      </section>
    );
  }

  const comps = data.components;
  // Lead with whatever is furthest from normal; the rest wait behind "All signals".
  const ranked = [...comps].sort((a, b) => Math.abs(b.z ?? 0) - Math.abs(a.z ?? 0));
  const shown = open ? comps : ranked.slice(0, 2);
  const low = data.confidence === 'low';

  return (
    <section className="pebble p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="eyebrow">How you woke up</p>
          <p className="mt-1 font-display text-5xl font-semibold leading-none num">
            <Count value={data.score} duration={1200} delay={200} />
            <span className="ml-2 align-middle text-base font-medium text-ink-soft">{BAND_WORD[data.band]} readiness</span>
          </p>
        </div>
        <Provenance kind="wearable" glyphOnly detail="From Garmin wellness data via intervals.icu" />
      </div>
      {low ? (
        <p className="mt-2 text-sm text-ink-faint">Still learning your normal, so read this one loosely.</p>
      ) : data.drivers.length > 0 ? (
        <p className="mt-2 text-sm text-ink-soft">{data.drivers.join(' · ')}</p>
      ) : null}
      {data.incident_reason && <p className="mt-1 text-sm text-ink-faint">Adjusted for {data.incident_reason}.</p>}

      {comps.length > 0 && (
        <ul className="mt-5 space-y-4">
          {shown.map((c) => {
            const sd = spread(c);
            const invert = c.metric === 'resting_hr';
            const tone = toneOf(c, sd);
            return (
              <li key={c.metric} className="animate-rise">
                <div className="mb-1.5 flex items-baseline justify-between text-sm">
                  <span className="font-medium">{c.label}</span>
                  <span className="num text-ink-soft">
                    <span className={`font-semibold ${tone ? TONE_TEXT[tone] : 'text-ink'}`}>{fmt(c, c.value)}</span>
                    {c.baseline_mean != null && <span className="text-ink-faint"> · usually {fmt(c, c.baseline_mean)}</span>}
                    {c.metric === 'acwr' && <span className="text-ink-faint"> · ref 0.8–1.3</span>}
                  </span>
                </div>
                {c.metric === 'acwr' ? (
                  <Deviation value={c.value} mean={1.05} sd={0.25} invert tone={tone} />
                ) : sd != null && c.baseline_mean != null ? (
                  <Deviation value={c.value} mean={c.baseline_mean} sd={sd} invert={invert} tone={tone} />
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
      {comps.length > 2 && (
        <button className="mt-4 text-sm font-semibold text-sun" onClick={() => setOpen((o) => !o)}>
          {open ? 'Fewer signals' : `All ${comps.length} signals`}
        </button>
      )}
      <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-ink-faint">
        <span>Shaded: your usual range. Right means more recovered.</span>
        <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-better" />better than usual</span>
        <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-worse" />worse than usual</span>
      </p>
    </section>
  );
}
