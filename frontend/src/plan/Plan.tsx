import { useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { PageHeader } from '../shell/Shell.tsx';
import { useLog } from '../shell/LogSheets.tsx';
import { DetailSheets, titleCase } from './details.tsx';
import SwipeRow from '../ui/SwipeRow.tsx';
import Provenance, { sourceLabel, sourceToKind } from '../ui/Provenance.tsx';
import { Icon, activityIcon } from '../ui/icons.tsx';
import { Segmented, Skeleton } from '../ui/controls.tsx';
import { useUndoDelete } from '../ui/UndoToast.tsx';
import { useMealsForDateRange, useDeleteMeal } from '../hooks/useMealsForDate.ts';
import { useActivitiesForDateRange } from '../hooks/useActivitiesForDateRange.ts';
import { useHydrationForDate } from '../hooks/useHydration.ts';
import { useMarkMealEaten } from '../hooks/useToday.ts';
import { useDismissPlannedActivity } from '../hooks/useActivities.ts';
import { useFuelTargets, useWaterTarget, isTrainingDay, type FuelTargets } from '../lib/targets.ts';
import { addDays, atTime, clock, dayLabel, minutesOfDay, parseDate, todayStr, weekOf } from '../lib/dates.ts';
import { tick } from '../lib/haptics.ts';
import { usePrevious } from '../lib/motion.tsx';
import Burst from '../ui/Burst.tsx';
import type { Activity, MealPlan } from '../types/index.ts';

type Filter = 'all' | 'food' | 'training';

const SLOT_MIN: Record<string, number> = { breakfast: 480, lunch: 780, snack: 960, dinner: 1140 };
const SLOT: Record<string, string> = { breakfast: '08:00', lunch: '13:00', snack: '16:00', dinner: '19:00' };

type Item =
  | { kind: 'meal'; at: number; meal: MealPlan }
  | { kind: 'session'; at: number; plan: Activity | null; actual: Activity | null };

/** Pairs each planned session with a recorded one of the same type that day. */
function sessionItems(acts: Activity[]): Item[] {
  const planned = acts.filter((a) => a.is_planned);
  const actual = acts.filter((a) => !a.is_planned);
  const used = new Set<string>();
  const items: Item[] = planned.map((p) => {
    const match = actual.find((a) => !used.has(a.id) && a.type === p.type);
    if (match) used.add(match.id);
    const start = match?.raw_json?.start_date_local;
    return { kind: 'session', at: start ? minutesOfDay(start) : 600, plan: p, actual: match ?? null };
  });
  actual
    .filter((a) => !used.has(a.id))
    .forEach((a) => {
      const start = a.raw_json?.start_date_local;
      items.push({ kind: 'session', at: start ? minutesOfDay(start) : 600, plan: null, actual: a });
    });
  return items;
}

export default function Plan() {
  const params = useParams();
  const navigate = useNavigate();
  const today = todayStr();
  const date = params.date && /^\d{4}-\d{2}-\d{2}$/.test(params.date) ? params.date : today;
  const week = weekOf(date);
  const [filter, setFilter] = useState<Filter>('all');
  const [meal, setMeal] = useState<MealPlan | null>(null);
  const [activity, setActivity] = useState<Activity | null>(null);
  const go = (d: string) => navigate(d === today ? '/plan' : `/plan/${d}`, { replace: true });

  const { data: meals = [], isLoading: lm } = useMealsForDateRange(week[0], week[6]);
  const { data: acts = [], isLoading: la } = useActivitiesForDateRange(week[0], week[6]);
  const { isPendingDelete } = useUndoDelete();

  const dayMeals = meals.filter((m) => m.date === date && !isPendingDelete(m.id));
  const dayActs = acts.filter((a) => a.date === date && !isPendingDelete(a.id));

  const items: Item[] = [
    ...(filter !== 'training'
      ? dayMeals.map((m): Item => ({ kind: 'meal', at: m.completion ? minutesOfDay(m.completion.eaten_at) : SLOT_MIN[m.meal_type] ?? 720, meal: m }))
      : []),
    ...(filter !== 'food' ? sessionItems(dayActs) : []),
  ].sort((a, b) => a.at - b.at);

  // Days slide in from the side you are moving towards.
  const prevDate = usePrevious(date);
  const slide = prevDate && prevDate !== date ? (date > prevDate ? 'animate-slide-left' : 'animate-slide-right') : '';

  const weekLabel = `${parseDate(week[0]).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} – ${parseDate(week[6]).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`;

  return (
    <div className="stagger">
      <PageHeader
        eyebrow={weekLabel}
        title={dayLabel(date)}
        right={
          date !== today ? (
            <button onClick={() => go(today)} className="press rounded-full bg-ink px-4 py-2.5 text-sm font-semibold text-sky">
              Today
            </button>
          ) : null
        }
      />

      <WeekRibbon week={week} date={date} today={today} meals={meals} acts={acts} onPick={go} />

      <div className="mt-5 mb-4">
        <Segmented
          label="Show"
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'all', label: 'Everything' },
            { value: 'food', label: 'Food' },
            { value: 'training', label: 'Training' },
          ]}
        />
      </div>

      <div key={date} className={slide}>
      {lm || la ? (
        <div className="space-y-2">
          <Skeleton className="h-20" />
          <Skeleton className="h-20" />
          <Skeleton className="h-20" />
        </div>
      ) : items.length === 0 ? (
        <EmptyDay date={date} filter={filter} />
      ) : (
        <ol className="stagger relative space-y-2.5">
          <span className="absolute bottom-6 left-[1.6rem] top-6 w-px bg-ink/10" aria-hidden="true" />
          {items.map((it) =>
            it.kind === 'meal' ? (
              <MealItem key={it.meal.id} meal={it.meal} onOpen={() => setMeal(it.meal)} />
            ) : (
              <SessionItem key={(it.plan ?? it.actual)!.id} plan={it.plan} actual={it.actual} onOpen={setActivity} />
            ),
          )}
        </ol>
      )}

      <DayFooter date={date} meals={dayMeals} acts={dayActs} filter={filter} />
      </div>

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

