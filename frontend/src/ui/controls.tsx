import { tick } from '../lib/haptics.ts';

export function Toggle({
  on,
  onChange,
  label,
  disabled = false,
}: {
  on: boolean;
  onChange: (next: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={() => {
        tick();
        onChange(!on);
      }}
      className={`relative h-8 w-[3.25rem] shrink-0 rounded-full transition-colors duration-300 ease-settle disabled:opacity-40 ${
        on ? 'bg-sun' : 'bg-ink/15'
      }`}
    >
      <span
        className="absolute top-1 left-1 h-6 w-6 rounded-full bg-white shadow-lift transition-transform duration-300 ease-settle"
        style={{ transform: on ? 'translateX(1.25rem)' : 'none' }}
      />
    </button>
  );
}

export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
  label,
  size = 'md',
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
  size?: 'sm' | 'md';
}) {
  const idx = Math.max(0, options.findIndex((o) => o.value === value));
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={`relative grid rounded-full bg-mist p-1 ${size === 'sm' ? 'text-xs' : 'text-sm'}`}
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      <span
        aria-hidden="true"
        className="absolute top-1 bottom-1 left-1 rounded-full bg-cloud shadow-lift transition-transform duration-300 ease-settle"
        style={{
          width: `calc((100% - 0.5rem) / ${options.length})`,
          transform: `translateX(${idx * 100}%)`,
        }}
      />
      {options.map((o) => (
        <button
          key={String(o.value)}
          role="radio"
          aria-checked={o.value === value}
          onClick={() => {
            if (o.value !== value) tick();
            onChange(o.value);
          }}
          className={`relative z-10 rounded-full font-semibold transition-colors ${
            size === 'sm' ? 'px-2.5 py-1.5' : 'px-3 py-2'
          } ${o.value === value ? 'text-ink' : 'text-ink-faint hover:text-ink-soft'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Stepper({
  value,
  onChange,
  step,
  min,
  max,
  format,
  label,
}: {
  value: number;
  onChange: (v: number) => void;
  step: number;
  min: number;
  max: number;
  format: (v: number) => string;
  label: string;
}) {
  const btn =
    'press grid h-12 w-12 place-items-center rounded-full bg-mist text-xl font-semibold text-ink-soft disabled:opacity-30';
  return (
    <div className="flex items-center justify-between gap-4" aria-label={label}>
      <button
        className={btn}
        aria-label={`Less ${label}`}
        disabled={value <= min}
        onClick={() => {
          tick();
          onChange(Math.max(min, +(value - step).toFixed(2)));
        }}
      >
        −
      </button>
      <output className="num font-display text-4xl font-semibold" aria-live="polite">
        {format(value)}
      </output>
      <button
        className={btn}
        aria-label={`More ${label}`}
        disabled={value >= max}
        onClick={() => {
          tick();
          onChange(Math.min(max, +(value + step).toFixed(2)));
        }}
      >
        +
      </button>
    </div>
  );
}

export function PrimaryButton({
  children,
  onClick,
  disabled,
  type = 'button',
}: {
  children: React.ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  type?: 'button' | 'submit';
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className="press w-full rounded-full bg-sun py-4 text-base font-semibold text-on-sun shadow-lift disabled:opacity-40"
    >
      {children}
    </button>
  );
}

export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`animate-pulse rounded-2xl bg-ink/[.06] ${className}`} />;
}
