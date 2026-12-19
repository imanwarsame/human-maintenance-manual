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
          className="fixed inset-x-0 z-30 flex justify-center px-4 pointer-events-none bottom-[calc(var(--tabbar-h)+0.75rem)] sm:bottom-6"
        >
          <div className="pointer-events-auto flex items-center gap-4 max-w-sm w-full bg-surface-3 border border-white/[.09] rounded-xl px-4 py-3 shadow-lg animate-fade-up">
            <div className="flex-1 min-w-0">
              <p className="text-sm text-ink-primary">{latest.message}</p>
              {latest.note && <p className="text-xs text-ink-tertiary mt-0.5">{latest.note}</p>}
            </div>
            <button
              onClick={() => undo(latest.id)}
              className="text-sm font-semibold text-brand-500 hover:text-brand-400 px-2 py-1 -my-1 min-h-[44px]"
            >
              Undo
            </button>
          </div>
        </div>
      )}
    </UndoContext.Provider>
  );
}