// The week as seven pebbles. Swipe it sideways to move a week; the marks under
// each date say what's there, not how well it went.
function WeekRibbon({
  week,
  date,
  today,
  meals,
  acts,
  onPick,
}: {
  week: string[];
  date: string;
  today: string;
  meals: MealPlan[];
  acts: Activity[];
  onPick: (d: string) => void;
}) {
  const start = useRef<number | null>(null);
  const [dx, setDx] = useState(0);
  const selIdx = week.indexOf(date);
  const prevWeek = usePrevious(week[0]);
  const slide = prevWeek && prevWeek !== week[0] ? (week[0] > prevWeek ? 'animate-slide-left' : 'animate-slide-right') : '';
  return (
    <div
      className="touch-pan-y select-none"
      onPointerDown={(e) => (start.current = e.clientX)}
      onPointerMove={(e) => start.current != null && setDx(e.clientX - start.current)}
      onPointerUp={() => {
        if (Math.abs(dx) > 60) {
          tick(10);
          onPick(addDays(date, dx < 0 ? 7 : -7));
        }
        start.current = null;
        setDx(0);
      }}
      onPointerCancel={() => {
        start.current = null;
        setDx(0);
      }}
    >
      <div
        key={week[0]}
        className={`relative grid grid-cols-7 gap-1.5 ${slide}`}
        style={{ transform: `translateX(${dx / 3}px)`, transition: start.current == null ? 'transform 380ms cubic-bezier(0.22,1,0.36,1)' : 'none' }}
      >
        {/* One pill that slides to the chosen day. */}
        {selIdx >= 0 && (
          <span
            aria-hidden="true"
            className="absolute inset-y-0 left-0 rounded-2xl bg-ink shadow-lift"
            style={{
              width: 'calc((100% - 2.25rem) / 7)',
              transform: `translateX(calc(${selIdx} * (100% + 0.375rem)))`,
              transition: 'transform 440ms cubic-bezier(0.34,1.3,0.5,1)',
            }}
          />
        )}
        {week.map((d) => {
          const sel = d === date;
          const dm = meals.filter((m) => m.date === d);
          const da = acts.filter((a) => a.date === d);
          const eaten = dm.filter((m) => m.completion).length;
          const done = da.filter((a) => !a.is_planned).length;
          const planned = da.filter((a) => a.is_planned).length;
          return (
            <button
              key={d}
              onClick={() => {
                tick(6);
                onPick(d);
              }}
              aria-current={sel ? 'date' : undefined}
              aria-label={`${dayLabel(d)}: ${eaten} of ${dm.length} meals eaten, ${done} sessions recorded, ${planned} planned`}
              className={`press relative z-10 flex flex-col items-center gap-1 rounded-2xl py-2.5 transition-colors duration-300 ${
                sel ? 'text-sky' : d === today ? 'bg-cloud shadow-lift' : 'hover:bg-cloud/60'
              }`}
            >
              <span className={`text-[11px] font-semibold uppercase ${sel ? 'opacity-70' : 'text-ink-faint'}`}>
                {parseDate(d).toLocaleDateString('en-GB', { weekday: 'narrow' })}
              </span>
              <span className="num font-display text-lg font-semibold leading-none">{parseDate(d).getDate()}</span>
              <span className="flex h-1.5 items-center gap-0.5">
                {Array.from({ length: Math.min(4, dm.length) }, (_, i) => (
                  <span key={`m${i}`} className={`h-1.5 w-1.5 rounded-full ${i < eaten ? 'bg-fuel' : 'border border-fuel/70'}`} />
                ))}
                {(done > 0 || planned > 0) && <span className={`ml-0.5 h-1.5 w-2.5 rounded-full ${done > 0 ? 'bg-effort' : 'border border-effort/70'}`} />}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Bead({ hue, filled, icon }: { hue: 'fuel' | 'effort'; filled: boolean; icon: Parameters<typeof Icon>[0]['name'] }) {
  const on = hue === 'fuel' ? 'bg-fuel text-white' : 'bg-effort text-white';
  const off = hue === 'fuel' ? 'bg-cloud text-fuel border-2 border-dashed border-fuel/60' : 'bg-cloud text-effort border-2 border-dashed border-effort/60';
  return (
    <span className={`relative z-10 grid h-11 w-11 shrink-0 place-items-center rounded-full transition-colors duration-500 ${filled ? on : off}`}>
      <span key={String(filled)} className={filled ? 'animate-nudge' : 'animate-appear'}>
        <Icon name={filled ? 'check' : icon} className="h-5 w-5" strokeWidth={filled ? 2.5 : 1.75} />
      </span>
      <Burst fire={filled} hue={hue} count={12} spread={34} />
    </span>
  );
}

function MealItem({ meal, onOpen }: { meal: MealPlan; onOpen: () => void }) {
  const { mutate: markEaten } = useMarkMealEaten();
  const { mutate: deleteNow } = useDeleteMeal();
  const { scheduleDelete } = useUndoDelete();
  const today = todayStr();
  const eaten = meal.completion !== null;
  const canEat = !eaten && meal.date <= today;
  return (
    <li>
      <SwipeRow
        onTap={onOpen}
        completeLabel="Eaten"
        onComplete={
          canEat
            ? () => {
                tick(18);
                markEaten({ mealId: meal.id, eaten_at: meal.date === today ? undefined : atTime(meal.date, SLOT[meal.meal_type] ?? '12:00') });
              }
            : undefined
        }
        removeLabel="Remove"
        onRemove={() => scheduleDelete({ id: meal.id, message: `Removed ${meal.meal_name}`, run: () => deleteNow(meal.id) })}
      >
        <div className="pebble flex items-center gap-3 py-3 pl-3 pr-4">
          <Bead hue="fuel" filled={eaten} icon="meal" />
          <div className="min-w-0 flex-1">
            <p className={`truncate font-semibold transition-colors ${eaten ? 'text-ink-soft' : ''}`}>{meal.meal_name}</p>
            <p className="num truncate text-xs text-ink-faint">
              {titleCase(meal.meal_type)}
              {eaten ? ` · eaten ${clock(meal.completion!.eaten_at)}` : ''}
              {meal.kcal != null ? ` · ${meal.kcal} kcal` : ''}
              {meal.protein_g != null ? ` · ${meal.protein_g} g protein` : ''}
            </p>
          </div>
          <Provenance kind={meal.created_by === 'claude' ? 'claude' : 'manual'} glyphOnly detail={meal.created_by === 'claude' ? 'Planned by Claude' : 'Added by you'} />
        </div>
      </SwipeRow>
    </li>
  );
}

function summary(a: Activity): string {
  const bits: string[] = [];
  const run = a.raw_json?.run_plan;
  if (run) bits.push(`${run.total_distance_km} km @ ${run.target_pace_min_per_km}`);
  if (!run && a.distance_km) bits.push(`${a.distance_km} km`);
  const secs = a.raw_json?.moving_time;
  if (secs) bits.push(`${Math.round(secs / 60)} min`);
  else if (a.duration_mins) bits.push(`${a.duration_mins} min`);
  if (a.avg_hr) bits.push(`${a.avg_hr} bpm`);
  const ex = a.raw_json?.exercises;
  if (ex?.length) bits.push(a.is_planned ? `${ex.length} lifts` : `${ex.filter((e) => e.completed).length}/${ex.length} lifts`);
  return bits.join(' · ');
}

function SessionItem({ plan, actual, onOpen }: { plan: Activity | null; actual: Activity | null; onOpen: (a: Activity) => void }) {
  const { mutate: deleteNow } = useDismissPlannedActivity();
  const { scheduleDelete } = useUndoDelete();
  const main = (actual ?? plan)!;
  const removable = actual ?? plan!;
  const synced = actual && actual.source !== 'manual';
  return (
    <li>
      <SwipeRow
        onTap={() => onOpen(main)}
        removeLabel={actual ? 'Delete' : 'Remove'}
        onRemove={() =>
          scheduleDelete({
            id: removable.id,
            message: actual ? `Deleted ${removable.type}` : `Removed planned ${removable.type}`,
            note: synced ? 'The next sync may import it again.' : undefined,
            run: () => deleteNow(removable.id),
          })
        }
      >
        <div className="pebble py-3 pl-3 pr-4">
          <div className="flex items-center gap-3">
            <Bead hue="effort" filled={actual !== null} icon={activityIcon(main.type)} />
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">
                {titleCase(main.type)}
                {actual?.raw_json?.start_date_local && <span className="num ml-2 text-xs font-normal text-ink-faint">{clock(actual.raw_json.start_date_local)}</span>}
              </p>
              <p className="num truncate text-xs text-ink-faint">{summary(main)}</p>
            </div>
            {actual ? (
              <Provenance kind={sourceToKind(actual.source)} glyphOnly detail={actual.source === 'manual' ? 'Logged by you' : `Synced from ${sourceLabel(actual.source)}`} />
            ) : (
              <Provenance kind="claude" glyphOnly detail="Planned by Claude" />
            )}
          </div>
          {plan && actual && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onOpen(plan);
              }}
              onPointerDown={(e) => e.stopPropagation()}
              className="press mt-2.5 ml-14 flex w-[calc(100%-3.5rem)] items-center gap-2 rounded-xl bg-mist px-3 py-2 text-left text-xs text-ink-soft"
            >
              <Provenance kind="claude" glyphOnly detail="Planned by Claude" />
              <span className="flex-1 truncate">
                <span className="font-semibold text-ink">Planned:</span> {summary(plan) || plan.notes || titleCase(plan.type)}
              </span>
              <Icon name="chevron" className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </SwipeRow>
    </li>
  );
}

function EmptyDay({ date, filter }: { date: string; filter: Filter }) {
  const { open } = useLog();
  const future = date > todayStr();
  return (
    <div className="pebble flex flex-col items-center px-6 py-10 text-center">
      <span className="mb-4 grid h-14 w-14 place-items-center rounded-full bg-mist text-ink-faint">
        <Icon name="spark" className="h-6 w-6" />
      </span>
      <p className="font-display text-lg font-semibold">
        {future ? 'Nothing planned yet' : filter === 'training' ? 'No training here' : 'A blank page'}
      </p>
      <p className="mt-1 max-w-xs text-sm text-ink-soft">
        {future
          ? 'Ask Claude to plan this day over MCP and it will appear here.'
          : 'Log what you ate, or ask Claude to fill in a plan. Synced sessions from your watch land here on their own.'}
      </p>
      {!future && filter !== 'training' && (
        <button onClick={() => open('meal', date)} className="press mt-5 rounded-full bg-sun px-5 py-3 text-sm font-semibold text-on-sun">
          Log a meal for {dayLabel(date).toLowerCase()}
        </button>
      )}
    </div>
  );
}

function DayFooter({ date, meals, acts, filter }: { date: string; meals: MealPlan[]; acts: Activity[]; filter: Filter }) {
  const { open } = useLog();
  const { data: water } = useHydrationForDate(date);
  const waterTarget = useWaterTarget();
  const fuel = useFuelTargets(isTrainingDay(acts));
  const eaten = meals.filter((m) => m.completion).reduce((s, m) => s + (m.kcal ?? 0), 0);
  const planned = meals.reduce((s, m) => s + (m.kcal ?? 0), 0);
  const future = date > todayStr();
  if (filter === 'training') return null;

  return (
    <div className="mt-6 grid grid-cols-2 gap-2.5">
      <div className="pebble p-4">
        <p className="eyebrow">Fuel</p>
        <p className="num mt-1 font-display text-2xl font-semibold">{future ? planned.toLocaleString() : Math.round(eaten).toLocaleString()}</p>
        <p className="num text-xs text-ink-faint">
          {future ? 'kcal planned' : `kcal eaten · ${planned.toLocaleString()} planned`}
          {fuel.kcal != null && <> · target {fuel.kcal.toLocaleString()}</>}
        </p>
      </div>
      <button className="pebble press p-4 text-left" onClick={() => !future && open('water', date)} disabled={future}>
        <p className="eyebrow">Water</p>
        <p className="num mt-1 font-display text-2xl font-semibold">
          {((water?.total_ml ?? 0) / 1000).toFixed(1)}
          <span className="text-sm font-medium text-ink-faint"> / {(waterTarget / 1000).toFixed(1)} L</span>
        </p>
        <p className="text-xs text-ink-faint">{future ? 'not yet' : 'tap to log'}</p>
      </button>
      <Macros meals={meals} targets={fuel} future={future} training={isTrainingDay(acts)} />
    </div>
  );
}

type MacroKey = 'protein_g' | 'carbs_g' | 'fat_g';
const MACROS: { key: MacroKey; label: string }[] = [
  { key: 'protein_g', label: 'Protein' },
  { key: 'carbs_g', label: 'Carbs' },
  { key: 'fat_g', label: 'Fat' },
];

// Protein, carbs and fat for the day against Claude's targets. The solid part
// is what was eaten; the faint part beyond it is what's planned but not yet
// ticked off. A future day shows only the plan. Going past the target just
// carries on past the mark: information, not a failure.
function Macros({
  meals,
  targets,
  future,
  training,
}: {
  meals: MealPlan[];
  targets: FuelTargets;
  future: boolean;
  training: boolean;
}) {
  const sum = (k: MacroKey, eatenOnly: boolean) =>
    Math.round(meals.filter((m) => !eatenOnly || m.completion).reduce((s, m) => s + (m[k] ?? 0), 0));
  const rows = MACROS.map(({ key, label }) => {
    const eaten = future ? 0 : sum(key, true);
    const planned = sum(key, false);
    return { key, label, eaten, rest: Math.max(0, planned - eaten), target: targets[key] };
  });
  if (meals.length === 0 && rows.every((r) => r.target == null)) return null;

  return (
    <div className="pebble col-span-2 p-4">
      <div className="flex items-baseline justify-between">
        <p className="eyebrow">Macros</p>
        <span className="text-[11px] text-ink-faint">
          {training ? 'Training day' : 'Rest day'}
          {rows.some((r) => r.target != null) ? ' targets' : ''}
        </span>
      </div>
      <div className="mt-3 space-y-3">
        {rows.map((r) => {
          const shown = future ? r.rest : r.eaten;
          const scale = Math.max(r.target ?? 0, r.eaten + r.rest, 1);
          const pct = (v: number) => `${(v / scale) * 100}%`;
          return (
            <div key={r.key}>
              <div className="flex items-baseline justify-between text-sm">
                <span className="font-medium">{r.label}</span>
                <span className="num text-ink-soft">
                  <span className="font-semibold text-ink">{shown}</span>
                  {r.target != null && <span className="text-ink-faint"> / {r.target}</span>} g
                  {!future && r.rest > 0 && <span className="text-ink-faint"> · +{r.rest} planned</span>}
                  {future && <span className="text-ink-faint"> planned</span>}
                </span>
              </div>
              <div className="relative mt-1.5 h-2 overflow-hidden rounded-full bg-ink/[.07]">
                <div className="absolute inset-y-0 left-0 rounded-full bg-fuel transition-[width] duration-700 ease-settle" style={{ width: pct(r.eaten) }} />
                <div
                  className="absolute inset-y-0 rounded-full bg-fuel/30 transition-[left,width] duration-700 ease-settle"
                  style={{ left: pct(r.eaten), width: pct(r.rest) }}
                />
                {r.target != null && (
                  <div className="absolute inset-y-0 w-0.5 bg-ink/40" style={{ left: `calc(${pct(r.target)} - 1px)` }} title={`Target ${r.target} g`} />
                )}
              </div>
            </div>
          );
        })}
      </div>
      {rows.every((r) => r.target == null) && (
        <p className="mt-3 text-[11px] text-ink-faint">No macro targets yet. Claude can set them in plan context.</p>
      )}
    </div>
  );
}
