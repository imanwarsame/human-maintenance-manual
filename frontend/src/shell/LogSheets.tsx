import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import Sheet from '../ui/Sheet.tsx';
import { PrimaryButton, Segmented, Stepper } from '../ui/controls.tsx';
import { Icon } from '../ui/icons.tsx';
import { useLogWater } from '../hooks/useToday.ts';
import { useAddMeal } from '../hooks/useMealsForDate.ts';
import { usePlanContext } from '../hooks/usePlanContext.ts';
import { useDeleteBodyWeight, useLogBodyWeight, useProgress } from '../hooks/useProgress.ts';
import { useUndoDelete } from '../ui/UndoToast.tsx';
import { addDays, atTime, todayStr, dayLabel } from '../lib/dates.ts';
import { tick } from '../lib/haptics.ts';
import type { CommonMeal, MealType } from '../types/index.ts';

export type LogKind = 'water' | 'meal' | 'weight';

interface LogContextValue {
  open: (kind: LogKind, date?: string) => void;
}

const LogContext = createContext<LogContextValue | null>(null);

export function useLog(): LogContextValue {
  const ctx = useContext(LogContext);
  if (!ctx) throw new Error('useLog must be used inside <LogProvider>');
  return ctx;
}

export function LogProvider({ children }: { children: React.ReactNode }) {
  const [kind, setKind] = useState<LogKind | null>(null);
  const [date, setDate] = useState(todayStr());
  const open = useCallback((k: LogKind, d?: string) => {
    setDate(d ?? todayStr());
    setKind(k);
  }, []);
  const close = useCallback(() => setKind(null), []);

  return (
    <LogContext.Provider value={{ open }}>
      {children}
      <Sheet open={kind === 'water'} onClose={close} title="Water">
        <WaterLog date={date} onDone={close} />
      </Sheet>
      <Sheet open={kind === 'meal'} onClose={close} title="Something you ate">
        <MealLog date={date} onDone={close} />
      </Sheet>
      <Sheet open={kind === 'weight'} onClose={close} title="Weigh-in">
        <WeightLog date={date} onDone={close} />
      </Sheet>
    </LogContext.Provider>
  );
}

const GLASSES = [
  { ml: 150, label: 'Sip' },
  { ml: 300, label: 'Glass' },
  { ml: 330, label: 'Can' },
  { ml: 500, label: 'Bottle' },
];

