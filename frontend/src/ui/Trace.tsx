import { useId, useMemo, useRef, useState } from 'react';
import { shortDay } from '../lib/dates.ts';
import { tick } from '../lib/haptics.ts';
import { useArrived } from '../lib/motion.tsx';

export interface Point {
  date: string;
  value: number | null;
}

type Hue = 'water' | 'fuel' | 'effort' | 'rest' | 'sun' | 'ink';

interface Common {
  data: Point[];
  hue: Hue;
  format: (v: number) => string;
  height?: number;
  /** Draw the personal band: mean ± 1 SD of the series. */
  band?: boolean;
  /** A dashed reference line, e.g. a target. */
  reference?: { value: number; label: string };
  label: string;
  /**
   * Marks which points were filled in between real readings. The line runs
   * through them, but only real readings get a dot, and the readout says
   * when you are looking at an in-between value.
   */
  estimated?: boolean[];
  /** What a real reading is called in the footnote, e.g. "weigh-ins". */
  readingName?: string;
}

function stats(values: number[]) {
  const n = values.length;
  if (n < 5) return null;
  const mean = values.reduce((a, b) => a + b, 0) / n;
  const sd = Math.sqrt(values.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1));
  return { mean, sd };
}

// Touch it and drag: a hairline follows your finger, the reading floats above
// it, and each new day ticks under your thumb. Missing days stay gaps.
function useScrub(count: number) {
  const [idx, setIdx] = useState<number | null>(null);
  const ref = useRef<SVGSVGElement>(null);
  const last = useRef<number | null>(null);

  function at(clientX: number) {
    const el = ref.current;
    if (!el || count === 0) return;
    const r = el.getBoundingClientRect();
    const i = Math.round(((clientX - r.left) / r.width) * (count - 1));
    const clamped = Math.max(0, Math.min(count - 1, i));
    if (clamped !== last.current) {
      last.current = clamped;
      tick(4);
    }
    setIdx(clamped);
  }
  const handlers = {
    onPointerDown: (e: React.PointerEvent<SVGSVGElement>) => {
      e.currentTarget.setPointerCapture(e.pointerId);
      at(e.clientX);
    },
    onPointerMove: (e: React.PointerEvent<SVGSVGElement>) => {
      if (e.pointerType === 'mouse' || e.buttons) at(e.clientX);
    },
    onPointerLeave: () => {
      setIdx(null);
      last.current = null;
    },
    onPointerUp: (e: React.PointerEvent<SVGSVGElement>) => {
      if (e.pointerType !== 'mouse') {
        setIdx(null);
        last.current = null;
      }
    },
  };
  return { idx, ref, handlers };
}

const W = 320;

function Readout({ point, format, x, note }: { point: Point | null; format: (v: number) => string; x: number; note?: string }) {
  if (!point) return null;
  const left = Math.min(88, Math.max(12, (x / W) * 100));
  return (
    <div
      className="pointer-events-none absolute -top-1 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-full bg-ink px-2.5 py-1 text-xs font-semibold text-sky shadow-lift animate-appear"
      style={{ left: `${left}%` }}
    >
      <span className="num">{point.value == null ? 'no data' : format(point.value)}</span>
      <span className="ml-1.5 font-normal opacity-70">{shortDay(point.date)}</span>
      {note && <span className="ml-1.5 font-normal opacity-70">· {note}</span>}
    </div>
  );
}

