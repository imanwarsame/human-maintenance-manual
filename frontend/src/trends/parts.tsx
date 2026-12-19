// Shared pieces for the Trends sections.

export function Section({ id, title, blurb, children }: { id: string; title: string; blurb: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-32 space-y-3">
      <div className="px-1">
        <h2 className="text-2xl font-semibold">{title}</h2>
        <p className="text-sm text-ink-soft">{blurb}</p>
      </div>
      {children}
    </section>
  );
}

export function Metric({
  title,
  value,
  unit,
  usual,
  children,
  source,
}: {
  title: string;
  value: string | null;
  unit?: string;
  usual?: string | null;
  children: React.ReactNode;
  source?: React.ReactNode;
}) {
  return (
    <div className="pebble p-5">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-ink-soft">{title}</p>
          <p className="num mt-0.5 font-display text-3xl font-semibold leading-none">
            {value ?? '—'}
            {unit && value && <span className="ml-1 text-sm font-medium text-ink-faint">{unit}</span>}
          </p>
          {usual && <p className="num mt-1 text-xs text-ink-faint">{usual}</p>}
        </div>
        {source}
      </div>
      {children}
    </div>
  );
}

export function Mini({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-mist px-2 py-2.5">
      <p className="num font-display text-lg font-semibold">{value}</p>
      <p className="text-[11px] text-ink-faint">{label}</p>
    </div>
  );
}
