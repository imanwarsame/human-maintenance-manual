import { useEffect, useRef, useState } from 'react';
import { reducedMotion } from '../lib/motion.tsx';

type Hue = 'sun' | 'fuel' | 'water' | 'effort' | 'rest';

const BG: Record<Hue, string> = {
  sun: 'bg-sun',
  fuel: 'bg-fuel',
  water: 'bg-water',
  effort: 'bg-effort',
  rest: 'bg-rest',
};

/**
 * A little spray of seeds from the middle of its parent (which must be
 * positioned). It plays each time `fire` changes to a new truthy value, never
 * on first render, so remounting a list does not set everything off.
 */
export default function Burst({ fire, hue = 'sun', count = 10, spread = 30 }: { fire: unknown; hue?: Hue; count?: number; spread?: number }) {
  const [shots, setShots] = useState<number[]>([]);
  const last = useRef(fire);

  useEffect(() => {
    if (fire === last.current) return;
    last.current = fire;
    if (!fire || reducedMotion()) return;
    const id = Date.now();
    setShots((s) => [...s, id]);
    const t = setTimeout(() => setShots((s) => s.filter((x) => x !== id)), 900);
    return () => clearTimeout(t);
  }, [fire]);

  if (shots.length === 0) return null;
  return (
    <span className="pointer-events-none absolute inset-0 overflow-visible" aria-hidden="true">
      {shots.map((id) =>
        Array.from({ length: count }, (_, i) => {
          const a = (i / count) * Math.PI * 2 + (id % 7) * 0.2;
          const d = spread * (0.75 + ((i * 37) % 10) / 20);
          const size = i % 3 === 0 ? 6 : 4;
          return (
            <span
              key={`${id}-${i}`}
              className={`absolute left-1/2 top-1/2 rounded-full ${i % 4 === 0 ? 'bg-sun' : BG[hue]} animate-burst`}
              style={
                {
                  width: size,
                  height: size,
                  marginLeft: -size / 2,
                  marginTop: -size / 2,
                  '--bx': `${Math.cos(a) * d}px`,
                  '--by': `${Math.sin(a) * d}px`,
                  animationDelay: `${(i % 3) * 25}ms`,
                } as React.CSSProperties
              }
            />
          );
        }),
      )}
    </span>
  );
}
