import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client.ts';
import type { TodaySummary, CoachingNote } from '../types/index.ts';
import { todayStr } from '../lib/dates.ts';

/**
 * Everything on one day: water, meals and sessions. Keys sit under ['today']
 * so every mutation that refreshes today refreshes the other days too.
 */
export function useDay(date: string) {
  return useQuery({
    queryKey: ['today', date],
    queryFn: () => api.get<TodaySummary>(`/api/today?date=${date}`),
  });
}

export function useToday() {
  return useDay(todayStr());
}

export function useCoachingNote() {
  return useQuery({
    queryKey: ['coaching-note-today'],
    queryFn: () => api.get<CoachingNote | null>('/api/coaching-note/today'),
  });
}

export function useWeeklyNote() {
  return useQuery({
    queryKey: ['coaching-note-weekly'],
    queryFn: () => api.get<CoachingNote | null>('/api/coaching-note/weekly'),
  });
}

export function useLogWater() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ amount_ml, date, logged_at }: { amount_ml: number; date: string; logged_at?: string }) =>
      api.post('/api/hydration', logged_at ? { amount_ml, date, logged_at } : { amount_ml, date }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['today'] });
      qc.invalidateQueries({
        predicate: (query) =>
          Array.isArray(query.queryKey) && query.queryKey[0] === 'hydration',
      });
    },
  });
}

export function useMarkMealEaten() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ mealId, eaten_at }: { mealId: string; eaten_at?: string }) =>
      api.post(`/api/meals/${mealId}/complete`, eaten_at ? { eaten_at } : {}),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['today'] });
      qc.invalidateQueries({ queryKey: ['meals'] });
    },
  });
}


function refreshWater(qc: ReturnType<typeof useQueryClient>) {
  qc.invalidateQueries({ queryKey: ['today'] });
  qc.invalidateQueries({ predicate: (q) => Array.isArray(q.queryKey) && q.queryKey[0] === 'hydration' });
}

export function useUpdateWater() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...updates }: { id: string; amount_ml?: number; logged_at?: string }) =>
      api.patch(`/api/hydration/${id}`, updates),
    onSuccess: () => refreshWater(qc),
  });
}

export function useDeleteWater() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/api/hydration/${id}`),
    onSuccess: () => refreshWater(qc),
  });
}

export function useUnmarkMealEaten() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (mealId: string) => api.delete(`/api/meals/${mealId}/complete`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['today'] });
      qc.invalidateQueries({ queryKey: ['meals'] });
    },
  });
}

export function useUpdateMeal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      ...updates
    }: {
      id: string;
      meal_name?: string;
      kcal?: number | null;
      protein_g?: number | null;
      carbs_g?: number | null;
      fat_g?: number | null;
    }) => api.patch(`/api/meals/${id}`, updates),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['today'] });
      qc.invalidateQueries({ queryKey: ['meals'] });
    },
  });
}
