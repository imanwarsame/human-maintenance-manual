import { useEffect, useId, useRef, useState } from 'react';
import type { Activity, HydrationLog, MealPlan } from '../types/index.ts';
import { minutesOfDay, clock } from '../lib/dates.ts';
import { tick } from '../lib/haptics.ts';
import { buzz, easeInOutCubic, reducedMotion, useTween } from '../lib/motion.tsx';
import WaterGlass from './WaterGlass.tsx';

// The Day Dial. One turn is one day, laid out like the sun's path: midnight at
// the bottom, 06:00 on the left, noon at the top, 18:00 on the right. The sun
// marks now and leaves a trail behind it. Around the ring sit the things that
// actually happened, at the time they happened:
//   - meals on the main ring (solid once eaten, hollow while only planned)
//   - synced sessions as arcs just outside it
//   - each glass of water as a drop just inside it
// The centre is a glass that fills toward the day's water target. Tap it to
// add a glass; hold it for other amounts.
//
// Motion: the first time it appears in a session the sun replays the day so
// far, from midnight to now, and each thing on the ring pops in as the sun
// passes it (the moon takes over through the night). Any water that arrives
// falls into the glass as a drop and splashes (see WaterGlass); reaching the
// day's target sends a ring of light out from the glass, which keeps a glow.

const SIZE = 320;
const C = SIZE / 2;
const R = 122; // main ring
const R_SESSION = 141;
const R_WATER = 103;
const R_GLASS = 80;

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

// Played once per app session; after that the dial just settles in.
let replayed = false;
const REPLAY_MS = 1700;
const REPLAY_DELAY = 250;

