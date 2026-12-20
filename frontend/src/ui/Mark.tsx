import { useId } from 'react';

/**
 * The app's mark, the same as its home-screen icon: the Day Dial in small.
 * The day so far as a ring, the sun on its path, and the glass filling in
 * the middle.
 */
export function Mark({ className = 'h-10 w-10' }: { className?: string }) {
  const clip = useId();
  return (
    <svg viewBox="0 0 512 512" className={className} aria-hidden="true">
      <rect width="512" height="512" rx="112" fill="#161E2E" />
      <clipPath id={clip}>
        <circle cx="256" cy="256" r="84" />
      </clipPath>
      <circle cx="256" cy="256" r="84" fill="#267CE6" fillOpacity=".16" />
      <path clipPath={`url(#${clip})`} d="M150,262 C190,242 222,242 256,262 S322,282 362,262 V380 H150 Z" fill="#4C93F0" />
      <circle cx="256" cy="256" r="140" fill="none" stroke="#FFFAF6" strokeOpacity=".16" strokeWidth="40" />
      <path d="M256,396 A140,140 0 1 1 355,157" fill="none" stroke="#FFFAF6" strokeWidth="40" strokeLinecap="round" />
      <circle cx="355" cy="157" r="64" fill="#F0683A" fillOpacity=".22" />
      <circle cx="355" cy="157" r="46" fill="#F0683A" />
    </svg>
  );
}
