import { useState } from 'react';
import { locate, usePlace } from '../lib/sky.ts';
import { sunTimes } from '../lib/sun.ts';
import { parseDate } from '../lib/dates.ts';

const t = (d: Date) => d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

// Sunrise and sunset for the day on screen, where you are. The light of the
// app follows the same times. Without a location it offers, once, quietly.
export default function SunLine({ date }: { date: string }) {
  const place = usePlace();
  const [asking, setAsking] = useState(false);
  const [refused, setRefused] = useState(false);

  if (!place) {
    if (refused) return null;
    return (
      <button
        className="text-[11px] font-semibold text-ink-faint disabled:opacity-50"
        disabled={asking}
        onClick={async () => {
          setAsking(true);
          setRefused(!(await locate()));
          setAsking(false);
        }}
      >
        Show sunrise and sunset here
      </button>
    );
  }

  const sun = sunTimes(parseDate(date), place.lat, place.lon);
  return (
    <p className="text-[11px] text-ink-faint" title="Worked out on this phone from your rough location">
      {sun.kind === 'polar-day' ? (
        'The sun stays up all day'
      ) : sun.kind === 'polar-night' ? (
        "The sun doesn't rise today"
      ) : (
        <>
          Sunrise <span className="num font-semibold text-ink-soft">{t(sun.rise)}</span>
          <span className="mx-1.5">·</span>
          Sunset <span className="num font-semibold text-ink-soft">{t(sun.set)}</span>
        </>
      )}
    </p>
  );
}
