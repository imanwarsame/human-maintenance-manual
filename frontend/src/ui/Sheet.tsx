import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

interface Props {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
}

// A bottom sheet you can fling away. Drag the grabber (or the header) down
// past a third of its height, or flick it, and it closes; let go early and it
// settles back. Escape and the backdrop close it too.
export default function Sheet({ open, onClose, title, children }: Props) {
  const [mounted, setMounted] = useState(open);
  const [shown, setShown] = useState(false);
  const [dragY, setDragY] = useState(0);
  const panel = useRef<HTMLDivElement>(null);
  const drag = useRef<{ y: number; t: number; id: number } | null>(null);

  useEffect(() => {
    if (open) {
      setMounted(true);
      const r = requestAnimationFrame(() => requestAnimationFrame(() => setShown(true)));
      return () => cancelAnimationFrame(r);
    }
    setShown(false);
    const t = setTimeout(() => setMounted(false), 320);
    return () => clearTimeout(t);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    panel.current?.focus();
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!mounted) return null;

  function down(e: React.PointerEvent) {
    drag.current = { y: e.clientY, t: performance.now(), id: e.pointerId };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }
  function move(e: React.PointerEvent) {
    if (!drag.current) return;
    const dy = e.clientY - drag.current.y;
    setDragY(dy > 0 ? dy : dy / 6);
  }
  function up(e: React.PointerEvent) {
    if (!drag.current) return;
    const dy = e.clientY - drag.current.y;
    const v = dy / Math.max(1, performance.now() - drag.current.t);
    const h = panel.current?.offsetHeight ?? 400;
    drag.current = null;
    if (dy > h / 3 || v > 0.6) onClose();
    setDragY(0);
  }

  const dragging = drag.current !== null;

  return createPortal(
    <div className="fixed inset-0 z-50" role="presentation">
      <div
        className="absolute inset-0 bg-[rgb(var(--shade)/0.32)] backdrop-blur-[2px] transition-opacity duration-300"
        style={{ opacity: shown ? Math.max(0, 1 - dragY / 500) : 0 }}
        onClick={onClose}
      />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className="absolute inset-x-0 bottom-0 mx-auto max-w-lg rounded-t-[1.75rem] bg-cloud shadow-float outline-none max-h-[88dvh] flex flex-col after:pointer-events-none after:absolute after:inset-x-0 after:top-full after:h-16 after:bg-cloud after:content-['']"
        style={{
          transform: `translateY(${shown ? dragY : 640}px)`,
          // Opens with a little overshoot, like it was tossed up; closes straight.
          transition: dragging
            ? 'none'
            : shown
              ? 'transform 560ms cubic-bezier(0.32,1.28,0.5,1)'
              : 'transform 300ms cubic-bezier(0.5,0,0.75,0.2)',
          paddingBottom: 'env(safe-area-inset-bottom)',
        }}
      >
        <div
          className="pt-2.5 pb-1 cursor-grab touch-none select-none"
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
        >
          <div className="mx-auto h-1.5 w-10 rounded-full bg-ink/15" />
          {title && (
            <div className="flex items-center justify-between px-6 pt-3">
              <h2 className="text-xl font-semibold">{title}</h2>
              <button
                onClick={onClose}
                onPointerDown={(e) => e.stopPropagation()}
                className="press -mr-2 grid h-10 w-10 place-items-center rounded-full text-ink-faint hover:bg-mist"
                aria-label="Close"
              >
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </div>
          )}
        </div>
        <div className={`overflow-y-auto overscroll-contain px-6 pb-6 pt-2 ${shown ? 'sheet-in' : ''}`}>{children}</div>
      </div>
    </div>,
    document.body,
  );
}
