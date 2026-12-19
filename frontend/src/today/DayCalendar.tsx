import { useState } from 'react';
import Sheet from '../ui/Sheet.tsx';
import { Icon } from '../ui/icons.tsx';
import { parseDate, toDateStr, todayStr } from '../lib/dates.ts';

// A plain month to jump to a day. Today is ringed, the day you are on is
// filled, and days that have not happened yet cannot be picked.
export default function DayCalendar({
  open,
  selected,
  onClose,
  onPick,
}: {
  open: boolean;
  selected: string;
  onClose: () => void;
  onPick: (date: string) => void;
}) {
  return (
    <Sheet open={open} onClose={onClose} title="Go to a day">
      {open && <Month key={selected} selected={selected} onPick={onPick} />}
    </Sheet>
  );
}

function Month({ selected, onPick }: { selected: string; onPick: (date: string) => void }) {
  const today = todayStr();
  const [month, setMonth] = useState(() => {
    const d = parseDate(selected);
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const thisMonth = new Date(parseDate(today).getFullYear(), parseDate(today).getMonth(), 1);
  const lead = (month.getDay() + 6) % 7; // Monday first
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells: (string | null)[] = [
    ...Array.from({ length: lead }, () => null),
    ...Array.from({ length: days }, (_, i) => toDateStr(new Date(month.getFullYear(), month.getMonth(), i + 1))),
  ];
  const shift = (n: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1));

  return (
    <div className="space-y-4 pb-2">
      <div className="flex items-center justify-between">
        <button className="press grid h-10 w-10 place-items-center rounded-full bg-mist" aria-label="Month before" onClick={() => shift(-1)}>
          <Icon name="back" className="h-4 w-4" />
        </button>
        <p className="font-display text-lg font-semibold">{month.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</p>
        <button
          className="press grid h-10 w-10 place-items-center rounded-full bg-mist disabled:opacity-25"
          aria-label="Month after"
          disabled={month >= thisMonth}
          onClick={() => shift(1)}
        >
          <Icon name="chevron" className="h-4 w-4" />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center">
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
          <span key={i} className="py-1 text-[11px] font-semibold text-ink-faint">
            {d}
          </span>
        ))}
        {cells.map((d, i) =>
          d === null ? (
            <span key={`e${i}`} />
          ) : (
            <button
              key={d}
              disabled={d > today}
              onClick={() => onPick(d)}
              aria-label={parseDate(d).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}
              aria-current={d === selected ? 'date' : undefined}
              className={`press num mx-auto grid h-10 w-10 place-items-center rounded-full text-sm font-semibold disabled:opacity-25 ${
                d === selected ? 'bg-sun text-on-sun' : d === today ? 'ring-2 ring-sun/60' : 'text-ink'
              }`}
            >
              {Number(d.slice(8))}
            </button>
          ),
        )}
      </div>
    </div>
  );
}
