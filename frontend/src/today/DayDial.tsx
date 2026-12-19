import { useEffect, useId, useRef, useState } from 'react';
import type { Activity, HydrationLog, MealPlan } from '../types/index.ts';
import { minutesOfDay, clock } from '../lib/dates.ts';
import { tick } from '../lib/haptics.ts';

// The Day Dial. One turn is one day, laid out like the sun's path: midnight at
// the bottom, 06:00 on the left, noon at the top, 18:00 on the right. The sun
// marks now and leaves a trail behind it. Around the ring sit the things that
// actually happened, at the time they happened:
//   - meals on the main ring (solid once eaten, hollow while only planned)
//   - synced sessions as arcs just outside it
//   - each glass of water as a drop just inside it
// The centre is a glass that fills toward the day's water target. Tap it to
// add a glass; hold it for other amounts.

const SIZE = 320;
const C = SIZE / 2;
const R = 122; // main ring
const R_SESSION = 141;
const R_WATER = 103;
const R_GLASS = 74;

// Planned meals have no clock time; show them hollow at a typical hour, and
// say so in their label.
const SLOT_MIN: Record<string, number> = { breakfast: 8 * 60, lunch: 13 * 60, snack: 16 * 60, dinner: 19 * 60 };

function angle(min: number): number {
  return ((90 + (min / 1440) * 360) * Math.PI) / 180;
}
function pt(min: number, r: number) {
  const a = angle(min);
  return { x: C + r * Math.cos(a), y: C + r * Math.sin(a) };
}
function arc(fromMin: number, toMin: number, r: number): string {
  const a = pt(fromMin, r);
  const b = pt(toMin, r);
  const span = (((toMin - fromMin) % 1440) + 1440) % 1440;
  const large = span > 720 ? 1 : 0;
  return `M${a.x.toFixed(2)},${a.y.toFixed(2)} A${r},${r} 0 ${large} 1 ${b.x.toFixed(2)},${b.y.toFixed(2)}`;
}

