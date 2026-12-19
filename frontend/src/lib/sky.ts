import { useEffect, useState } from 'react';

export type SkyPhase = 'dawn' | 'day' | 'dusk' | 'night';
export type SkyPreference = 'clock' | 'light' | 'dark';

const PREF_KEY = 'hmm_sky';

export function phaseAt(date = new Date()): SkyPhase {
  const h = date.getHours() + date.getMinutes() / 60;
  if (h >= 5 && h < 9) return 'dawn';
  if (h >= 9 && h < 17) return 'day';
  if (h >= 17 && h < 21) return 'dusk';
  return 'night';
}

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

/** Keeps <html data-sky> in step with the clock. Mount once, near the root. */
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
    update();
    const t = setInterval(update, 60_000);
    document.addEventListener('visibilitychange', update);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', update);
    };
  }, [pref]);

  return phase;
}
