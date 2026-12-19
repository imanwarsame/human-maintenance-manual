import { useState } from 'react';
import Sheet from '../ui/Sheet.tsx';
import SwipeRow from '../ui/SwipeRow.tsx';
import { Icon } from '../ui/icons.tsx';
import { PrimaryButton, Stepper } from '../ui/controls.tsx';
import { useUndoDelete } from '../ui/UndoToast.tsx';
import { useLog } from '../shell/LogSheets.tsx';
import { useDeleteWater, useUpdateWater } from '../hooks/useToday.ts';
import { atTime, clock, dayLabel, hhmm } from '../lib/dates.ts';
import { tick } from '../lib/haptics.ts';
import type { HydrationLog } from '../types/index.ts';

// Every glass on a day, in order. Swipe one left to take it off, tap it to
// change how much or when.
export default function WaterCard({ date, logs }: { date: string; logs: HydrationLog[] }) {
  const { open } = useLog();
  const { scheduleDelete, isPendingDelete } = useUndoDelete();
  const { mutate: deleteNow } = useDeleteWater();
  const [editing, setEditing] = useState<HydrationLog | null>(null);
  const [all, setAll] = useState(false);
  const shown = logs.filter((w) => !isPendingDelete(w.id)).sort((a, b) => a.logged_at.localeCompare(b.logged_at));
  const visible = all ? shown : shown.slice(-4);

  function remove(w: HydrationLog) {
    scheduleDelete({ id: w.id, message: `Removed ${w.amount_ml} ml`, run: () => deleteNow(w.id) });
  }

  return (
    <section>
      <div className="mb-2 flex items-baseline justify-between px-1">
        <p className="eyebrow">Water</p>
        {shown.length > 0 && <p className="text-[11px] text-ink-faint">swipe left to remove</p>}
      </div>
      <div className="space-y-2">
        {shown.length > visible.length && (
          <button className="w-full text-center text-xs font-semibold text-ink-soft" onClick={() => setAll(true)}>
            {shown.length - visible.length} earlier
          </button>
        )}
        {visible.map((w) => (
          <SwipeRow key={w.id} onTap={() => setEditing(w)} onRemove={() => remove(w)}>
            <div className="pebble flex items-center gap-4 px-4 py-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-water/15 text-water">
                <Icon name="water" className="h-[18px] w-[18px]" />
              </span>
              <span className="num flex-1 font-semibold">{w.amount_ml} ml</span>
              <span className="num text-sm text-ink-faint">{clock(w.logged_at)}</span>
            </div>
          </SwipeRow>
        ))}
        <button
          className="press flex w-full items-center justify-center gap-2 rounded-pebble border border-dashed border-ink/15 py-3 text-sm font-semibold text-ink-soft"
          onClick={() => open('water', date)}
        >
          <Icon name="plus" className="h-4 w-4" /> {shown.length === 0 ? `No water logged ${dayLabel(date).toLowerCase() === 'today' ? 'yet' : 'that day'}. Add some` : 'Add water'}
        </button>
      </div>

      <Sheet open={editing !== null} onClose={() => setEditing(null)} title="Water">
        {editing && (
          <EditWater
            key={editing.id}
            log={editing}
            date={date}
            onDone={() => setEditing(null)}
            onRemove={() => {
              remove(editing);
              setEditing(null);
            }}
          />
        )}
      </Sheet>
    </section>
  );
}

function toMins(iso: string): number {
  const [h, m] = hhmm(iso).split(':').map(Number);
  return h * 60 + m;
}
function fmt(m: number): string {
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

function EditWater({ log, date, onDone, onRemove }: { log: HydrationLog; date: string; onDone: () => void; onRemove: () => void }) {
  const { mutate, isPending } = useUpdateWater();
  const [ml, setMl] = useState(log.amount_ml);
  const [mins, setMins] = useState(toMins(log.logged_at));
  const timeChanged = mins !== toMins(log.logged_at);
  const changed = ml !== log.amount_ml || timeChanged;

  return (
    <div className="space-y-6">
      <p className="text-sm text-ink-soft">
        {dayLabel(date)}, logged at <span className="num font-semibold text-ink">{clock(log.logged_at)}</span>.
      </p>
      <div className="space-y-5 rounded-2xl bg-mist p-4">
        <Stepper value={ml} onChange={setMl} step={50} min={50} max={2000} format={(v) => `${v} ml`} label="amount" />
        <Stepper value={mins} onChange={setMins} step={15} min={0} max={1439} format={fmt} label="time" />
      </div>
      <PrimaryButton
        disabled={!changed || isPending}
        onClick={() => {
          tick(14);
          mutate(
            {
              id: log.id,
              ...(ml !== log.amount_ml && { amount_ml: ml }),
              ...(timeChanged && { logged_at: atTime(date, fmt(mins)) }),
            },
            { onSuccess: onDone },
          );
        }}
      >
        Save changes
      </PrimaryButton>
      <button className="press w-full rounded-full py-3 text-sm font-semibold text-alarm" onClick={onRemove}>
        Remove this
      </button>
    </div>
  );
}