function useNow(): number {
  const [now, setNow] = useState(() => minutesOfDay(new Date().toISOString()));
  useEffect(() => {
    const t = setInterval(() => setNow(minutesOfDay(new Date().toISOString())), 30_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

interface Props {
  meals: MealPlan[];
  activities: Activity[];
  water: HydrationLog[];
  waterMl: number;
  targetMl: number;
  onAddWater: () => void;
  onMoreWater: () => void;
  onOpenMeal: (m: MealPlan) => void;
  onOpenActivity: (a: Activity) => void;
}

function startOf(a: Activity): string | null {
  return a.raw_json?.start_date_local ?? null;
}

export default function DayDial({
  meals,
  activities,
  water,
  waterMl,
  targetMl,
  onAddWater,
  onMoreWater,
  onOpenMeal,
  onOpenActivity,
}: Props) {
  const clip = useId();
  const now = useNow();
  const [ripples, setRipples] = useState<number[]>([]);
  const hold = useRef<ReturnType<typeof setTimeout> | null>(null);
  const held = useRef(false);

  const fill = Math.min(1, waterMl / Math.max(1, targetMl));
  const level = C + R_GLASS - fill * R_GLASS * 2;
  const sun = pt(now, R);

  const sessions = activities
    .filter((a) => !a.is_planned)
    .map((a) => {
      const start = startOf(a);
      if (!start) return null;
      const s = minutesOfDay(start);
      const dur = Math.max(10, Math.round((a.raw_json?.moving_time ?? (a.duration_mins ?? 30) * 60) / 60));
      return { a, s, e: Math.min(1439, s + dur) };
    })
    .filter((x): x is { a: Activity; s: number; e: number } => x !== null);

  function pressStart() {
    held.current = false;
    hold.current = setTimeout(() => {
      held.current = true;
      tick(20);
      onMoreWater();
    }, 480);
  }
  function pressEnd() {
    if (hold.current) clearTimeout(hold.current);
    if (held.current) return;
    tick(14);
    setRipples((r) => [...r, Date.now()]);
    onAddWater();
  }

  return (
    <div className="relative mx-auto aspect-square w-full max-w-[22rem] select-none animate-rise">
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="h-full w-full overflow-visible" role="group" aria-label="Your day so far">
        <defs>
          <clipPath id={clip}>
            <circle cx={C} cy={C} r={R_GLASS} />
          </clipPath>
        </defs>

        {/* Night: 21:00 to 06:00 */}
        <path d={arc(21 * 60, 6 * 60, R)} className="stroke-rest/15" strokeWidth={22} fill="none" strokeLinecap="round" />
        {/* The whole day, then the part already lived */}
        <circle cx={C} cy={C} r={R} className="stroke-ink/[.08]" strokeWidth={2} fill="none" />
        <path d={arc(0, Math.max(1, now), R)} className="stroke-ink/30" strokeWidth={3} fill="none" strokeLinecap="round" />

        {/* Hour marks */}
        {Array.from({ length: 24 }, (_, h) => {
          const a = pt(h * 60, R + 10);
          const b = pt(h * 60, R + (h % 6 === 0 ? 4 : 7));
          return <line key={h} x1={a.x} y1={a.y} x2={b.x} y2={b.y} className="stroke-ink/20" strokeWidth={h % 6 === 0 ? 1.5 : 1} />;
        })}
        {[
          { h: 0, t: 'midnight' },
          { h: 6, t: '06' },
          { h: 12, t: 'noon' },
          { h: 18, t: '18' },
        ].map(({ h, t }) => {
          const p = pt(h * 60, R + 26);
          return (
            <text key={h} x={p.x} y={p.y} textAnchor="middle" dominantBaseline="middle" className="fill-ink-faint text-[10px] font-semibold uppercase tracking-wider">
              {t}
            </text>
          );
        })}

        {/* Sessions */}
        {sessions.map(({ a, s, e }) => (
          <g
            key={a.id}
            role="button"
            tabIndex={0}
            aria-label={`${a.type} at ${clock(startOf(a) as string)}`}
            className="cursor-pointer outline-none"
            onClick={() => onOpenActivity(a)}
            onKeyDown={(ev) => ev.key === 'Enter' && onOpenActivity(a)}
          >
            <path d={arc(s, e, R_SESSION)} className="stroke-transparent" strokeWidth={22} fill="none" />
            <path d={arc(s, e, R_SESSION)} className="stroke-effort" strokeWidth={7} fill="none" strokeLinecap="round" />
          </g>
        ))}

        {/* Water drops */}
        {water.map((w, i) => {
          const p = pt(minutesOfDay(w.logged_at), R_WATER);
          return <circle key={w.id} cx={p.x} cy={p.y} r={3.2} className="fill-water animate-pop" style={{ animationDelay: `${i * 30}ms` }} />;
        })}

        {/* Meals */}
        {meals.map((m) => {
          const eaten = m.completion !== null;
          const min = eaten ? minutesOfDay(m.completion!.eaten_at) : SLOT_MIN[m.meal_type] ?? 12 * 60;
          const p = pt(min, R);
          const label = eaten
            ? `${m.meal_name}, eaten at ${clock(m.completion!.eaten_at)}`
            : `${m.meal_name}, planned for ${m.meal_type} (usual time shown)`;
          return (
            <g
              key={m.id}
              role="button"
              tabIndex={0}
              aria-label={label}
              className="cursor-pointer outline-none"
              onClick={() => onOpenMeal(m)}
              onKeyDown={(ev) => ev.key === 'Enter' && onOpenMeal(m)}
            >
              <circle cx={p.x} cy={p.y} r={16} className="fill-transparent" />
              {eaten ? (
                <circle cx={p.x} cy={p.y} r={8} className="fill-fuel stroke-cloud animate-pop" strokeWidth={3} />
              ) : (
                <circle cx={p.x} cy={p.y} r={7} className="fill-cloud stroke-fuel" strokeWidth={2} strokeDasharray="3 2.5" />
              )}
            </g>
          );
        })}

        {/* The sun: now */}
        <circle cx={sun.x} cy={sun.y} r={15} className="fill-sun/20 origin-center animate-breathe" style={{ transformOrigin: `${sun.x}px ${sun.y}px` }} />
        <circle cx={sun.x} cy={sun.y} r={8} className="fill-sun stroke-cloud" strokeWidth={2.5} />

        {/* The glass */}
        <circle cx={C} cy={C} r={R_GLASS + 6} className="fill-cloud" />
        <circle cx={C} cy={C} r={R_GLASS} className="fill-water/[.07]" />
        <g clipPath={`url(#${clip})`}>
          <g style={{ transform: `translateY(${level - C - R_GLASS}px)`, transition: 'transform 1100ms cubic-bezier(0.22,1,0.36,1)' }}>
            <g className="animate-sway-slow">
              <path d={wave(C + R_GLASS + 6, 5)} className="fill-water/30" />
            </g>
            <g className="animate-sway">
              <path d={wave(C + R_GLASS + 10, 4)} className="fill-water/60" />
            </g>
          </g>
        </g>
        <circle cx={C} cy={C} r={R_GLASS} className="fill-none stroke-water/25" strokeWidth={1.5} />
      </svg>

      {/* Tap target and readout over the glass */}
      <button
        className="absolute left-1/2 top-1/2 grid h-[46%] w-[46%] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-sun active:scale-[.97] transition-transform"
        onPointerDown={pressStart}
        onPointerUp={pressEnd}
        onPointerLeave={() => hold.current && clearTimeout(hold.current)}
        onContextMenu={(e) => e.preventDefault()}
        aria-label={`Water ${(waterMl / 1000).toFixed(1)} of ${(targetMl / 1000).toFixed(1)} litres. Tap to add 250 millilitres, hold for more.`}
      >
        {ripples.map((id) => (
          <span
            key={id}
            className="pointer-events-none absolute inset-0 rounded-full border-2 border-water animate-ripple"
            onAnimationEnd={() => setRipples((r) => r.filter((x) => x !== id))}
          />
        ))}
        <span className="pointer-events-none flex flex-col items-center">
          <span className="num font-display text-[2.6rem] font-semibold leading-none">
            {(waterMl / 1000).toFixed(1)}
            <span className="ml-0.5 text-lg font-medium text-ink-soft">L</span>
          </span>
          <span className="mt-1 text-xs text-ink-soft">of {(targetMl / 1000).toFixed(1)} L water</span>
          <span className="mt-2 rounded-full bg-water/15 px-2 py-0.5 text-[11px] font-semibold text-water">tap +250</span>
        </span>
      </button>
    </div>
  );
}

/**
 * A sine band 640 units wide (twice the dial) whose crest line sits at y=top.
 * It has a 160-unit period, and the sway animation slides it by exactly
 * one period (160 units), so the loop is seamless.
 */
function wave(top: number, amp: number): string {
  const width = SIZE * 2;
  const period = SIZE / 2;
  const steps = 96;
  let d = `M0,${top}`;
  for (let i = 0; i <= steps; i++) {
    const x = (i / steps) * width;
    const y = top + Math.sin((x / period) * Math.PI * 2) * amp;
    d += ` L${x.toFixed(1)},${y.toFixed(1)}`;
  }
  d += ` L${width},${top + 400} L0,${top + 400} Z`;
  return d;
}
