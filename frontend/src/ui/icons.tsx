// One stroke weight, one corner style, drawn for this app. Rounded ends to
// match the pebble surfaces.
const P = {
  today: 'M12 3v2M12 19v2M4.2 7.5l1.7 1M18.1 15.5l1.7 1M3 12h2M19 12h2M4.2 16.5l1.7-1M18.1 8.5l1.7-1M8 12a4 4 0 108 0 4 4 0 00-8 0z',
  plan: 'M5 6h14M5 12h9M5 18h12M3 6h.01M3 12h.01M3 18h.01',
  trends: 'M3 17c2.5 0 3-5 6-5s3.5 4 6 4 3.5-9 6-9',
  plus: 'M12 5v14M5 12h14',
  water: 'M12 3.5c3.2 4 5.5 7 5.5 10a5.5 5.5 0 01-11 0c0-3 2.3-6 5.5-10z',
  meal: 'M4 11h16a8 8 0 01-16 0zM9 7c0-1 1-1.5 1-2.5M13 7c0-1 1-1.5 1-2.5',
  weight: 'M5 7h14l1.5 12.5h-17zM9.5 11a2.5 2.5 0 015 0',
  run: 'M13.5 5.5a1.5 1.5 0 100-3 1.5 1.5 0 000 3zM9 21l2.5-5.5L14 18v3M7 11l3-3 3.5 1 2 3h3M11.5 15.5l1.5-6',
  strength: 'M3 12h18M6 8v8M18 8v8M3.5 10v4M20.5 10v4',
  football: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 7.5l3.5 2.5-1.3 4h-4.4L8.5 10z',
  mobility: 'M12 5.5a1.5 1.5 0 100-3 1.5 1.5 0 000 3zM4 9l8 2 8-2M12 11v4l-4 6M12 15l4 6',
  cycling: 'M6 18a3 3 0 100-6 3 3 0 000 6zM18 18a3 3 0 100-6 3 3 0 000 6zM6 15l4-6h5l3 6M10 9l2 6h-2',
  other: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 8v4l3 2',
  check: 'M5 12.5l4.5 4.5L19 7',
  chevron: 'M9 5l7 7-7 7',
  back: 'M15 5l-7 7 7 7',
  calendar: 'M5 6.5h14a1 1 0 011 1V19a1 1 0 01-1 1H5a1 1 0 01-1-1V7.5a1 1 0 011-1zM4 10.5h16M8.5 4v4M15.5 4v4',
  spark: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z',
} as const;

export type IconName = keyof typeof P;

export function Icon({ name, className = 'h-5 w-5', strokeWidth = 1.75 }: { name: IconName; className?: string; strokeWidth?: number }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d={P[name]} />
    </svg>
  );
}

export function activityIcon(type: string): IconName {
  const t = type.toLowerCase();
  if (t === 'run' || t === 'walk' || t === 'hike') return 'run';
  if (t === 'strength') return 'strength';
  if (t === 'football') return 'football';
  if (t === 'mobility') return 'mobility';
  if (t === 'cycling') return 'cycling';
  return 'other';
}
