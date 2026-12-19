import { useState } from 'react';
import type { MealPlan } from '../types/index.ts';
import { useMarkMealEaten } from '../hooks/useToday.ts';
import Provenance from './Provenance.tsx';

const MEAL_LABELS: Record<string, string> = {
  breakfast: 'Breakfast',
  lunch:     'Lunch',
  dinner:    'Dinner',
  snack:     'Snack',
};

// When ticking off a meal on a past day, "now" would land on the wrong date, so
// default to a typical time for that meal. The time is editable afterwards.
const DEFAULT_EATEN_TIME: Record<string, string> = {
  breakfast: '08:00',
  lunch:     '13:00',
  dinner:    '19:00',
  snack:     '16:00',
};

interface Props {
  meal: MealPlan;
  /** True on days that haven't happened yet: nothing can have been eaten. */
  readOnly?: boolean;
  /** The day being viewed is before today: tick-offs need an explicit time. */
  isPast?: boolean;
  onDelete?: (id: string) => void;
}

function toTimeInputValue(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function buildEatenAt(date: string, timeStr: string): string {
  const [hours, minutes] = timeStr.split(':').map(Number);
  const d = new Date(`${date}T00:00:00`);
  d.setHours(hours, minutes, 0, 0);
  return d.toISOString();
}

export default function MealPlanCard({ meal, readOnly = false, isPast = false, onDelete }: Props) {
  const [localEaten, setLocalEaten] = useState(false);
  const [editingTime, setEditingTime] = useState(false);
  const { mutate: markEaten, isPending } = useMarkMealEaten();
  const isEaten = meal.completion !== null || localEaten;

  return (
    <div
      className={`rounded-xl border p-4 transition-all duration-200 ${
        isEaten
          ? 'bg-brand-500/[.05] border-brand-500/20'
          : 'bg-surface-1 border-white/[.07]'
      }`}
    >
      <div className="flex items-start gap-3">
        <button
          onClick={() => {
            if (!isEaten && !readOnly) {
              setLocalEaten(true);
              markEaten(
                isPast
                  ? { mealId: meal.id, eaten_at: buildEatenAt(meal.date, DEFAULT_EATEN_TIME[meal.meal_type] ?? '12:00') }
                  : { mealId: meal.id },
              );
            }
          }}
          disabled={isPending || isEaten || readOnly}
          aria-label={isEaten ? 'Eaten' : `Mark ${meal.meal_name} as eaten`}
          className={`mt-0.5 w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-all duration-200 ${
            isEaten
              ? 'border-brand-500 bg-brand-500 scale-100'
              : readOnly
              ? 'border-white/[.12] cursor-default'
              : 'border-white/[.2] hover:border-brand-500 active:scale-90'
          }`}
        >
          {isEaten && (
            <span className="text-surface-0 text-[11px] leading-none font-bold animate-fade-in">✓</span>
          )}
        </button>

        <div className="flex-1 min-w-0">
          <div className="flex items-baseline justify-between gap-2">
            <p className={`text-sm font-semibold transition-colors ${isEaten ? 'text-ink-tertiary line-through' : 'text-ink-primary'}`}>
              {meal.meal_name}
            </p>
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-xs text-ink-muted">{MEAL_LABELS[meal.meal_type]}</span>
              <Provenance
                kind={meal.created_by === 'claude' ? 'claude' : 'manual'}
                glyphOnly
                detail={meal.created_by === 'claude' ? 'Planned by Claude via MCP' : 'Added by you'}
              />
              {onDelete && (
                <button
                  onClick={() => onDelete(meal.id)}
                  className="text-ink-muted hover:text-red-400 transition-colors text-sm leading-none active:scale-90 p-2 -m-2"
                  aria-label={`Delete ${meal.meal_name}`}
                >
                  ✕
                </button>
              )}
            </div>
          </div>
          {meal.description && (
            <p className="text-xs text-ink-tertiary mt-0.5">{meal.description}</p>
          )}
          <div className="flex gap-3 mt-1 text-xs text-ink-muted num">
            {meal.kcal != null && <span>{meal.kcal} kcal</span>}
            {meal.protein_g != null && <span>{meal.protein_g}g protein</span>}
            {meal.carbs_g != null && <span>{meal.carbs_g}g carbs</span>}
            {meal.fat_g != null && <span>{meal.fat_g}g fat</span>}
          </div>
          {meal.prep_notes && (
            <p className="text-xs text-ink-muted mt-1 italic">{meal.prep_notes}</p>
          )}
          {isEaten && meal.completion && (
            readOnly ? (
              <p className="text-xs text-brand-500 mt-1 num animate-fade-in">
                Eaten at {new Date(meal.completion.eaten_at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
              </p>
            ) : editingTime ? (
              <input
                type="time"
                defaultValue={toTimeInputValue(meal.completion.eaten_at)}
                autoFocus
                onBlur={() => setEditingTime(false)}
                onChange={(e) => {
                  if (e.target.value) {
                    markEaten({ mealId: meal.id, eaten_at: buildEatenAt(meal.date, e.target.value) });
                  }
                }}
                className="text-xs bg-surface-2 border border-white/[.09] rounded px-1.5 py-0.5 text-ink-primary mt-1 num focus:outline-none focus:ring-1 focus:ring-brand-500/50"
              />
            ) : (
              <button
                onClick={() => setEditingTime(true)}
                className="text-xs text-brand-500 mt-1 num animate-fade-in hover:underline"
              >
                Eaten at {new Date(meal.completion.eaten_at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
              </button>
            )
          )}
        </div>
      </div>
    </div>
  );
}
