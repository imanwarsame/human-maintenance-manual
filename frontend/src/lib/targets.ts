import { usePlanContext } from '../hooks/usePlanContext.ts';
import type { Activity, MacroTargets } from '../types/index.ts';

export const DEFAULT_WATER_ML = 3000;

// Rest-ish sessions don't make a training day for fuel targets.
const LIGHT_TYPES = new Set(['rest', 'mobility', 'cycling']);

export function isTrainingDay(activities: Activity[]): boolean {
  return activities.some((a) => !LIGHT_TYPES.has(a.type.toLowerCase()));
}

export function useWaterTarget(): number {
  const { data } = usePlanContext<number>('hydration_target_ml');
  return (data?.value as number | undefined) ?? DEFAULT_WATER_ML;
}

export interface FuelTargets {
  kcal: number | null;
  protein_g: number | null;
  carbs_g: number | null;
  fat_g: number | null;
}

/** Calorie and macro targets for a training or rest day, as Claude last set them. */
export function useFuelTargets(training: boolean): FuelTargets {
  const { data: macro } = usePlanContext<MacroTargets>('macro_targets');
  const { data: cal } = usePlanContext<{ training: number; rest: number }>('calorie_targets');
  const day = macro?.value ? (training ? macro.value.training : macro.value.rest) : null;
  const kcal = day?.kcal ?? (cal?.value ? (training ? cal.value.training : cal.value.rest) : null);
  return {
    kcal: kcal ?? null,
    protein_g: day?.protein_g ?? null,
    carbs_g: day?.carbs_g ?? null,
    fat_g: day?.fat_g ?? null,
  };
}
