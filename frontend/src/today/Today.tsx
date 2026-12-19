import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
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
import { useToday, useCoachingNote, useWeeklyNote, useLogWater, useMarkMealEaten } from '../hooks/useToday.ts';
import { useWaterTarget, useFuelTargets, isTrainingDay } from '../lib/targets.ts';
import { phaseAt } from '../lib/sky.ts';
import { todayStr } from '../lib/dates.ts';
import { tick } from '../lib/haptics.ts';
import { Count, useArrived } from '../lib/motion.tsx';
import type { Activity, MealPlan, TodaySummary } from '../types/index.ts';

const GREETING = { dawn: 'Good morning', day: 'Good afternoon', dusk: 'Good evening', night: 'Still up?' } as const;
const MEAL_ORDER = ['breakfast', 'lunch', 'snack', 'dinner'];

export default function Today() {
  const { data: today, isLoading } = useToday();
  const [meal, setMeal] = useState<MealPlan | null>(null);
  const [activity, setActivity] = useState<Activity | null>(null);
  const phase = phaseAt();
  const h = new Date().getHours();
  const greeting = phase === 'day' && h < 12 ? 'Good morning' : GREETING[phase];
  const date = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <div className="stagger">
      <PageHeader eyebrow={date} title={greeting} />
      <div className="-mt-3 mb-4">
        <FreshnessLine />
      </div>

      {isLoading || !today ? (
        <Skeleton className="mx-auto aspect-square w-full max-w-[22rem] !rounded-full" />
      ) : (
        <TodayDial today={today} onOpenMeal={setMeal} onOpenActivity={setActivity} />
      )}

      <div className="mt-8 space-y-4 stagger">
        <Condition />
        <ClaudeNote />
        {today && <StillToDo today={today} onOpenMeal={setMeal} onOpenActivity={setActivity} />}
        {today && <Fuel today={today} />}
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

function TodayDial({
  today,
  onOpenMeal,
  onOpenActivity,
}: {
  today: TodaySummary;
  onOpenMeal: (m: MealPlan) => void;
  onOpenActivity: (a: Activity) => void;
}) {
  const target = useWaterTarget();
  const { open } = useLog();
  const { mutate: logWater } = useLogWater();
  const qc = useQueryClient();
  // Taps land instantly; the server catches up behind them.
  const [extra, setExtra] = useState(0);
  const settled = useRef(today.hydration.total_ml);
  useEffect(() => {
    if (today.hydration.total_ml !== settled.current) {
      settled.current = today.hydration.total_ml;
      setExtra(0);
    }
  }, [today.hydration.total_ml]);

  return (
    <>
      <DayDial
        meals={today.meals}
        activities={today.activities}
        water={today.hydration.logs}
        waterMl={today.hydration.total_ml + extra}
        targetMl={target}
        onAddWater={() => {
          setExtra((e) => e + 250);
          logWater(
            { amount_ml: 250, date: todayStr() },
            { onError: () => setExtra((e) => e - 250), onSettled: () => qc.invalidateQueries({ queryKey: ['today'] }) },
          );
        }}
        onMoreWater={() => open('water')}
        onOpenMeal={onOpenMeal}
        onOpenActivity={onOpenActivity}
      />
      <ul className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1 text-[11px] text-ink-faint" aria-label="Dial key">
        <li className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-sun" />now</li>
        <li className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-fuel" />eaten</li>
        <li className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full border-2 border-dashed border-fuel" />planned</li>
        <li className="flex items-center gap-1.5"><span className="h-1.5 w-4 rounded-full bg-effort" />session</li>
        <li className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-water" />water</li>
        <li className="flex items-center gap-1.5"><span className="h-1.5 w-4 rounded-full bg-rest/25" />night, 21:00–06:00</li>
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

function Row({ icon, hue, title, detail }: { icon: Parameters<typeof Icon>[0]['name']; hue: 'fuel' | 'effort'; title: string; detail: string }) {
  return (
    <div className="pebble flex items-center gap-4 px-4 py-3.5">
      <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-full ${hue === 'fuel' ? 'bg-fuel/15 text-fuel' : 'bg-effort/15 text-effort'}`}>
        <Icon name={icon} className="h-[22px] w-[22px]" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{title}</span>
        {detail && <span className="num block truncate text-xs text-ink-faint">{detail}</span>}
      </span>
      <Provenance kind="claude" glyphOnly detail="Planned by Claude" />
    </div>
  );
}

function Fuel({ today }: { today: TodaySummary }) {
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
        <p className="eyebrow">Fuel so far</p>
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
