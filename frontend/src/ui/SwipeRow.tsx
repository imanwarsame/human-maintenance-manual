import { useRef, useState } from 'react';
import { tick } from '../lib/haptics.ts';
import { reducedMotion } from '../lib/motion.tsx';

interface Props {
  children: React.ReactNode;
  /** Swipe right past the threshold. Omit to disable. */
  onComplete?: () => void;
  completeLabel?: string;
  /** Swipe left past the threshold. Omit to disable. */
  onRemove?: () => void;
  removeLabel?: string;
  onTap?: () => void;
  className?: string;
  /**
   * Which commits take the row away: it flies off the way it was pushed, folds
   * shut, and only then is the callback run. Default: removing does, finishing
   * doesn't (finished rows usually stay and change state).
   */
  leaveOn?: ('complete' | 'remove')[];
}

const THRESHOLD = 88;

// A row you can push sideways. Right reveals the "done" colour, left reveals
// the remove colour; both tick once as they cross the threshold so you can feel
// the commit point. A short tap with no travel counts as a tap.
export default function SwipeRow({
  children,
  onComplete,
  completeLabel = 'Done',
  onRemove,
  removeLabel = 'Remove',
  onTap,
  className = '',
  leaveOn = ['remove'],
}: Props) {
  const [dx, setDx] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const [folded, setFolded] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  function commit(kind: 'complete' | 'remove', run: () => void) {
    if (!leaveOn.includes(kind) || reducedMotion()) {
      run();
      setDx(0);
      return;
    }
    const dir = kind === 'complete' ? 1 : -1;
    setLeaving(true);
    setDx(dir * ((box.current?.offsetWidth ?? 400) + 32));
    setTimeout(() => setFolded(true), 180);
    setTimeout(run, 440);
  }
  const [settling, setSettling] = useState(false);
  const start = useRef<{ x: number; y: number; locked: 'x' | 'y' | null } | null>(null);
  const armed = useRef(false);

  function down(e: React.PointerEvent) {
    start.current = { x: e.clientX, y: e.clientY, locked: null };
    setSettling(false);
  }
  function move(e: React.PointerEvent) {
    const s = start.current;
    if (!s) return;
    const mx = e.clientX - s.x;
    const my = e.clientY - s.y;
    if (!s.locked && Math.hypot(mx, my) > 8) {
      s.locked = Math.abs(mx) > Math.abs(my) ? 'x' : 'y';
      if (s.locked === 'x') (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    }
    if (s.locked !== 'x') return;
    let next = mx;
    if (next > 0 && !onComplete) next = next / 8;
    if (next < 0 && !onRemove) next = next / 8;
    // Resistance past the threshold.
    if (Math.abs(next) > THRESHOLD) next = Math.sign(next) * (THRESHOLD + (Math.abs(next) - THRESHOLD) / 3);
    const isArmed = Math.abs(next) >= THRESHOLD;
    if (isArmed !== armed.current) {
      armed.current = isArmed;
      if (isArmed) tick(12);
    }
    setDx(next);
  }
  function up() {
    const s = start.current;
    start.current = null;
    if (!s) return;
    if (!s.locked) {
      onTap?.();
      return;
    }
    setSettling(true);
    const wasArmed = armed.current;
    armed.current = false;
    if (wasArmed && dx > 0 && onComplete) return commit('complete', onComplete);
    if (wasArmed && dx < 0 && onRemove) return commit('remove', onRemove);
    setDx(0);
  }

  const progress = Math.min(1, Math.abs(dx) / THRESHOLD);

  return (
    <div
      data-swipe-row
      className={`grid transition-[grid-template-rows,opacity] duration-300 ease-settle ${className}`}
      style={{ gridTemplateRows: folded ? '0fr' : '1fr', opacity: folded ? 0 : 1 }}
    >
    <div ref={box} className="relative min-h-0 overflow-hidden rounded-pebble">
      {dx !== 0 && (
        <div
          className={`absolute inset-0 flex items-center px-6 text-sm font-semibold ${
            dx > 0 ? 'justify-start bg-sun text-on-sun' : 'justify-end bg-alarm text-white'
          }`}
          style={{ opacity: 0.25 + progress * 0.75 }}
          aria-hidden="true"
        >
          <span style={{ transform: `scale(${0.8 + progress * 0.2})` }}>{dx > 0 ? completeLabel : removeLabel}</span>
        </div>
      )}
      <div
        className="relative touch-pan-y select-none"
        style={{
          transform: `translateX(${dx}px)`,
          transition: leaving
            ? 'transform 320ms cubic-bezier(0.5,0,0.75,0.2)'
            : settling
              ? 'transform 520ms cubic-bezier(0.34,1.4,0.5,1)'
              : 'none',
        }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={() => {
          start.current = null;
          armed.current = false;
          setSettling(true);
          setDx(0);
        }}
      >
        {children}
      </div>
    </div>
    </div>
  );
}