export function Trace({ data, hue, format, height = 96, band = true, reference, label, estimated, readingName = 'readings' }: Common) {
  const gid = useId();
  const { idx, ref, handlers } = useScrub(data.length);
  const values = data.map((d) => d.value).filter((v): v is number => v != null);
  const s = band ? stats(values) : null;

  const geo = useMemo(() => {
    const pool = [...values];
    if (s) pool.push(s.mean - s.sd, s.mean + s.sd);
    if (reference) pool.push(reference.value);
    const min = Math.min(...pool);
    const max = Math.max(...pool);
    const pad = (max - min || 1) * 0.15;
    const lo = min - pad;
    const hi = max + pad;
    const x = (i: number) => (data.length <= 1 ? W / 2 : (i / (data.length - 1)) * W);
    const y = (v: number) => height - ((v - lo) / (hi - lo)) * height;
    let path = '';
    let pen = false;
    data.forEach((d, i) => {
      if (d.value == null) {
        pen = false;
        return;
      }
      path += `${pen ? 'L' : 'M'}${x(i).toFixed(1)},${y(d.value).toFixed(1)}`;
      pen = true;
    });
    return { x, y, path };
  }, [data, height, s, reference, values]);

  if (values.length === 0) {
    return <p className="py-6 text-center text-sm text-ink-faint">Nothing recorded in this range yet.</p>;
  }

  const lastIdx = data.map((d) => d.value != null).lastIndexOf(true);
  const active = idx ?? null;

  return (
    <div className="relative">
      <svg
        key={`${data.length}-${data[0]?.date}`}
        ref={ref}
        viewBox={`0 0 ${W} ${height}`}
        preserveAspectRatio="none"
        className={`block w-full touch-pan-y text-${hue} cursor-crosshair overflow-visible animate-reveal`}
        style={{ height }}
        role="img"
        aria-label={label}
        {...handlers}
      >
        <defs>
          <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="currentColor" stopOpacity="0.18" />
            <stop offset="1" stopColor="currentColor" stopOpacity="0" />
          </linearGradient>
        </defs>
        {s && (
          <rect
            x={0}
            width={W}
            y={geo.y(s.mean + s.sd)}
            height={Math.max(1, geo.y(s.mean - s.sd) - geo.y(s.mean + s.sd))}
            className="fill-ink/[.06]"
          />
        )}
        {reference && (
          <line
            x1={0}
            x2={W}
            y1={geo.y(reference.value)}
            y2={geo.y(reference.value)}
            className="stroke-ink/30"
            strokeDasharray="3 4"
            vectorEffect="non-scaling-stroke"
          />
        )}
        <path d={`${geo.path}`} fill="none" stroke="currentColor" strokeWidth={2.25} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        {active != null && (
          <line x1={geo.x(active)} x2={geo.x(active)} y1={0} y2={height} className="stroke-ink/25" vectorEffect="non-scaling-stroke" />
        )}
      </svg>
      {/* Real readings, when the line also runs through filled-in days. */}
      {estimated &&
        data.map((d, i) =>
          d.value != null && !estimated[i] ? (
            <span
              key={`r${i}-${data.length}`}
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
              style={{ left: `${(geo.x(i) / W) * 100}%`, top: geo.y(d.value) }}
            >
              <span
                className={`block h-[7px] w-[7px] rounded-full bg-cloud ring-2 ring-current text-${hue} animate-pop`}
                style={{ animationDelay: `${Math.round((i / data.length) * 900)}ms` }}
              />
            </span>
          ) : null,
        )}
      {/* Dots drawn in HTML so they stay round when the SVG stretches. */}
      {[active ?? lastIdx].map((i) =>
        i >= 0 && data[i]?.value != null ? (
          <span
            key={active == null ? `last-${data.length}-${data[0]?.date}` : i}
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
            style={{ left: `${(geo.x(i) / W) * 100}%`, top: geo.y(data[i].value as number) }}
          >
            <span
              className={`block h-2.5 w-2.5 rounded-full bg-${hue} ring-[3px] ring-cloud ${active == null ? 'animate-pop' : ''}`}
              style={{ animationDelay: active == null ? '850ms' : undefined }}
            />
          </span>
        ) : null,
      )}
      <Readout
        point={active != null ? data[active] : null}
        format={format}
        x={active != null ? geo.x(active) : 0}
        note={active != null && estimated?.[active] && data[active].value != null ? 'between ' + readingName : undefined}
      />
      <div className="mt-1.5 flex justify-between text-[11px] text-ink-faint">
        <span>{shortDay(data[0].date)}</span>
        {estimated && <span>dots: {readingName} · line joins them</span>}
        {s && !estimated && <span>shaded: your usual range</span>}
        {reference && !s && <span>dashed: {reference.label}</span>}
        <span>{shortDay(data[data.length - 1].date)}</span>
      </div>
    </div>
  );
}