function WaterLog({ date, onDone }: { date: string; onDone: () => void }) {
  const { mutate, isPending } = useLogWater();
  const [ml, setMl] = useState(300);
  // An earlier day has no "now", so ask roughly when rather than invent it.
  const past = date < todayStr();
  const [mins, setMins] = useState(12 * 60);
  const at = `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
  function log(amount: number) {
    tick(14);
    mutate(past ? { amount_ml: amount, date, logged_at: atTime(date, at) } : { amount_ml: amount, date }, { onSuccess: onDone });
  }
  return (
    <div className="space-y-6">
      {past ? (
        <div className="space-y-3 rounded-2xl bg-mist p-4">
          <p className="text-sm text-ink-soft">{dayLabel(date)}. Roughly when?</p>
          <Stepper value={mins} onChange={setMins} step={15} min={0} max={1425} format={() => at} label="time" />
        </div>
      ) : (
        <p className="text-sm text-ink-soft">{dayLabel(date)}. Tap a vessel to log it straight away.</p>
      )}
      <div className="grid grid-cols-4 gap-2">
        {GLASSES.map((g, i) => (
          <button
            key={g.ml}
            onClick={() => log(g.ml)}
            disabled={isPending}
            className="press flex flex-col items-center gap-2 rounded-2xl bg-water/10 py-4 text-water disabled:opacity-50"
          >
            <span className="relative grid place-items-end overflow-hidden rounded-b-xl rounded-t-md border-2 border-current" style={{ width: 22 + i * 4, height: 26 + i * 6 }}>
              <span className="block w-full bg-current opacity-60" style={{ height: '65%' }} />
            </span>
            <span className="text-xs font-semibold text-ink">{g.label}</span>
            <span className="num text-[11px] text-ink-faint">{g.ml} ml</span>
          </button>
        ))}
      </div>
      <div className="rounded-2xl bg-mist p-4 space-y-4">
        <p className="eyebrow">Another amount</p>
        <Stepper value={ml} onChange={setMl} step={50} min={50} max={2000} format={(v) => `${v} ml`} label="water" />
        <PrimaryButton onClick={() => log(ml)} disabled={isPending}>
          Log {ml} ml
        </PrimaryButton>
      </div>
    </div>
  );
}

function guessMealType(): MealType {
  const h = new Date().getHours();
  if (h < 11) return 'breakfast';
  if (h < 15) return 'lunch';
  if (h < 17) return 'snack';
  return 'dinner';
}

function MealLog({ date, onDone }: { date: string; onDone: () => void }) {
  const { data, isLoading } = usePlanContext<CommonMeal[]>('common_meals');
  const { mutate, isPending } = useAddMeal();
  const [type, setType] = useState<MealType>(guessMealType);
  const meals = data?.value ?? [];

  return (
    <div className="space-y-5">
      <Segmented
        label="Meal"
        value={type}
        onChange={setType}
        size="sm"
        options={[
          { value: 'breakfast', label: 'Breakfast' },
          { value: 'lunch', label: 'Lunch' },
          { value: 'snack', label: 'Snack' },
          { value: 'dinner', label: 'Dinner' },
        ]}
      />
      {isLoading ? null : meals.length === 0 ? (
        <div className="rounded-2xl bg-mist p-5 text-sm text-ink-soft">
          <p className="font-semibold text-ink">No regular meals saved yet.</p>
          <p className="mt-1">
            Ask Claude to save your usual meals as <span className="font-mono text-xs">common_meals</span> in plan
            context and they'll appear here for one-tap logging.
          </p>
        </div>
      ) : (
        <ul className="space-y-2">
          {meals.map((m) => (
            <li key={m.name}>
              <button
                disabled={isPending}
                onClick={() => {
                  tick(14);
                  mutate(
                    {
                      date,
                      meal_type: type,
                      meal_name: m.name,
                      description: m.description,
                      kcal: m.kcal,
                      protein_g: m.protein_g,
                      carbs_g: m.carbs_g,
                      fat_g: m.fat_g,
                      prep_notes: m.prep_notes,
                    },
                    { onSuccess: onDone },
                  );
                }}
                className="press flex w-full items-center gap-4 rounded-2xl bg-mist px-4 py-3.5 text-left disabled:opacity-50"
              >
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-fuel/15 text-fuel">
                  <Icon name="meal" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{m.name}</span>
                  <span className="num block text-xs text-ink-faint">
                    {[m.kcal != null && `${m.kcal} kcal`, m.protein_g != null && `${m.protein_g} g protein`].filter(Boolean).join(' · ')}
                  </span>
                </span>
                <Icon name="plus" className="h-5 w-5 text-ink-faint" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-ink-faint">Adds it to {dayLabel(date).toLowerCase()} as eaten by you. You can mark it eaten from the plan.</p>
    </div>
  );
}

// One sheet for adding a weigh-in and for correcting one. It opens on a date;
// if there is already a weigh-in that day it loads it, so saving edits it rather
// than silently writing over it. Step the date back to fill in a missed day.
function WeightLog({ date: initialDate, onDone }: { date: string; onDone: () => void }) {
  const { data } = useProgress();
  const logs = data?.bodyWeight ?? [];
  const [date, setDate] = useState(initialDate);
  const existing = logs.find((l) => l.date === date) ?? null;
  const before = [...logs].reverse().find((l) => l.date < date) ?? logs[logs.length - 1] ?? null;
  const seed = existing ?? before;
  const lastFat = [...logs].reverse().find((l) => l.body_fat_pct != null)?.body_fat_pct ?? 20;
  const lastMuscle = [...logs].reverse().find((l) => l.muscle_mass_kg != null)?.muscle_mass_kg ?? 55;

  const [kg, setKg] = useState<number>(seed?.weight_kg ?? 75);
  const [fat, setFat] = useState<number | null>(existing ? existing.body_fat_pct : (before?.body_fat_pct ?? null));
  const [muscle, setMuscle] = useState<number | null>(existing ? existing.muscle_mass_kg : (before?.muscle_mass_kg ?? null));
  const { mutate, isPending } = useLogBodyWeight();
  const { mutate: deleteNow } = useDeleteBodyWeight();
  const { scheduleDelete } = useUndoDelete();

  // History may still be loading when the sheet opens: seed from it once it
  // lands, unless you have already started changing numbers.
  const touched = useRef(false);
  const seeded = useRef(logs.length > 0);
  useEffect(() => {
    if (seeded.current || touched.current || logs.length === 0) return;
    seeded.current = true;
    const e = logs.find((l) => l.date === date);
    const b = [...logs].reverse().find((l) => l.date < date) ?? logs[logs.length - 1];
    const src = e ?? b;
    setKg(src.weight_kg);
    setFat(src.body_fat_pct);
    setMuscle(src.muscle_mass_kg);
  }, [logs, date]);

  // Moving to another day loads that day's weigh-in if there is one.
  function moveTo(d: string) {
    tick(6);
    setDate(d);
    const e = logs.find((l) => l.date === d);
    if (e) {
      setKg(e.weight_kg);
      setFat(e.body_fat_pct);
      setMuscle(e.muscle_mass_kg);
    }
  }

  const today = todayStr();
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between rounded-full bg-mist p-1">
        <button className="press grid h-10 w-10 place-items-center rounded-full text-ink-soft" aria-label="Day before" onClick={() => moveTo(addDays(date, -1))}>
          <Icon name="back" className="h-5 w-5" />
        </button>
        <p className="text-center">
          <span key={date} className="block animate-appear font-semibold">{dayLabel(date)}</span>
          <span className="block text-[11px] text-ink-faint">{existing ? (existing.source === 'garmin' ? 'from your scale · editing' : 'editing') : 'new weigh-in'}</span>
        </p>
        <button
          className="press grid h-10 w-10 place-items-center rounded-full text-ink-soft disabled:opacity-30"
          aria-label="Day after"
          disabled={date >= today}
          onClick={() => moveTo(addDays(date, 1))}
        >
          <Icon name="chevron" className="h-5 w-5" />
        </button>
      </div>

      <div className="rounded-2xl bg-mist p-5">
        <Stepper
          value={kg}
          onChange={(v) => {
            touched.current = true;
            setKg(v);
          }}
          step={0.1}
          min={30}
          max={250}
          format={(v) => `${v.toFixed(1)} kg`}
          label="weight"
        />
        {!existing && before && (
          <p className="mt-3 text-center text-xs text-ink-faint">
            Previous: {before.weight_kg} kg, {dayLabel(before.date).toLowerCase()}
          </p>
        )}
      </div>

      <Optional
        label="Body fat"
        value={fat}
        onChange={(v) => {
          touched.current = true;
          setFat(v);
        }}
        suggest={lastFat}
        step={0.1}
        min={3}
        max={60}
        format={(v) => `${v.toFixed(1)}%`}
      />
      <Optional
        label="Muscle mass"
        value={muscle}
        onChange={(v) => {
          touched.current = true;
          setMuscle(v);
        }}
        suggest={lastMuscle}
        step={0.1}
        min={15}
        max={120}
        format={(v) => `${v.toFixed(1)} kg`}
      />

      {existing?.source === 'garmin' && (
        <p className="text-xs leading-relaxed text-ink-faint">
          This one came from your scale. Saving keeps your numbers and marks it as edited by you, so the next sync leaves it alone.
          Removing a recent one may bring it back on the next sync if it is still in intervals.icu; editing it is safer.
        </p>
      )}

      <PrimaryButton
        disabled={isPending}
        onClick={() => {
          tick(14);
          mutate({ date, weight_kg: kg, body_fat_pct: fat, muscle_mass_kg: muscle }, { onSuccess: onDone });
        }}
      >
        {existing ? 'Save changes' : `Save ${dayLabel(date).toLowerCase()}'s weigh-in`}
      </PrimaryButton>

      {existing && (
        <button
          className="block w-full py-2 text-center text-sm font-semibold text-alarm"
          onClick={() => {
            scheduleDelete({ id: `weigh-in-${date}`, message: `Removed ${dayLabel(date).toLowerCase()}'s weigh-in`, run: () => deleteNow(date) });
            onDone();
          }}
        >
          Remove this weigh-in
        </button>
      )}
    </div>
  );
}

function Optional({
  label,
  value,
  onChange,
  suggest,
  step,
  min,
  max,
  format,
}: {
  label: string;
  value: number | null;
  onChange: (v: number | null) => void;
  suggest: number;
  step: number;
  min: number;
  max: number;
  format: (v: number) => string;
}) {
  return (
    <div className="rounded-2xl bg-mist p-5 space-y-3">
      <div className="flex items-center justify-between">
        <p className="eyebrow">{label} (optional)</p>
        {value != null && (
          <button className="text-xs font-semibold text-ink-faint" onClick={() => onChange(null)}>
            Clear
          </button>
        )}
      </div>
      {value == null ? (
        <button className="press w-full rounded-full bg-cloud py-3 text-sm font-semibold text-ink-soft" onClick={() => onChange(suggest)}>
          Add {label.toLowerCase()}
        </button>
      ) : (
        <Stepper value={value} onChange={(v) => onChange(v)} step={step} min={min} max={max} format={format} label={label.toLowerCase()} />
      )}
    </div>
  );
}
