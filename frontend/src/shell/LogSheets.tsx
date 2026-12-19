import { createContext, useCallback, useContext, useState } from 'react';
import Sheet from '../ui/Sheet.tsx';
import { PrimaryButton, Segmented, Stepper } from '../ui/controls.tsx';
import { Icon } from '../ui/icons.tsx';
import { useLogWater } from '../hooks/useToday.ts';
import { useAddMeal } from '../hooks/useMealsForDate.ts';
import { usePlanContext } from '../hooks/usePlanContext.ts';
import { useLogBodyWeight, useProgress } from '../hooks/useProgress.ts';
import { todayStr, dayLabel } from '../lib/dates.ts';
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
  { ml: 250, label: 'Glass' },
  { ml: 330, label: 'Can' },
  { ml: 500, label: 'Bottle' },
];

function WaterLog({ date, onDone }: { date: string; onDone: () => void }) {
  const { mutate, isPending } = useLogWater();
  const [ml, setMl] = useState(250);
  function log(amount: number) {
    tick(14);
    mutate({ amount_ml: amount, date }, { onSuccess: onDone });
  }
  return (
    <div className="space-y-6">
      <p className="text-sm text-ink-soft">{dayLabel(date)}. Tap a vessel to log it straight away.</p>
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

function WeightLog({ date, onDone }: { date: string; onDone: () => void }) {
  const { data } = useProgress();
  const last = data?.bodyWeight?.[data.bodyWeight.length - 1];
  const [kg, setKg] = useState<number>(last?.weight_kg ?? 75);
  const [fat, setFat] = useState<number | null>(last?.body_fat_pct ?? null);
  const { mutate, isPending } = useLogBodyWeight();
  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-mist p-5">
        <Stepper value={kg} onChange={setKg} step={0.1} min={30} max={250} format={(v) => `${v.toFixed(1)} kg`} label="weight" />
        {last && <p className="mt-3 text-center text-xs text-ink-faint">Last: {last.weight_kg} kg</p>}
      </div>
      <div className="rounded-2xl bg-mist p-5 space-y-3">
        <div className="flex items-center justify-between">
          <p className="eyebrow">Body fat (optional)</p>
          {fat != null && (
            <button className="text-xs font-semibold text-ink-faint" onClick={() => setFat(null)}>
              Clear
            </button>
          )}
        </div>
        {fat == null ? (
          <button className="press w-full rounded-full bg-cloud py-3 text-sm font-semibold text-ink-soft" onClick={() => setFat(18)}>
            Add body fat
          </button>
        ) : (
          <Stepper value={fat} onChange={setFat} step={0.1} min={3} max={60} format={(v) => `${v.toFixed(1)}%`} label="body fat" />
        )}
      </div>
      <PrimaryButton
        disabled={isPending}
        onClick={() => {
          tick(14);
          mutate({ date, weight_kg: kg, body_fat_pct: fat }, { onSuccess: onDone });
        }}
      >
        Save {dayLabel(date).toLowerCase()}'s weigh-in
      </PrimaryButton>
    </div>
  );
}