export function Bars({ data, hue, format, height = 80, reference, label }: Omit<Common, 'band'>) {
  const { idx, ref, handlers } = useScrub(data.length);
  const max = Math.max(1, reference?.value ?? 0, ...data.map((d) => d.value ?? 0)) * 1.08;
  const bw = W / data.length;
  if (data.every((d) => !d.value)) {
    return <p className="py-6 text-center text-sm text-ink-faint">Nothing recorded in this range yet.</p>;
  }
  return (
    <div className="relative">
      <svg
        key={`${data.length}-${data[0]?.date}`}
        ref={ref}
        viewBox={`0 0 ${W} ${height}`}
        preserveAspectRatio="none"
        className={`block w-full touch-pan-y text-${hue} cursor-crosshair overflow-visible`}
        style={{ height }}
        role="img"
        aria-label={label}
        {...handlers}
      >
        {data.map((d, i) => {
          const h = ((d.value ?? 0) / max) * height;
          return (
            <rect
              key={d.date}
              x={i * bw + bw * 0.18}
              width={bw * 0.64}
              y={height - h}
              height={Math.max(d.value ? 2 : 0, h)}
              rx={Math.min(3, bw * 0.3)}
              fill="currentColor"
              opacity={idx == null || idx === i ? 0.9 : 0.35}
              className="animate-grow-y transition-opacity duration-200"
              style={{ transformBox: 'fill-box', transformOrigin: 'bottom', animationDelay: `${Math.round((i / data.length) * 520)}ms` }}
            />
          );
        })}
        {reference && (
          <line
            x1={0}
            x2={W}
            y1={height - (reference.value / max) * height}
            y2={height - (reference.value / max) * height}
            className="stroke-ink/30"
            strokeDasharray="3 4"
            vectorEffect="non-scaling-stroke"
          />
        )}
      </svg>
      <Readout point={idx != null ? data[idx] : null} format={format} x={idx != null ? idx * bw + bw / 2 : 0} />
      <div className="mt-1.5 flex justify-between text-[11px] text-ink-faint">
        <span>{shortDay(data[0].date)}</span>
        {reference && <span>dashed: {reference.label}</span>}
        <span>{shortDay(data[data.length - 1].date)}</span>
      </div>
    </div>
  );
}

/** Where today sits against your usual range: a dot on a track with the band shaded. */
export interface Tone {
  dir: 'better' | 'worse';
  strength: 'soft' | 'strong';
}

const TONE_DOT = {
  better: { soft: 'bg-better/60', strong: 'bg-better' },
  worse: { soft: 'bg-worse/60', strong: 'bg-worse' },
} as const;

export function Deviation({
  value,
  mean,
  sd,
  invert = false,
  hue = 'ink',
  tone,
}: {
  value: number;
  mean: number;
  sd: number;
  invert?: boolean;
  hue?: Hue;
  /**
   * Muted good/bad colouring. Soft: a lean inside the usual band, a lightly
   * tinted dot. Strong: outside the band, a full dot plus a tint from the
   * band's edge out to it.
   */
  tone?: Tone | null;
}) {
  const arrived = useArrived(250);
  const span = Math.max(sd * 3, Math.abs(value - mean) * 1.15, 1e-6);
  const pos = (v: number) => 50 + ((invert ? mean - v : v - mean) / span) * 50;
  const outside = Math.abs(value - mean) > sd;
  return (
    <div className="relative h-3 w-full" aria-hidden="true">
      <div className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-ink/10" />
      <div
        className="absolute top-0 bottom-0 rounded-full bg-ink/[.08]"
        style={{ left: `${pos(mean - sd * (invert ? -1 : 1))}%`, right: `${100 - pos(mean + sd * (invert ? -1 : 1))}%` }}
      />
      <div className="absolute top-0 bottom-0 left-1/2 w-px bg-ink/20" />
      {tone?.strength === 'strong' && outside && (() => {
        const edge = pos(value > mean ? mean + sd : mean - sd);
        const dot = Math.max(3, Math.min(97, pos(value)));
        return (
          <div
            className={`absolute top-1/2 h-1 -translate-y-1/2 rounded-full transition-opacity duration-700 ${tone.dir === 'better' ? 'bg-better/40' : 'bg-worse/40'} ${arrived ? 'opacity-100' : 'opacity-0'}`}
            style={{ left: `${Math.min(edge, dot)}%`, width: `${Math.abs(dot - edge)}%` }}
          />
        );
      })()}
      <span
        className={`absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-cloud transition-[left] duration-700 ease-settle ${
          tone !== undefined
            ? tone
              ? TONE_DOT[tone.dir][tone.strength]
              : 'bg-ink-soft'
            : outside
              ? `bg-${hue === 'ink' ? 'sun' : hue}`
              : 'bg-ink-soft'
        }`}
        style={{ left: arrived ? `${Math.max(3, Math.min(97, pos(value)))}%` : '50%', transitionDuration: '1000ms', transitionTimingFunction: 'cubic-bezier(0.34,1.3,0.5,1)' }}
      />
    </div>
  );
}
