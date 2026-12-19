/** The app's mark: a small sun on its path. */
export function Mark({ className = 'h-10 w-10' }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      <circle cx="20" cy="20" r="19" className="fill-cloud" />
      <path d="M6 26a14 14 0 0128 0" className="stroke-ink/20" strokeWidth="2.5" fill="none" strokeLinecap="round" />
      <path d="M6 26a14 14 0 0118-13.4" className="stroke-ink" strokeWidth="2.5" fill="none" strokeLinecap="round" />
      <circle cx="24" cy="12.6" r="4.5" className="fill-sun" />
    </svg>
  );
}
