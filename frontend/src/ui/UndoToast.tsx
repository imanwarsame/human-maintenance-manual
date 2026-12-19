import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';

// Deferred deletes with undo. The item is hidden straight away, the real
// DELETE only goes out once the undo window closes, and Undo simply cancels it.
// There is no server-side restore, so this keeps a slip of the thumb harmless.
const UNDO_MS = 6000;

interface PendingDelete {
  id: string;
  message: string;
  note?: string;
  run: () => void;
}

interface UndoContextValue {
  scheduleDelete: (item: PendingDelete) => void;
  isPendingDelete: (id: string) => boolean;
}

const UndoContext = createContext<UndoContextValue | null>(null);

export function useUndoDelete(): UndoContextValue {
  const ctx = useContext(UndoContext);
  if (!ctx) throw new Error('useUndoDelete must be used inside <UndoProvider>');
  return ctx;
}

export function UndoProvider({ children }: { children: React.ReactNode }) {
  const [pending, setPending] = useState<PendingDelete[]>([]);
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const pendingRef = useRef(pending);
  pendingRef.current = pending;

  const commit = useCallback((id: string) => {
    const item = pendingRef.current.find((p) => p.id === id);
    timers.current.delete(id);
    setPending((ps) => ps.filter((p) => p.id !== id));
    item?.run();
  }, []);

  const scheduleDelete = useCallback(
    (item: PendingDelete) => {
      if (timers.current.has(item.id)) return;
      setPending((ps) => [...ps, item]);
      timers.current.set(item.id, setTimeout(() => commit(item.id), UNDO_MS));
    },
    [commit],
  );

  const undo = useCallback((id: string) => {
    const t = timers.current.get(id);
    if (t) clearTimeout(t);
    timers.current.delete(id);
    setPending((ps) => ps.filter((p) => p.id !== id));
  }, []);

  // Best effort: if the page is closed mid-window, send what the user asked for.
  useEffect(() => {
    const flush = () => {
      for (const id of [...timers.current.keys()]) {
        clearTimeout(timers.current.get(id));
        pendingRef.current.find((p) => p.id === id)?.run();
      }
      timers.current.clear();
    };
    window.addEventListener('pagehide', flush);
    return () => window.removeEventListener('pagehide', flush);
  }, []);

  const isPendingDelete = useCallback((id: string) => pending.some((p) => p.id === id), [pending]);
  const latest = pending[pending.length - 1];

  return (
    <UndoContext.Provider value={{ scheduleDelete, isPendingDelete }}>
      {children}
      {latest && (
        <div
          role="status"
          className="fixed inset-x-0 z-30 flex justify-center px-4 pointer-events-none bottom-[calc(var(--dock-h)+0.75rem)]"
        >
          <div
            key={latest.id}
            className="relative overflow-hidden pointer-events-auto flex items-center gap-4 max-w-sm w-full rounded-full bg-ink pl-5 pr-2 py-2 text-sky shadow-float animate-toast-in"
          >
            {/* The fuse: burns down over the undo window. */}
            <span
              aria-hidden="true"
              className="absolute inset-x-5 bottom-0 h-[2px] origin-left rounded-full bg-sun/70"
              style={{ animation: `fuse ${UNDO_MS}ms linear both` }}
            />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium">{latest.message}</p>
              {latest.note && <p className="text-xs opacity-70 mt-0.5">{latest.note}</p>}
            </div>
            <button
              onClick={() => undo(latest.id)}
              className="press rounded-full bg-sun px-4 min-h-[40px] text-sm font-semibold text-on-sun"
            >
              Undo
            </button>
          </div>
        </div>
      )}
    </UndoContext.Provider>
  );
}
