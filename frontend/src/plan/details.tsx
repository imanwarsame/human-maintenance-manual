import { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import Sheet from '../ui/Sheet.tsx';
import Provenance, { sourceLabel, sourceToKind } from '../ui/Provenance.tsx';
import { PrimaryButton, Stepper } from '../ui/controls.tsx';
import { Icon, activityIcon } from '../ui/icons.tsx';
import { useUndoDelete } from '../ui/UndoToast.tsx';
import { useMarkMealEaten, useUnmarkMealEaten, useUpdateMeal } from '../hooks/useToday.ts';
import { useDeleteMeal } from '../hooks/useMealsForDate.ts';
import { useDismissPlannedActivity } from '../hooks/useActivities.ts';
import { useUpdateExerciseWeights } from '../hooks/useExerciseWeights.ts';
import { api } from '../api/client.ts';
import { atTime, clock, dayLabel, hhmm, todayStr } from '../lib/dates.ts';
import { tick } from '../lib/haptics.ts';
import Burst from '../ui/Burst.tsx';
import type { Activity, Exercise, MealPlan } from '../types/index.ts';

const MEAL_NAME: Record<string, string> = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snack: 'Snack' };
const SLOT: Record<string, string> = { breakfast: '08:00', lunch: '13:00', snack: '16:00', dinner: '19:00' };

