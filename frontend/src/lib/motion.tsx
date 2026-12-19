import { useEffect, useRef, useState } from 'react';

// Small motion toolkit. Everything here steps aside when the person has asked
// their device for reduced motion: values land at once, nothing flies.

export function reducedMotion(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

export const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
export const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
/** Overshoots a touch and settles, like something with a little weight. */
export const easeOutBack = (t: number) => {
  const c1 = 1.4;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};

interface TweenOptions {
  /** Where to start on first mount. Defaults to the target (no intro). */
  from?: number;
  duration?: number;
  delay?: number;
  ease?: (t: number) => number;
}

/** Glides toward `target` whenever it changes, and returns the value for this frame. */
export function useTween(target: number, { from, duration = 700, delay = 0, ease = easeOutCubic }: TweenOptions = {}): number {
  const [value, setValue] = useState(() => (reducedMotion() ? target : from ?? target));
  const current = useRef(value);
  const first = useRef(true);

  useEffect(() => {
    const wait = first.current ? delay : 0;
    first.current = false;
    if (reducedMotion() || current.current === target) {
      current.current = target;
      setValue(target);
      return;
    }
    const start = current.current;
    const t0 = performance.now() + wait;
    let raf = 0;
    const step = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - t0) / duration));
      const v = start + (target - start) * ease(t);
      current.current = v;
      setValue(v);
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target]);

  return value;
}

/** A number that counts up from zero when it first appears, then glides between values. */
export function Count({
  value,
  format = (v) => Math.round(v).toLocaleString('en-GB'),
  duration = 900,
  delay = 0,
}: {
  value: number;
  format?: (v: number) => string;
  duration?: number;
  delay?: number;
}) {
  const v = useTween(value, { from: 0, duration, delay });
  return <>{format(v)}</>;
}

/** Remembers the previous render's value. */
export function usePrevious<T>(value: T): T | undefined {
  const ref = useRef<T | undefined>(undefined);
  useEffect(() => {
    ref.current = value;
  }, [value]);
  return ref.current;
}

/** Plays a short vibration pattern where the device supports it. */
export function buzz(pattern: number | number[]) {
  try {
    if (!reducedMotion()) navigator.vibrate?.(pattern);
  } catch {
    // vibration is a nicety
  }
}

/**
 * False on the first frame, true shortly after: lets a CSS transition run from
 * a resting state (an empty bar, a centred dot) to the real value on arrival.
 */
export function useArrived(delay = 60): boolean {
  const [arrived, setArrived] = useState(() => reducedMotion());
  useEffect(() => {
    if (arrived) return;
    const t = setTimeout(() => setArrived(true), delay);
    return () => clearTimeout(t);
  }, [arrived, delay]);
  return arrived;
}
