import type { CoachingNote } from '../types/index.ts';
import Provenance, { formatWhen } from './Provenance.tsx';

interface Props {
  note: CoachingNote | null | undefined;
  loading: boolean;
}

export default function CoachingCard({ note, loading }: Props) {
  if (loading) {
    return (
      <div className="space-y-2.5 animate-pulse">
        <div className="h-2 bg-white/[.05] rounded w-full" />
        <div className="h-2 bg-white/[.05] rounded w-5/6" />
        <div className="h-2 bg-white/[.05] rounded w-3/4" />
      </div>
    );
  }

  if (!note) {
    return (
      <p className="text-sm text-ink-tertiary">
        No coaching note today. Claude writes one here when it's connected over MCP.
      </p>
    );
  }

  return (
    <div className="pl-3 border-l-2 border-brand-500/40">
      <p className="text-sm text-ink-secondary leading-relaxed whitespace-pre-wrap">{note.content}</p>
      <Provenance
        kind="claude"
        label={`Claude · ${formatWhen(note.generated_at)}`}
        detail={`Coaching note written by Claude via MCP, ${formatWhen(note.generated_at)}`}
        className="mt-2 num"
      />
    </div>
  );
}