export function titleCase(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function minsToHHMM(m: number): string {
  const h = Math.floor(m / 60);
  return `${String(h).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}
function hhmmToMins(s: string): number {
  const [h, m] = s.split(':').map(Number);
  return h * 60 + m;
}

/** Opens a meal or a session in a sheet. Keep one per screen. */
export function DetailSheets({
  meal,
  activity,
  onClose,
}: {
  meal: MealPlan | null;
  activity: Activity | null;
  onClose: () => void;
}) {
  return (
    <>
      <Sheet open={meal !== null} onClose={onClose} title={meal ? MEAL_NAME[meal.meal_type] : undefined}>
        {meal && <MealDetail meal={meal} onDone={onClose} />}
      </Sheet>
      <Sheet
        open={activity !== null}
        onClose={onClose}
        title={activity ? `${titleCase(activity.type)}${activity.is_planned ? ' · planned' : ''}` : undefined}
      >
        {activity && <SessionDetail activity={activity} onDone={onClose} />}
      </Sheet>
    </>
  );
}

function Macro({ label, value, unit }: { label: string; value: number | null; unit: string }) {
  if (value == null) return null;
  return (
    <div className="rounded-2xl bg-mist px-3 py-3 text-center">
      <p className="num font-display text-xl font-semibold">
        {Math.round(value)}
        <span className="ml-0.5 text-xs font-medium text-ink-faint">{unit}</span>
      </p>
      <p className="text-[11px] text-ink-faint">{label}</p>
    </div>
  );
}

function MealDetail({ meal, onDone }: { meal: MealPlan; onDone: () => void }) {
  const { mutate: markEaten, isPending } = useMarkMealEaten();
  const { mutate: deleteNow } = useDeleteMeal();
  const { scheduleDelete } = useUndoDelete();
  const today = todayStr();
  const future = meal.date > today;
  const eaten = meal.completion !== null;
  const initial = eaten ? hhmm(meal.completion!.eaten_at) : meal.date === today ? hhmm(new Date().toISOString()) : SLOT[meal.meal_type] ?? '12:00';
  const [mins, setMins] = useState(hhmmToMins(initial));
  const [pickTime, setPickTime] = useState(eaten);
  const [editing, setEditing] = useState(false);
  const { mutate: unmark, isPending: unmarking } = useUnmarkMealEaten();

  function save(at?: string) {
    tick(16);
    markEaten({ mealId: meal.id, eaten_at: at ?? atTime(meal.date, minsToHHMM(mins)) }, { onSuccess: onDone });
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="font-display text-2xl font-semibold leading-tight">{meal.meal_name}</p>
        {meal.description && <p className="mt-1 text-sm text-ink-soft">{meal.description}</p>}
        <div className="mt-2 flex items-center gap-3">
          <Provenance
            kind={meal.created_by === 'claude' ? 'claude' : 'manual'}
            label={meal.created_by === 'claude' ? 'Planned by Claude' : 'Added by you'}
          />
          <span className="text-xs text-ink-faint">{dayLabel(meal.date)}</span>
        </div>
      </div>

      {editing ? (
        <EditMeal meal={meal} onDone={() => setEditing(false)} />
      ) : (
        <div>
          <div className="grid grid-cols-4 gap-2">
            <Macro label="kcal" value={meal.kcal} unit="" />
            <Macro label="protein" value={meal.protein_g} unit="g" />
            <Macro label="carbs" value={meal.carbs_g} unit="g" />
            <Macro label="fat" value={meal.fat_g} unit="g" />
          </div>
          <button className="mt-2 text-sm font-semibold text-sun" onClick={() => setEditing(true)}>
            {eaten ? 'Ate a different amount? Edit' : 'Edit name or amounts'}
          </button>
        </div>
      )}

      {meal.prep_notes && (
        <div className="rounded-2xl bg-fuel/10 p-4 text-sm text-ink-soft">
          <p className="eyebrow mb-1 text-fuel">Prep</p>
          {meal.prep_notes}
        </div>
      )}

      {future ? (
        <p className="rounded-2xl bg-mist p-4 text-sm text-ink-soft">Planned for {dayLabel(meal.date).toLowerCase()}. You can tick it off on the day.</p>
      ) : (
        <div className="space-y-3">
          {eaten && (
            <p className="text-sm text-ink-soft">
              Eaten at <span className="num font-semibold text-ink">{clock(meal.completion!.eaten_at)}</span>. Adjust the time if that's not right.
            </p>
          )}
          {eaten && (
            <button
              className="text-sm font-semibold text-ink-soft disabled:opacity-40"
              disabled={unmarking}
              onClick={() => {
                tick(10);
                unmark(meal.id, { onSuccess: onDone });
              }}
            >
              Didn't eat it after all
            </button>
          )}
          {pickTime ? (
            <div className="space-y-3 rounded-2xl bg-mist p-4">
              <Stepper value={mins} onChange={setMins} step={15} min={0} max={1425} format={minsToHHMM} label="time eaten" />
              <PrimaryButton onClick={() => save()} disabled={isPending}>
                {eaten ? 'Save new time' : `Ate it at ${minsToHHMM(mins)}`}
              </PrimaryButton>
            </div>
          ) : (
            <>
              <PrimaryButton
                onClick={() => save(meal.date === today ? new Date().toISOString() : atTime(meal.date, SLOT[meal.meal_type] ?? '12:00'))}
                disabled={isPending}
              >
                {meal.date === today ? 'I ate this just now' : `I ate this (around ${SLOT[meal.meal_type] ?? '12:00'})`}
              </PrimaryButton>
              <button className="press w-full rounded-full py-3 text-sm font-semibold text-ink-soft" onClick={() => setPickTime(true)}>
                At a different time
              </button>
            </>
          )}
        </div>
      )}

      <button
        className="press w-full rounded-full py-3 text-sm font-semibold text-alarm"
        onClick={() => {
          onDone();
          scheduleDelete({ id: meal.id, message: `Removed ${meal.meal_name}`, run: () => deleteNow(meal.id) });
        }}
      >
        Remove this meal
      </button>
    </div>
  );
}

// Change what a meal was: its name and amounts, e.g. a bigger portion than
// planned. Only what was changed is sent, so an unknown amount stays unknown
// rather than turning into a zero.
function EditMeal({ meal, onDone }: { meal: MealPlan; onDone: () => void }) {
  const { mutate, isPending } = useUpdateMeal();
  const [name, setName] = useState(meal.meal_name);
  const [kcal, setKcal] = useState(meal.kcal ?? 0);
  const [protein, setProtein] = useState(meal.protein_g ?? 0);
  const [carbs, setCarbs] = useState(meal.carbs_g ?? 0);
  const [fat, setFat] = useState(meal.fat_g ?? 0);
  // Scale everything at once, for "I had about half" or "a double portion".
  function scale(f: number) {
    tick(8);
    setKcal((v) => Math.round(v * f));
    setProtein((v) => Math.round(v * f));
    setCarbs((v) => Math.round(v * f));
    setFat((v) => Math.round(v * f));
  }
  return (
    <div className="space-y-4 rounded-2xl bg-mist p-4 animate-appear">
      <label className="block">
        <span className="eyebrow">Name</span>
        <input className="field mt-1 bg-cloud" value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <div className="flex gap-2">
        {[
          { f: 0.5, l: '½' },
          { f: 0.75, l: '¾' },
          { f: 1.25, l: '1¼' },
          { f: 1.5, l: '1½' },
          { f: 2, l: '2×' },
        ].map((p) => (
          <button key={p.l} className="press flex-1 rounded-full bg-cloud py-2 text-sm font-semibold text-ink-soft" onClick={() => scale(p.f)}>
            {p.l}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        {[
          { l: 'kcal', v: kcal, set: setKcal },
          { l: 'protein g', v: protein, set: setProtein },
          { l: 'carbs g', v: carbs, set: setCarbs },
          { l: 'fat g', v: fat, set: setFat },
        ].map((f) => (
          <label key={f.l} className="rounded-2xl bg-cloud px-3 py-2">
            <span className="block text-[11px] text-ink-faint">{f.l}</span>
            <input
              type="number"
              inputMode="numeric"
              min={0}
              className="num w-full bg-transparent font-display text-2xl font-semibold outline-none"
              value={f.v}
              onChange={(e) => f.set(Math.max(0, Math.round(Number(e.target.value) || 0)))}
            />
          </label>
        ))}
      </div>
      <div className="flex gap-2">
        <button className="press flex-1 rounded-full py-3 text-sm font-semibold text-ink-soft" onClick={onDone}>
          Cancel
        </button>
        <div className="flex-[2]">
          <PrimaryButton
            disabled={isPending || !name.trim()}
            onClick={() => {
              tick(14);
              const changed = (now: number, was: number | null) => now !== (was ?? 0);
              mutate(
                {
                  id: meal.id,
                  ...(name.trim() !== meal.meal_name && { meal_name: name.trim() }),
                  ...(changed(kcal, meal.kcal) && { kcal }),
                  ...(changed(protein, meal.protein_g) && { protein_g: protein }),
                  ...(changed(carbs, meal.carbs_g) && { carbs_g: carbs }),
                  ...(changed(fat, meal.fat_g) && { fat_g: fat }),
                },
                { onSuccess: onDone },
              );
            }}
          >
            Save
          </PrimaryButton>
        </div>
      </div>
    </div>
  );
}

function formatDuration(secs: number): string {
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = Math.round(secs % 60);
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
}
function pace(speedMs: number): string {
  const spk = 1000 / speedMs;
  return `${Math.floor(spk / 60)}:${String(Math.round(spk % 60)).padStart(2, '0')}`;
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-mist px-4 py-3">
      <p className="num font-display text-xl font-semibold">{value}</p>
      <p className="text-[11px] text-ink-faint">{label}</p>
    </div>
  );
}

function SessionDetail({ activity: a, onDone }: { activity: Activity; onDone: () => void }) {
  const { mutate: deleteNow } = useDismissPlannedActivity();
  const { scheduleDelete } = useUndoDelete();
  const raw = a.raw_json;
  const stats: { label: string; value: string }[] = [];
  const secs = raw?.moving_time ?? (a.duration_mins != null ? a.duration_mins * 60 : null);
  if (secs) stats.push({ label: a.is_planned ? 'planned time' : 'moving time', value: formatDuration(secs) });
  if (a.distance_km) stats.push({ label: 'distance', value: `${a.distance_km} km` });
  if (raw?.average_speed) stats.push({ label: 'pace /km', value: pace(raw.average_speed) });
  if (a.avg_hr) stats.push({ label: 'avg heart rate', value: `${a.avg_hr} bpm` });
  if (raw?.calories) stats.push({ label: 'energy', value: `${Math.round(raw.calories)} kcal` });
  if (raw?.total_elevation_gain) stats.push({ label: 'climb', value: `${Math.round(raw.total_elevation_gain)} m` });
  const fiveK = raw?.best_efforts?.find((e) => e.name === '5k');
  if (fiveK) stats.push({ label: 'best 5 km', value: formatDuration(fiveK.elapsed_time) });

  const run = raw?.run_plan;
  const synced = !a.is_planned && a.source !== 'manual';

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-4">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-effort/15 text-effort">
          <Icon name={activityIcon(a.type)} className="h-6 w-6" />
        </span>
        <div className="min-w-0">
          <p className="text-sm text-ink-soft">
            {dayLabel(a.date)}
            {raw?.start_date_local && <> · started {clock(raw.start_date_local)}</>}
          </p>
          <div className="mt-1">
            {a.is_planned ? (
              <Provenance kind="claude" label="Planned by Claude" />
            ) : (
              <Provenance kind={sourceToKind(a.source)} label={a.source === 'manual' ? 'Logged by you' : `Synced from ${sourceLabel(a.source)}`} />
            )}
          </div>
        </div>
      </div>

      {a.notes && <p className="text-[15px] leading-relaxed text-ink-soft">{a.notes}</p>}

      {run && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <Stat label="distance" value={`${run.total_distance_km} km`} />
            <Stat label="target pace /km" value={run.target_pace_min_per_km} />
          </div>
          {run.intervals && run.intervals.length > 0 && (
            <ol className="space-y-1.5">
              {run.intervals.map((seg, i) => (
                <li key={i} className="flex items-center gap-3 rounded-2xl bg-mist px-4 py-2.5 text-sm">
                  <span className={`h-2 w-2 rounded-full ${seg.type === 'interval' ? 'bg-effort' : 'bg-ink-ghost'}`} />
                  <span className="flex-1 font-medium">
                    {seg.repeats && seg.repeats > 1 ? `${seg.repeats} × ` : ''}
                    {seg.type === 'warmup' ? 'Warm-up' : seg.type === 'cooldown' ? 'Cool-down' : titleCase(seg.type)}
                  </span>
                  <span className="num text-ink-soft">
                    {seg.distance_km} km @ {seg.pace_min_per_km}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}

      {stats.length > 0 && !run && (
        <div className="grid grid-cols-2 gap-2">
          {stats.map((s) => (
            <Stat key={s.label} {...s} />
          ))}
        </div>
      )}

      {raw?.exercises && raw.exercises.length > 0 && <ExerciseList activity={a} exercises={raw.exercises} />}

      <button
        className="press w-full rounded-full py-3 text-sm font-semibold text-alarm"
        onClick={() => {
          onDone();
          scheduleDelete({
            id: a.id,
            message: a.is_planned ? `Removed planned ${a.type}` : `Deleted ${a.type}`,
            note: synced ? 'The next sync may import it again.' : undefined,
            run: () => deleteNow(a.id),
          });
        }}
      >
        {a.is_planned ? 'Remove from plan' : 'Delete this session'}
      </button>
    </div>
  );
}

// Tap a lift to tick it off. Tap its numbers to adjust sets, reps or weight;
// a changed weight also becomes the remembered working weight for that lift.
function ExerciseList({ activity, exercises }: { activity: Activity; exercises: Exercise[] }) {
  const qc = useQueryClient();
  const { mutate: rememberWeights } = useUpdateExerciseWeights();
  const [list, setList] = useState<Exercise[]>(exercises);
  const [editing, setEditing] = useState<number | null>(null);
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null);
  const weightTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const done = list.filter((e) => e.completed).length;
  const allDone = list.length > 0 && done === list.length;

  // The list updates at once; the save waits for a pause in tapping so a run
  // of stepper presses becomes one request.
  function persist(next: Exercise[]) {
    setList(next);
    if (pending.current) clearTimeout(pending.current);
    pending.current = setTimeout(() => {
      api
        .patch(`/api/activities/${activity.id}`, { exercises: next })
        .then(() => {
          qc.invalidateQueries({ queryKey: ['activities'] });
          qc.invalidateQueries({ queryKey: ['today'] });
        })
        .catch(() => {});
    }, 500);
  }

  function rememberWeight(name: string, kg: number) {
    if (weightTimer.current) clearTimeout(weightTimer.current);
    weightTimer.current = setTimeout(() => rememberWeights([{ exercise_name: name, weight_kg: kg }]), 800);
  }

  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between">
        <p className="eyebrow">Lifts</p>
        <p key={String(allDone)} className={`num text-xs font-semibold ${allDone ? 'text-sun animate-pop' : 'text-ink-faint'}`}>
          {allDone ? 'All done' : `${done} of ${list.length} done`}
        </p>
      </div>
      <div className="relative">
        <div className="h-1.5 overflow-hidden rounded-full bg-ink/[.07]">
          <div
            className="h-full rounded-full bg-sun transition-[width] duration-700"
            style={{ width: `${(done / list.length) * 100}%`, transitionTimingFunction: 'cubic-bezier(0.34,1.3,0.5,1)' }}
          />
        </div>
        <Burst fire={allDone} count={18} spread={70} />
      </div>
      <ul className="space-y-2 pt-1">
        {list.map((ex, i) => (
          <li key={`${ex.name}-${i}`} className="rounded-2xl bg-mist">
            <div className="flex items-center gap-3 px-3 py-2.5">
              <button
                onClick={() => {
                  tick(ex.completed ? 6 : 16);
                  persist(list.map((e, j) => (j === i ? { ...e, completed: !e.completed, skipped: false } : e)));
                }}
                aria-pressed={!!ex.completed}
                aria-label={`${ex.name}: ${ex.completed ? 'done' : 'not done'}`}
                className={`press relative grid h-9 w-9 shrink-0 place-items-center rounded-full border-2 transition-colors duration-300 ${
                  ex.completed ? 'border-sun bg-sun text-on-sun' : 'border-ink/15 text-transparent'
                }`}
              >
                {ex.completed && (
                  <span className="animate-nudge">
                    <Icon name="check" className="h-4 w-4" strokeWidth={3} />
                  </span>
                )}
                <Burst fire={!!ex.completed} count={8} spread={24} />
              </button>
              <span className={`flex-1 text-sm font-semibold transition-colors ${ex.completed ? 'text-ink-faint' : ''}`}>{ex.name}</span>
              <button
                onClick={() => setEditing(editing === i ? null : i)}
                className="press num rounded-full bg-cloud px-3 py-1.5 text-sm font-semibold text-ink-soft"
                aria-expanded={editing === i}
                aria-label={`Adjust ${ex.name}`}
              >
                {ex.sets}×{ex.reps}
                {ex.weight_kg ? <span className="text-ink"> · {ex.weight_kg} kg</span> : null}
              </button>
            </div>
            {editing === i && (
              <div className="space-y-4 border-t hairline px-4 py-4 animate-appear">
                <Stepper value={ex.sets} onChange={(v) => persist(list.map((e, j) => (j === i ? { ...e, sets: v } : e)))} step={1} min={1} max={20} format={(v) => `${v} sets`} label="sets" />
                <Stepper value={ex.reps} onChange={(v) => persist(list.map((e, j) => (j === i ? { ...e, reps: v } : e)))} step={1} min={1} max={50} format={(v) => `${v} reps`} label="reps" />
                <Stepper
                  value={ex.weight_kg ?? 0}
                  onChange={(v) => {
                    persist(list.map((e, j) => (j === i ? { ...e, weight_kg: v } : e)));
                    if (v > 0) rememberWeight(ex.name, v);
                  }}
                  step={2.5}
                  min={0}
                  max={400}
                  format={(v) => (v ? `${v} kg` : 'bodyweight')}
                  label="weight"
                />
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
