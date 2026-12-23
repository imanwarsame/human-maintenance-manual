import { useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { PageHeader } from '../shell/Shell.tsx';
import { useLog } from '../shell/LogSheets.tsx';
import DayDial from './DayDial.tsx';
import FreshnessLine from './FreshnessLine.tsx';
import Condition from './Condition.tsx';
import { DetailSheets, titleCase } from '../plan/details.tsx';
import Provenance, { formatWhen } from '../ui/Provenance.tsx';
import SwipeRow from '../ui/SwipeRow.tsx';
import { Icon, activityIcon } from '../ui/icons.tsx';
import { Skeleton } from '../ui/controls.tsx';
import { useUndoDelete } from '../ui/UndoToast.tsx';
import { useDay, useCoachingNote, useWeeklyNote, useLogWater, useMarkMealEaten } from '../hooks/useToday.ts';
import WaterCard from './WaterCard.tsx';
import SunLine from './SunLine.tsx';
import DayCalendar from './DayCalendar.tsx';
import { setNavDirection } from '../lib/nav.ts';
import { useWaterTarget, useFuelTargets, isTrainingDay } from '../lib/targets.ts';
import { addDays, clock, dayLabel, parseDate, todayStr } from '../lib/dates.ts';
import { tick } from '../lib/haptics.ts';
import { Count, useArrived } from '../lib/motion.tsx';
import type { Activity, MealPlan, TodaySummary } from '../types/index.ts';

// By the clock, not the sky: a 16:30 sunset in December is still the afternoon.
function greetingAt(h: number): string {
  if (h >= 4 && h < 12) return 'Good morning';
  if (h >= 12 && h < 18) return 'Good afternoon';
  if (h >= 18 && h < 23) return 'Good evening';
  return 'Still up?';
}
const MEAL_ORDER = ['breakfast', 'lunch', 'snack', 'dinner'];

// The home page is a day. "/" is today; "/day/YYYY-MM-DD" is an earlier one.
// Swipe sideways to move a day at a time, or open the calendar to jump.
export default function Today() {
  const params = useParams();
  const now = todayStr();
  const asked = params.date;
  if (asked !== undefined && (!/^\d{4}-\d{2}-\d{2}$/.test(asked) || asked >= now)) return <Navigate to="/" replace />;
  const date = asked ?? now;
  return <Day key={date} date={date} />;
}

function Day({ date }: { date: string }) {
  const now = todayStr();
  const live = date === now;
  const navigate = useNavigate();
  const { data: day, isLoading } = useDay(date);
  const [meal, setMeal] = useState<MealPlan | null>(null);
  const [activity, setActivity] = useState<Activity | null>(null);
  const [calendar, setCalendar] = useState(false);
  const h = new Date().getHours();
  const greeting = greetingAt(h);
  const long = parseDate(date).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

  function go(to: string) {
    if (to > now || to === date) return;
    tick(8);
    setNavDirection(to < date ? 'back' : 'forward');
    navigate(to === now ? '/' : `/day/${to}`, { replace: true, viewTransition: true });
  }

  // Sideways swipes anywhere on the page, except on rows that swipe
  // themselves and on the glass (which you hold).
  const swipe = useRef<{ x: number; y: number } | null>(null);
  function touchStart(e: React.TouchEvent) {
    const t = e.target as HTMLElement;
    if (e.touches.length !== 1 || t.closest('[data-swipe-row],[data-no-day-swipe],input,textarea')) {
      swipe.current = null;
      return;
    }
    swipe.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  }
  function touchEnd(e: React.TouchEvent) {
    const s = swipe.current;
    swipe.current = null;
    if (!s) return;
    const dx = e.changedTouches[0].clientX - s.x;
    const dy = e.changedTouches[0].clientY - s.y;
    if (Math.abs(dx) < 70 || Math.abs(dy) > Math.abs(dx) * 0.6) return;
    go(addDays(date, dx > 0 ? -1 : 1));
  }

  const calendarButton = (
    <button
      className="press grid h-10 w-10 place-items-center rounded-full text-ink-faint hover:text-ink-soft"
      aria-label="Go to a day"
      onClick={() => setCalendar(true)}
    >
      <Icon name="calendar" className="h-5 w-5" />
    </button>
  );

  return (
    <div className="stagger min-h-[80vh]" onTouchStart={touchStart} onTouchEnd={touchEnd}>
      {live ? (
        <PageHeader eyebrow={long} title={greeting} right={calendarButton} />
      ) : (
        <PageHeader
          eyebrow={long}
          title={dayLabel(date) === 'Yesterday' ? 'Yesterday' : parseDate(date).toLocaleDateString('en-GB', { weekday: 'long' })}
          right={
            <>
              {calendarButton}
              <button className="press rounded-full bg-sun/15 px-3 py-1.5 text-xs font-semibold text-sun" onClick={() => go(now)}>
                Today
              </button>
            </>
          }
        />
      )}
      <div className="-mt-3 mb-4 flex items-center justify-between gap-3">
        <div className="min-w-0 space-y-1">
          {live ? <FreshnessLine /> : <p className="text-xs text-ink-faint">Looking back. Anything here can still be changed.</p>}
          <SunLine date={date} />
        </div>
        <div className="flex shrink-0 items-center text-ink-faint" aria-label="Move by a day">
          <button className="press grid h-8 w-8 place-items-center rounded-full" aria-label="Day before" onClick={() => go(addDays(date, -1))}>
            <Icon name="back" className="h-4 w-4" />
          </button>
          <button
            className="press grid h-8 w-8 place-items-center rounded-full disabled:opacity-25"
            aria-label="Day after"
            disabled={live}
            onClick={() => go(addDays(date, 1))}
          >
            <Icon name="chevron" className="h-4 w-4" />
          </button>
        </div>
      </div>

      {isLoading || !day ? (
        <Skeleton className="mx-auto aspect-square w-full max-w-[22rem] !rounded-full" />
      ) : (
        <TodayDial today={day} live={live} onOpenMeal={setMeal} onOpenActivity={setActivity} />
      )}

      <div className="mt-8 space-y-4 stagger">
        {live && <Condition />}
        {live && <ClaudeNote />}
        {day && live && <StillToDo today={day} onOpenMeal={setMeal} onOpenActivity={setActivity} />}
        {day && !live && <DayLog day={day} onOpenMeal={setMeal} onOpenActivity={setActivity} />}
        {day && <WaterCard date={date} logs={day.hydration.logs} />}
        {day && <Fuel today={day} live={live} />}
      </div>

      <DayCalendar open={calendar} selected={date} onClose={() => setCalendar(false)} onPick={(d) => {
        setCalendar(false);
        go(d);
      }} />

      <DetailSheets
        meal={meal}
        activity={activity}
        onClose={() => {
          setMeal(null);
          setActivity(null);
        }}
      />
    </div>
  );
}

function TodayDial({
  today,
  live,
  onOpenMeal,
  onOpenActivity,
}: {
  today: TodaySummary;
  live: boolean;
  onOpenMeal: (m: MealPlan) => void;
  onOpenActivity: (a: Activity) => void;
}) {
  const target = useWaterTarget();
  const { open } = useLog();
  const { mutate: logWater } = useLogWater();
  const qc = useQueryClient();
  const { isPendingDelete } = useUndoDelete();
  const water = today.hydration.logs.filter((w) => !isPendingDelete(w.id));
  const removedMl = today.hydration.logs.reduce((s, w) => s + (isPendingDelete(w.id) ? w.amount_ml : 0), 0);
  // Taps land instantly; the server catches up behind them.
  const [extra, setExtra] = useState(0);
  const [settled, setSettled] = useState(today.hydration.total_ml);
  if (today.hydration.total_ml !== settled) {
    // Hand over during render, not in an effect: otherwise the glass is counted
    // twice for a frame, which pours a second drop and can celebrate too early.
    const landed = Math.max(0, today.hydration.total_ml - settled);
    setSettled(today.hydration.total_ml);
    setExtra((e) => Math.max(0, e - landed));
  }

  return (
    <>
      <DayDial
        meals={today.meals}
        activities={today.activities}
        water={water}
        waterMl={today.hydration.total_ml + extra - removedMl}
        live={live}
        targetMl={target}
        onAddWater={() => {
          setExtra((e) => e + 300);
          logWater(
            { amount_ml: 300, date: todayStr() },
            { onError: () => setExtra((e) => e - 300), onSettled: () => qc.invalidateQueries({ queryKey: ['today'] }) },
          );
        }}
        onMoreWater={() => open('water', today.date)}
        onOpenMeal={onOpenMeal}
        onOpenActivity={onOpenActivity}
      />
      <ul className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1 text-[11px] text-ink-faint" aria-label="Dial key">
        {live && <li className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-sun" />now</li>}
        <li className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-fuel" />eaten</li>
        <li className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full border-2 border-dashed border-fuel" />planned</li>
        <li className="flex items-center gap-1.5"><span className="h-1.5 w-4 rounded-full bg-effort" />session</li>
        <li className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-water" />water</li>
        <li className="flex items-center gap-1.5"><span className="h-0.5 w-4 rounded-full bg-rest/50" />night, 23:00–07:00</li>
      </ul>
    </>
  );
}

function ClaudeNote() {
  const { data: note, isLoading } = useCoachingNote();
  const { data: weekly } = useWeeklyNote();
  const [open, setOpen] = useState(false);
  if (isLoading) return <Skeleton className="h-32" />;
  const showWeekly = weekly != null && [0, 1, 2].includes(new Date().getDay());

  return (
    <section className="pebble relative overflow-hidden p-5">
      <div className="absolute -right-6 -top-6 h-24 w-24 rounded-full bg-sun/10" aria-hidden="true" />
      <div className="relative">
        <div className="mb-3 flex items-center justify-between">
          <p className="eyebrow">From Claude</p>
          {note && <Provenance kind="claude" label={formatWhen(note.generated_at)} detail={`Written by Claude over MCP at ${formatWhen(note.generated_at)}`} />}
        </div>
        {note ? (
          <>
            <p className={`whitespace-pre-wrap font-display text-[1.15rem] leading-snug ${open ? '' : 'line-clamp-4'}`}>{note.content}</p>
            {note.content.length > 220 && (
              <button className="mt-2 text-sm font-semibold text-sun" onClick={() => setOpen((o) => !o)}>
                {open ? 'Less' : 'Read all'}
              </button>
            )}
          </>
        ) : (
          <p className="text-sm text-ink-soft">
            No note yet today. When Claude is connected over MCP, it can leave one here after reading your data.
          </p>
        )}
        {showWeekly && (
          <Link to="/trends" className="press mt-4 flex items-center justify-between rounded-2xl bg-mist px-4 py-3 text-sm font-semibold">
            This week's readout is in
            <Icon name="chevron" className="h-4 w-4 text-ink-faint" />
          </Link>
        )}
      </div>
    </section>
  );
}

function StillToDo({
  today,
  onOpenMeal,
  onOpenActivity,
}: {
  today: TodaySummary;
  onOpenMeal: (m: MealPlan) => void;
  onOpenActivity: (a: Activity) => void;
}) {
  const { mutate: markEaten } = useMarkMealEaten();
  const { isPendingDelete } = useUndoDelete();
  const meals = today.meals
    .filter((m) => m.completion === null && !isPendingDelete(m.id))
    .sort((a, b) => MEAL_ORDER.indexOf(a.meal_type) - MEAL_ORDER.indexOf(b.meal_type));
  const sessions = today.activities.filter((a) => a.is_planned && !isPendingDelete(a.id));
  const done = today.meals.length - meals.length + today.activities.filter((a) => !a.is_planned).length;

  if (meals.length === 0 && sessions.length === 0) {
    if (today.meals.length === 0 && today.activities.length === 0) return null;
    return (
      <section className="pebble p-5 text-center animate-pop">
        <p className="font-display text-lg font-semibold">Nothing left on today's plan.</p>
        <p className="mt-1 text-sm text-ink-soft">{done} {done === 1 ? 'thing' : 'things'} logged so far.</p>
      </section>
    );
  }

  return (
    <section>
      <div className="mb-2 flex items-baseline justify-between px-1">
        <p className="eyebrow">Still on today's plan</p>
        <p className="text-[11px] text-ink-faint">swipe right when it's done</p>
      </div>
      <div className="space-y-2">
        {sessions.map((a) => (
          <SwipeRow key={a.id} onTap={() => onOpenActivity(a)} onComplete={() => onOpenActivity(a)} completeLabel="Open">
            <Row
              icon={activityIcon(a.type)}
              hue="effort"
              title={titleCase(a.type)}
              detail={[a.raw_json?.run_plan ? `${a.raw_json.run_plan.total_distance_km} km @ ${a.raw_json.run_plan.target_pace_min_per_km}` : null, a.duration_mins ? `${a.duration_mins} min` : null].filter(Boolean).join(' · ')}
            />
          </SwipeRow>
        ))}
        {meals.map((m) => (
          <SwipeRow
            key={m.id}
            onTap={() => onOpenMeal(m)}
            leaveOn={['complete', 'remove']}
            completeLabel="Eaten"
            onComplete={() => {
              tick(18);
              markEaten({ mealId: m.id });
            }}
          >
            <Row icon="meal" hue="fuel" title={m.meal_name} detail={[titleCase(m.meal_type), m.kcal != null ? `${m.kcal} kcal` : null].filter(Boolean).join(' · ')} />
          </SwipeRow>
        ))}
      </div>
    </section>
  );
}

// An earlier day: everything that was on it, eaten or not, to put right.
function DayLog({
  day,
  onOpenMeal,
  onOpenActivity,
}: {
  day: TodaySummary;
  onOpenMeal: (m: MealPlan) => void;
  onOpenActivity: (a: Activity) => void;
}) {
  const { isPendingDelete } = useUndoDelete();
  const { open } = useLog();
  const meals = day.meals
    .filter((m) => !isPendingDelete(m.id))
    .sort((a, b) => MEAL_ORDER.indexOf(a.meal_type) - MEAL_ORDER.indexOf(b.meal_type));
  const sessions = day.activities.filter((a) => !isPendingDelete(a.id));

  return (
    <section>
      <div className="mb-2 flex items-baseline justify-between px-1">
        <p className="eyebrow">On the day</p>
        <p className="text-[11px] text-ink-faint">tap to change</p>
      </div>
      <div className="space-y-2">
        {sessions.map((a) => (
          <SwipeRow key={a.id} onTap={() => onOpenActivity(a)}>
            <Row
              icon={activityIcon(a.type)}
              hue="effort"
              title={titleCase(a.type)}
              detail={[a.is_planned ? 'planned, not synced' : null, a.duration_mins ? `${a.duration_mins} min` : null].filter(Boolean).join(' · ')}
              by={a.is_planned ? 'claude' : null}
            />
          </SwipeRow>
        ))}
        {meals.map((m) => (
          <SwipeRow
            key={m.id}
            onTap={() => onOpenMeal(m)}
            completeLabel="Eaten"
            onComplete={
              m.completion === null
                ? () => {
                    tick(18);
                    onOpenMeal(m);
                  }
                : undefined
            }
          >
            <Row
              icon="meal"
              hue="fuel"
              title={m.meal_name}
              detail={[
                m.completion ? `eaten ${clock(m.completion.eaten_at)}` : 'not ticked off',
                m.kcal != null ? `${m.kcal} kcal` : null,
              ]
                .filter(Boolean)
                .join(' · ')}
              by={m.created_by === 'claude' ? 'claude' : null}
              dim={m.completion === null}
            />
          </SwipeRow>
        ))}
        <button
          className="press flex w-full items-center justify-center gap-2 rounded-pebble border border-dashed border-ink/15 py-3 text-sm font-semibold text-ink-soft"
          onClick={() => open('meal', day.date)}
        >
          <Icon name="plus" className="h-4 w-4" /> Something you ate
        </button>
      </div>
    </section>
  );
}

function Row({
  icon,
  hue,
  title,
  detail,
  by = 'claude',
  dim = false,
}: {
  icon: Parameters<typeof Icon>[0]['name'];
  hue: 'fuel' | 'effort';
  title: string;
  detail: string;
  by?: 'claude' | null;
  dim?: boolean;
}) {
  return (
    <div className={`pebble flex items-center gap-4 px-4 py-3.5 ${dim ? 'opacity-70' : ''}`}>
      <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-full ${hue === 'fuel' ? 'bg-fuel/15 text-fuel' : 'bg-effort/15 text-effort'}`}>
        <Icon name={icon} className="h-[22px] w-[22px]" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{title}</span>
        {detail && <span className="num block truncate text-xs text-ink-faint">{detail}</span>}
      </span>
      {by === 'claude' && <Provenance kind="claude" glyphOnly detail="Planned by Claude" />}
    </div>
  );
}

function Fuel({ today, live }: { today: TodaySummary; live: boolean }) {
  const training = isTrainingDay(today.activities);
  const t = useFuelTargets(training);
  const eaten = today.meals.filter((m) => m.completion !== null);
  const sum = (k: 'kcal' | 'protein_g' | 'carbs_g' | 'fat_g') => eaten.reduce((s, m) => s + (m[k] ?? 0), 0);
  const kcal = sum('kcal');
  if (kcal === 0 && t.kcal == null) return null;

  const rows = [
    { label: 'Protein', v: sum('protein_g'), t: t.protein_g },
    { label: 'Carbs', v: sum('carbs_g'), t: t.carbs_g },
    { label: 'Fat', v: sum('fat_g'), t: t.fat_g },
  ];

  return (
    <section className="pebble p-5">
      <div className="flex items-baseline justify-between">
        <p className="eyebrow">{live ? 'Fuel so far' : 'Fuel'}</p>
        <span className="text-xs text-ink-faint">{training ? 'Training day' : 'Rest day'}</span>
      </div>
      <p className="mt-2 font-display text-4xl font-semibold num">
        <Count value={kcal} delay={150} />
        {t.kcal != null && <span className="ml-1.5 text-base font-medium text-ink-faint">of {t.kcal.toLocaleString()} kcal</span>}
      </p>
      {t.kcal != null && <Meter value={kcal} target={t.kcal} />}
      <div className="mt-4 grid grid-cols-3 gap-3">
        {rows.map((r) => (
          <div key={r.label}>
            <p className="num text-sm font-semibold">
              <Count value={r.v} delay={250} />
              {r.t != null && <span className="font-normal text-ink-faint">/{r.t}</span>}
              <span className="text-ink-faint"> g</span>
            </p>
            <p className="text-[11px] text-ink-faint">{r.label}</p>
            {r.t != null && <Meter value={r.v} target={r.t} thin />}
          </div>
        ))}
      </div>
      {t.kcal != null && (
        <div className="mt-4">
          <Provenance kind="claude" label="Targets set by Claude" detail="Calorie and macro targets come from plan context, written by Claude" />
        </div>
      )}
    </section>
  );
}

// Fills toward the target and simply keeps going past it: a mark at 100%, no
// change of colour, because going over is information, not a failure.
function Meter({ value, target, thin = false }: { value: number; target: number; thin?: boolean }) {
  const pct = (value / Math.max(1, target)) * 100;
  const arrived = useArrived(thin ? 260 : 160);
  const shown = arrived ? Math.min(100, pct) : 0;
  return (
    <div className={`relative mt-2 overflow-hidden rounded-full bg-ink/[.07] ${thin ? 'h-1' : 'h-2'}`}>
      <div className="h-full rounded-full bg-fuel transition-[width] duration-1000 ease-settle" style={{ width: `${shown}%` }} />
      {pct > 100 && <div className="absolute inset-y-0 right-0 w-1 bg-ink/40" title={`${Math.round(pct)}% of target`} />}
    </div>
  );
}
