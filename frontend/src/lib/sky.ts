import { useEffect, useState } from 'react';
import { sunTimes } from './sun.ts';

export type SkyPhase = 'dawn' | 'day' | 'dusk' | 'night';
export type SkyPreference = 'clock' | 'light' | 'dark';

const PREF_KEY = 'hmm_sky';
const PLACE_KEY = 'hmm_sky_place';

// --- Where you are --------------------------------------------------------
// Rounded to a tenth of a degree (about 10 km): plenty for sunset, and no more
// precise than it needs to be. It stays on this device and is never sent.

export interface Place {
  lat: number;
  lon: number;
  at: number; // when it was last read
}

export function getPlace(): Place | null {
  try {
    const v = JSON.parse(localStorage.getItem(PLACE_KEY) ?? 'null');
    return v && typeof v.lat === 'number' && typeof v.lon === 'number' ? v : null;
  } catch {
    return null;
  }
}

function savePlace(lat: number, lon: number) {
  const p: Place = { lat: Math.round(lat * 10) / 10, lon: Math.round(lon * 10) / 10, at: Date.now() };
  try {
    localStorage.setItem(PLACE_KEY, JSON.stringify(p));
  } catch {
    // just won't persist
  }
  refresh();
}

export function forgetPlace() {
  try {
    localStorage.removeItem(PLACE_KEY);
  } catch {
    // nothing to forget
  }
  refresh();
}

/** Ask for a rough location (this is what shows the browser's prompt). */
export function locate(): Promise<boolean> {
  return new Promise((resolve) => {
    if (!('geolocation' in navigator)) return resolve(false);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        savePlace(pos.coords.latitude, pos.coords.longitude);
        resolve(true);
      },
      () => resolve(false),
      { enableHighAccuracy: false, maximumAge: 6 * 3600_000, timeout: 15_000 },
    );
  });
}

/**
 * When you travel, sunset moves with you. If location is already allowed,
 * quietly re-read it now and then; never prompt for it unasked.
 */
async function refreshPlaceIfAllowed() {
  const place = getPlace();
  if (!place || Date.now() - place.at < 3 * 3600_000) return;
  try {
    const status = await navigator.permissions?.query({ name: 'geolocation' as PermissionName });
    if (status?.state === 'granted') await locate();
  } catch {
    // keep the last place
  }
}

// --- Phase ----------------------------------------------------------------

const H = 3600_000;

/**
 * With a known place: night from sunset to sunrise, dawn for the two hours
 * after sunrise, dusk for the two hours before sunset, day in between.
 * Without one: fixed hours (dawn 05–09, day 09–17, dusk 17–21).
 */
export function phaseAt(date = new Date()): SkyPhase {
  const place = getPlace();
  if (place) {
    const sun = sunTimes(date, place.lat, place.lon);
    if (sun.kind === 'polar-day') return 'day';
    if (sun.kind === 'polar-night') return 'night';
    const t = date.getTime();
    const rise = sun.rise.getTime();
    const set = sun.set.getTime();
    if (t < rise || t >= set) return 'night';
    const span = Math.min(2 * H, (set - rise) / 4); // short winter days get short dawns
    if (t < rise + span) return 'dawn';
    if (t >= set - span) return 'dusk';
    return 'day';
  }
  const h = date.getHours() + date.getMinutes() / 60;
  if (h >= 5 && h < 9) return 'dawn';
  if (h >= 9 && h < 17) return 'day';
  if (h >= 17 && h < 21) return 'dusk';
  return 'night';
}

/** Today's sunrise and sunset where you are, for showing in settings. */
export function todaysSun(): { rise: Date; set: Date } | 'polar-day' | 'polar-night' | null {
  const place = getPlace();
  if (!place) return null;
  const s = sunTimes(new Date(), place.lat, place.lon);
  return s.kind === 'normal' ? { rise: s.rise, set: s.set } : s.kind;
}

// --- Preference and applying it -------------------------------------------

export function getSkyPreference(): SkyPreference {
  try {
    const v = localStorage.getItem(PREF_KEY);
    return v === 'light' || v === 'dark' ? v : 'clock';
  } catch {
    return 'clock';
  }
}

function resolve(pref: SkyPreference): SkyPhase {
  if (pref === 'light') return 'day';
  if (pref === 'dark') return 'night';
  return phaseAt();
}

const THEME_COLOUR: Record<SkyPhase, string> = {
  dawn: '#faf0e9',
  day: '#ecf2f8',
  dusk: '#f0ebf6',
  night: '#0c101e',
};

function apply(phase: SkyPhase) {
  document.documentElement.dataset.sky = phase;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLOUR[phase]);
}

const listeners = new Set<(p: SkyPreference) => void>();
const placeListeners = new Set<() => void>();

function refresh() {
  apply(resolve(getSkyPreference()));
  placeListeners.forEach((l) => l());
}

/** Re-render when the saved place changes. */
export function usePlace(): Place | null {
  const [place, setPlace] = useState(getPlace);
  useEffect(() => {
    const l = () => setPlace(getPlace());
    placeListeners.add(l);
    return () => {
      placeListeners.delete(l);
    };
  }, []);
  return place;
}

export function setSkyPreference(pref: SkyPreference) {
  try {
    if (pref === 'clock') localStorage.removeItem(PREF_KEY);
    else localStorage.setItem(PREF_KEY, pref);
  } catch {
    // preference just won't persist
  }
  apply(resolve(pref));
  listeners.forEach((l) => l(pref));
}

/** Keeps <html data-sky> in step with the sun. Mount once, near the root. */
export function useSkyClock(): SkyPhase {
  const [pref, setPref] = useState<SkyPreference>(getSkyPreference);
  const [phase, setPhase] = useState<SkyPhase>(() => resolve(getSkyPreference()));

  useEffect(() => {
    listeners.add(setPref);
    return () => {
      listeners.delete(setPref);
    };
  }, []);

  useEffect(() => {
    const update = () => {
      const p = resolve(pref);
      setPhase(p);
      apply(p);
    };
    const wake = () => {
      update();
      if (document.visibilityState === 'visible' && pref === 'clock') void refreshPlaceIfAllowed();
    };
    wake();
    placeListeners.add(update);
    const t = setInterval(update, 60_000);
    document.addEventListener('visibilitychange', wake);
    return () => {
      clearInterval(t);
      placeListeners.delete(update);
      document.removeEventListener('visibilitychange', wake);
    };
  }, [pref]);

  return phase;
}
