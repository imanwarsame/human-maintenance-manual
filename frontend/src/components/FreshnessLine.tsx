import { useLatestWellness } from '../hooks/useLatestWellness.ts';
import { useCoachingNote } from '../hooks/useToday.ts';
import Provenance, { formatWhen } from './Provenance.tsx';

function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// A quiet line that says how fresh each data source is. It never alarms: a
// stale source just reads in a slightly brighter ink with the date it stopped.
export default function FreshnessLine() {
  const { data: wellness, isLoading: loadingWellness } = useLatestWellness();
  const { data: note, isLoading: loadingNote } = useCoachingNote();

  if (loadingWellness || loadingNote) return <div className="h-3" />;

  const today = todayStr();
  const wellnessStale = !wellness || wellness.date < today;
  const wellnessText = !wellness
    ? 'No wellness sync in 14 days'
    : wellness.date === today
    ? (wellness.updated_at ?? wellness.created_at)
      ? `Wellness synced ${formatWhen((wellness.updated_at ?? wellness.created_at) as string)}`
      : 'Wellness synced today'
    : `Wellness last for ${new Date(`${wellness.date}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}`;

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <Provenance
        kind="wearable"
        label={wellnessText}
        detail={`Garmin via intervals.icu. ${wellnessText}.`}
        className={wellnessStale ? '!text-ink-secondary' : ''}
      />
      {note && (
        <Provenance
          kind="claude"
          label={`Claude note ${formatWhen(note.generated_at)}`}
          detail={`Today's coaching note was written by Claude via MCP at ${formatWhen(note.generated_at)}.`}
        />
      )}
    </div>
  );
}
