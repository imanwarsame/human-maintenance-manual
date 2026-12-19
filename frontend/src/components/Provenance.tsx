// One monochrome mark for "where did this come from?". Colour stays reserved for
// data, so provenance is shape only: solid dot = you, half dot = wearable sync,
// outline diamond = Claude via MCP. Demo data keeps the sources it simulates
// (so a fork can see how the marks read); the app-wide demo banner covers that.
export type ProvenanceKind = 'manual' | 'wearable' | 'claude';

const GLYPH: Record<ProvenanceKind, string> = {
  manual: '●',
  wearable: '◐',
  claude: '◇',
};

const DEFAULT_LABEL: Record<ProvenanceKind, string> = {
  manual: 'You',
  wearable: 'Synced',
  claude: 'Claude',
};

export function sourceToKind(source: string | null | undefined): ProvenanceKind {
  if (source === 'garmin' || source === 'strava' || source === 'intervals') return 'wearable';
  if (source === 'claude') return 'claude';
  return 'manual';
}

const SOURCE_NAME: Record<string, string> = {
  garmin: 'Garmin',
  strava: 'Strava',
  intervals: 'intervals.icu',
};

export function sourceLabel(source: string | null | undefined): string {
  return (source && SOURCE_NAME[source]) ?? DEFAULT_LABEL[sourceToKind(source)];
}

export function formatWhen(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const day = (x: Date) => x.toDateString();
  if (day(d) === day(now)) return time;
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (day(d) === day(yesterday)) return `${time} yesterday`;
  return `${time} ${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`;
}

interface Props {
  kind: ProvenanceKind;
  /** Short visible text, e.g. "Garmin" or "Claude". Defaults per kind. */
  label?: string;
  /** Longer description shown as the tooltip / accessible name. */
  detail?: string;
  /** Hide the text and show only the glyph. */
  glyphOnly?: boolean;
  className?: string;
}

export default function Provenance({ kind, label, detail, glyphOnly = false, className = '' }: Props) {
  const text = label ?? DEFAULT_LABEL[kind];
  const title = detail ?? text;
  return (
    <span
      className={`inline-flex items-center gap-1 text-[11px] text-ink-muted leading-none whitespace-nowrap ${className}`}
      title={title}
      aria-label={title}
    >
      <span aria-hidden="true" className="text-[11px] leading-none">{GLYPH[kind]}</span>
      {!glyphOnly && <span aria-hidden="true">{text}</span>}
    </span>
  );
}