function useNow(): number {
  const [now, setNow] = useState(() => minutesOfDay(new Date().toISOString()));
  useEffect(() => {
    const t = setInterval(() => setNow(minutesOfDay(new Date().toISOString())), 30_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

/** Scale and spin SVG pieces about their own middle. */
const CENTRE: React.CSSProperties = { transformBox: 'fill-box', transformOrigin: 'center' };

const isNight = (min: number) => min < 7 * 60 || min >= 23 * 60;

// Stars scattered through the night stretch of the dial, inside the ring.
const STARS = [
  { m: 23.6 * 60, r: 92, s: 1.2 },
  { m: 1.1 * 60, r: 87, s: 0.9 },
  { m: 2.6 * 60, r: 94, s: 1.1 },
  { m: 4.1 * 60, r: 88, s: 0.9 },
  { m: 5.6 * 60, r: 93, s: 1.1 },
];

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
  /**
   * False for an earlier day: no sun or moon, the whole ring is lived, and a
   * tap on the glass opens the water sheet (which asks when) instead of
   * adding a glass now.
   */
  live?: boolean;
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
  live = true,
}: Props) {
  const halo = useId();
  const now = useNow();
  const [ripples, setRipples] = useState<number[]>([]);
  const hold = useRef<ReturnType<typeof setTimeout> | null>(null);
  const held = useRef(false);

  // --- Intro: the sun travels from midnight to now -------------------------
  const replay = useRef(live && !replayed && !reducedMotion());
  const mountedAt = useRef(performance.now());
  useEffect(() => {
    if (live) replayed = true;
  }, [live]);
  const sunMin = useTween(now, {
    from: replay.current ? 0 : now,
    duration: REPLAY_MS,
    delay: REPLAY_DELAY,
    ease: easeInOutCubic,
  });

  // Each thing on the ring gets its entrance delay the first time it is seen:
  // during the replay, when the sun reaches it; afterwards, straight away.
  const delays = useRef(new Map<string, number>());
  function enterDelay(id: string, min: number, index: number): number {
    const known = delays.current.get(id);
    if (known !== undefined) return known;
    const intro = performance.now() - mountedAt.current < 400;
    const d = !intro
      ? 0
      : replay.current
        ? REPLAY_DELAY + easeInvert(Math.min(1, min / Math.max(1, now))) * REPLAY_MS
        : 120 + index * 35;
    delays.current.set(id, Math.round(d));
    return Math.round(d);
  }

  // --- Water: the number glides; WaterGlass moves the water itself ----------
  const fill = Math.min(1, waterMl / Math.max(1, targetMl));
  const shownMl = useTween(waterMl, { from: 0, duration: 1100, delay: 300 });

  const [celebrate, setCelebrate] = useState(0);
  const lastMl = useRef(waterMl);
  useEffect(() => {
    const before = lastMl.current;
    lastMl.current = waterMl;
    if (reducedMotion() || before >= targetMl || waterMl < targetMl) return;
    setCelebrate(Date.now());
    const t = setTimeout(() => buzz([14, 70, 14, 70, 32]), 450);
    return () => clearTimeout(t);
    // Only arrivals matter: targetMl is read at that moment.
  }, [waterMl]);
  const celebrating = celebrate > 0 && Date.now() - celebrate < 4200;
  useEffect(() => {
    if (!celebrate) return;
    const t = setTimeout(() => setCelebrate(0), 4200);
    return () => clearTimeout(t);
  }, [celebrate]);

  const lived = live ? sunMin : 1439;
  const sun = pt(sunMin, R);
  const night = isNight(sunMin);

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

  // Meals that turned from planned to eaten while we were watching get a ring.
  const wasEaten = useRef(new Map<string, boolean>());
  const justEaten = new Set<string>();
  for (const m of meals) {
    const prev = wasEaten.current.get(m.id);
    if (prev === false && m.completion !== null) justEaten.add(m.id);
  }
  useEffect(() => {
    for (const m of meals) wasEaten.current.set(m.id, m.completion !== null);
  });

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
    if (!live) {
      tick(14);
      onMoreWater();
      return;
    }
    tick(14);
    setRipples((r) => [...r, Date.now()]);
    onAddWater();
  }

  return (
    <div className="relative mx-auto aspect-square w-full max-w-[22rem] select-none">
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="h-full w-full overflow-visible" role="group" aria-label={live ? 'Your day so far' : 'That day'}>
        <defs>
          <radialGradient id={halo}>
            <stop offset="0.72" stopColor="rgb(var(--water))" stopOpacity="0.5" />
            <stop offset="1" stopColor="rgb(var(--water))" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* The glow round the glass gathers as it fills, and breathes once full */}
        <g style={{ opacity: fill >= 1 ? 1 : fill * 0.45, transition: 'opacity 1200ms ease 400ms' }}>
          <circle cx={C} cy={C} r={R_GLASS + 28} fill={`url(#${halo})`} className={fill >= 1 ? 'animate-halo' : ''} style={CENTRE} />
        </g>

        {/* Night: a fixed 23:00 to 07:00 marker with a few stars in it. It is
            not your sleep: synced wellness gives sleep length, not bed and
            wake times, so there is nothing honest to place on the clock. */}
        <path d={arc(23 * 60, 7 * 60, R + 6)} className="stroke-rest/30 animate-appear" strokeWidth={2} fill="none" strokeLinecap="round" />
        {STARS.map((st, i) => {
          const p = pt(st.m, st.r);
          return (
            <circle
              key={i}
              cx={p.x}
              cy={p.y}
              r={st.s}
              className="fill-rest/60 animate-twinkle"
              style={{ transformBox: 'fill-box', transformOrigin: 'center', animationDelay: `${(i * 530) % 3600}ms` }}
            />
          );
        })}
        {/* The whole day, then the part already lived */}
        <circle cx={C} cy={C} r={R} className="stroke-ink/[.08]" strokeWidth={2} fill="none" />
        <path d={arc(0, Math.max(1, lived), R)} className="stroke-ink/30" strokeWidth={3} fill="none" strokeLinecap="round" />

        {/* Hour marks: they light up round the clock as the dial arrives */}
        {Array.from({ length: 24 }, (_, h) => {
          const a = pt(h * 60, R + 10);
          const b = pt(h * 60, R + (h % 6 === 0 ? 4 : 7));
          return (
            <line
              key={h}
              x1={a.x}
              y1={a.y}
              x2={b.x}
              y2={b.y}
              className="stroke-ink/20 animate-appear"
              style={{ animationDelay: `${h * 22}ms` }}
              strokeWidth={h % 6 === 0 ? 1.5 : 1}
            />
          );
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

        {/* Sessions: drawn on, start to finish */}
        {sessions.map(({ a, s, e }, i) => (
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
            <path
              d={arc(s, e, R_SESSION)}
              pathLength={1}
              strokeDasharray="1"
              className="stroke-effort animate-draw"
              style={{ animationDelay: `${enterDelay(a.id, s, i)}ms` }}
              strokeWidth={7}
              fill="none"
              strokeLinecap="round"
            />
          </g>
        ))}

        {/* Water drops */}
        {water.map((w, i) => {
          const min = minutesOfDay(w.logged_at);
          const p = pt(min, R_WATER);
          return (
            <circle
              key={w.id}
              cx={p.x}
              cy={p.y}
              r={3.2}
              className="fill-water animate-pop"
              style={{ transformBox: 'fill-box', transformOrigin: 'center', animationDelay: `${enterDelay(w.id, min, i)}ms` }}
            />
          );
        })}

        {/* Meals: a bead glides along the ring when its time changes */}
        {meals.map((m, i) => {
          const eaten = m.completion !== null;
          const min = eaten ? minutesOfDay(m.completion!.eaten_at) : SLOT_MIN[m.meal_type] ?? 12 * 60;
          const p = pt(min, R);
          const label = eaten
            ? `${m.meal_name}, eaten at ${clock(m.completion!.eaten_at)}`
            : `${m.meal_name}, planned for ${m.meal_type} (usual time shown)`;
          const delay = enterDelay(m.id, min, i);
          return (
            <g
              key={m.id}
              role="button"
              tabIndex={0}
              aria-label={label}
              className="cursor-pointer outline-none"
              style={{ transform: `translate(${p.x}px, ${p.y}px)`, transition: 'transform 900ms cubic-bezier(0.65,0,0.35,1)' }}
              onClick={() => onOpenMeal(m)}
              onKeyDown={(ev) => ev.key === 'Enter' && onOpenMeal(m)}
            >
              <circle r={16} className="fill-transparent" />
              {justEaten.has(m.id) && <circle r={10} className="fill-none stroke-fuel animate-ripple" style={CENTRE} strokeWidth={2} />}
              <g key={String(eaten)} className="animate-pop" style={{ ...CENTRE, animationDelay: `${delay}ms` }}>
                {eaten ? (
                  <circle r={8} className="fill-fuel stroke-cloud" strokeWidth={3} />
                ) : (
                  <circle r={7} className="fill-cloud stroke-fuel" strokeWidth={2} strokeDasharray="3 2.5" />
                )}
              </g>
            </g>
          );
        })}

        {/* Now: the sun by day, the moon by night (only on today) */}
        {live && <g style={{ transform: `translate(${sun.x}px, ${sun.y}px)` }}>
          {night ? (
            <g key="moon" className="animate-pop" style={CENTRE}>
              <circle r={14} className="fill-rest/15 animate-breathe" style={{ transformBox: 'fill-box', transformOrigin: 'center' }} />
              <circle r={8} className="fill-ink-ghost stroke-cloud" strokeWidth={2.5} />
              <circle cx={3.6} cy={-2.6} r={6.4} className="fill-cloud" />
            </g>
          ) : (
            <g key="sun" className="animate-pop" style={CENTRE}>
              <g className="animate-spin-slow" style={{ transformBox: 'fill-box', transformOrigin: 'center' }}>
                {Array.from({ length: 8 }, (_, k) => {
                  const a = (k / 8) * Math.PI * 2;
                  return (
                    <line
                      key={k}
                      x1={Math.cos(a) * 12}
                      y1={Math.sin(a) * 12}
                      x2={Math.cos(a) * 16}
                      y2={Math.sin(a) * 16}
                      className="stroke-sun/60"
                      strokeWidth={1.75}
                      strokeLinecap="round"
                    />
                  );
                })}
              </g>
              <circle r={15} className="fill-sun/15 animate-breathe" style={{ transformBox: 'fill-box', transformOrigin: 'center' }} />
              <circle r={8} className="fill-sun stroke-cloud" strokeWidth={2.5} />
            </g>
          )}
        </g>}

        {/* Reaching the target: a ring of light leaves the glass */}
        {celebrating && (
          <g key={celebrate} aria-hidden="true">
            <circle cx={C} cy={C} r={R_GLASS + 6} className="fill-none stroke-water/40 animate-glow" strokeWidth={10} />
            <g className="animate-rays" style={{ transformOrigin: `${C}px ${C}px`, animationDelay: '380ms' }}>
              {Array.from({ length: 18 }, (_, k) => {
                const a = (k / 18) * Math.PI * 2;
                const r0 = R_GLASS + 12;
                const r1 = R_GLASS + (k % 2 ? 20 : 26);
                return (
                  <line
                    key={k}
                    x1={C + Math.cos(a) * r0}
                    y1={C + Math.sin(a) * r0}
                    x2={C + Math.cos(a) * r1}
                    y2={C + Math.sin(a) * r1}
                    className={k % 3 === 0 ? 'stroke-sun' : 'stroke-water'}
                    strokeWidth={2.5}
                    strokeLinecap="round"
                  />
                );
              })}
            </g>
          </g>
        )}

        {/* The rim the glass sits in; the glass itself is the button below */}
        <circle cx={C} cy={C} r={R_GLASS + 4} className="fill-cloud" />
      </svg>

      {/* The glass: water, readout and tap target in one */}
      <button
        data-no-day-swipe
        className="absolute left-1/2 top-1/2 h-1/2 w-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-sun active:scale-[.97] transition-transform"
        onPointerDown={pressStart}
        onPointerUp={pressEnd}
        onPointerLeave={() => hold.current && clearTimeout(hold.current)}
        onContextMenu={(e) => e.preventDefault()}
        aria-label={`Water ${(waterMl / 1000).toFixed(1)} of ${(targetMl / 1000).toFixed(1)} litres. ${live ? 'Tap to add 300 millilitres, hold for more.' : 'Tap to add water to this day.'}`}
      >
        {ripples.map((id) => (
          <span
            key={id}
            className="pointer-events-none absolute inset-0 rounded-full border-2 border-water animate-ripple"
            onAnimationEnd={() => setRipples((r) => r.filter((x) => x !== id))}
          />
        ))}
        <WaterGlass
          fill={fill}
          ml={waterMl}
          readout={(submerged) => (
            <span className={`flex flex-col items-center ${submerged ? 'text-white' : 'text-ink'}`}>
              <span className="num font-display text-[2.75rem] font-semibold leading-none">
                {(shownMl / 1000).toFixed(1)}
                <span className="ml-0.5 text-lg font-medium">L</span>
              </span>
              <span key={celebrating ? 'done' : 'of'} className={`mt-1 text-xs font-medium animate-appear ${submerged ? '' : 'text-ink-soft'}`}>
                {celebrating ? `that's your ${(targetMl / 1000).toFixed(1)} L` : `of ${(targetMl / 1000).toFixed(1)} L water`}
              </span>
              <span className={`mt-2 rounded-full px-2 py-0.5 text-[11px] font-semibold ${submerged ? 'bg-black/15' : 'bg-water/15 text-water'}`}>
                {live ? 'tap +300' : 'tap to add'}
              </span>
            </span>
          )}
        />
      </button>
    </div>
  );
}

/** Where along the replay's eased path the sun reaches a fraction of the way. */
function easeInvert(f: number): number {
  // Inverse of easeInOutCubic, so beads appear exactly as the sun passes them.
  if (f <= 0) return 0;
  if (f >= 1) return 1;
  return f < 0.5 ? Math.cbrt(f / 4) : 1 - Math.cbrt((1 - f) / 4);
}
