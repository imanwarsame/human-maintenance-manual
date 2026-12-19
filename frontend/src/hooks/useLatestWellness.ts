import { useQuery } from '@tanstack/react-query';
import { api } from '../api/client.ts';

export interface WellnessLogRow {
  date: string;
  updated_at?: string;
  created_at?: string;
}

function toDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

// The most recent wellness row from the last fortnight. Wellness only arrives by
// sync from intervals.icu, so its date and updated_at are a good proxy for
// "when did the wearable last reach the app?".
export function useLatestWellness() {
  const to = toDateStr(new Date());
  const from = toDateStr(new Date(Date.now() - 13 * 86_400_000));
  return useQuery({
    queryKey: ['wellness-latest', from, to],
    queryFn: async () => {
      const rows = await api.get<WellnessLogRow[] | null>(`/api/wellness?from=${from}&to=${to}`);
      if (!rows || rows.length === 0) return null;
      return rows.reduce((a, b) => (b.date > a.date ? b : a));
    },
    staleTime: 5 * 60 * 1000,
  });
}
