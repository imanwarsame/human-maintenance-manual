import { reducedMotion } from './motion.tsx';

// Which way is up, from the phone's accelerometer, for the water glass.
//
// Android hands readings over freely. iPhones only do so after a tap, through a
// system prompt, and ask again each time the app is opened afresh, so askForTilt
// is called from the tap on the glass (and from the switch in Me). Saying no
// turns the switch off, so the app never nags.

const PREF_KEY = 'hmm_tilt';

type Asking = { requestPermission?: () => Promise<'granted' | 'denied'> };
const asking = (): Asking['requestPermission'] =>
  typeof DeviceMotionEvent === 'undefined' ? undefined : (DeviceMotionEvent as unknown as Asking).requestPermission;

/**
 * iOS reports the opposite sign to the standard. Having requestPermission is no
 * way to tell (Chrome has it too), and iPads call themselves Macs.
 */
const isApple = () => /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent);

export function tiltSupported(): boolean {
  return typeof DeviceMotionEvent !== 'undefined' && navigator.maxTouchPoints > 0;
}

export function getTiltPreference(): boolean {
  try {
    return localStorage.getItem(PREF_KEY) !== 'off';
  } catch {
    return true;
  }
}

export function setTiltPreference(on: boolean): void {
  try {
    if (on) localStorage.removeItem(PREF_KEY);
    else localStorage.setItem(PREF_KEY, 'off');
  } catch {
    // storage unavailable: the choice just won't be remembered
  }
}

let granted = false;
const onGrant = new Set<() => void>();

/** Resolves to whether readings will flow. Must be called straight from a tap. */
export async function askForTilt(): Promise<boolean> {
  if (!tiltSupported() || !getTiltPreference() || reducedMotion()) return false;
  const ask = asking();
  if (!ask || granted) return true;
  try {
    granted = (await ask.call(DeviceMotionEvent)) === 'granted';
  } catch {
    return false; // not from a tap, or already asking: try again next time
  }
  if (granted) onGrant.forEach((f) => f());
  else setTiltPreference(false);
  return granted;
}

export interface Tilt {
  /** The direction of up across the screen (x right, y up), in g. */
  x: number;
  y: number;
}

/** Calls back with each reading while the preference is on. Returns a stop function. */
export function watchTilt(onReading: (up: Tilt) => void): () => void {
  if (!tiltSupported() || !getTiltPreference() || reducedMotion()) return () => {};
  const sign = isApple() ? -1 : 1;
  const read = (e: DeviceMotionEvent) => {
    const a = e.accelerationIncludingGravity;
    if (a?.x == null || a.y == null) return;
    const x = (sign * a.x) / 9.81;
    const y = (sign * a.y) / 9.81;
    // Readings are fixed to the phone; turn them to match a rotated screen.
    const turn = ((screen.orientation?.angle ?? 0) * Math.PI) / 180;
    onReading({ x: x * Math.cos(turn) - y * Math.sin(turn), y: x * Math.sin(turn) + y * Math.cos(turn) });
  };
  // A listener added before permission stays silent on iOS, so add it again after.
  const listen = () => {
    window.removeEventListener('devicemotion', read);
    window.addEventListener('devicemotion', read);
  };
  listen();
  onGrant.add(listen);
  return () => {
    onGrant.delete(listen);
    window.removeEventListener('devicemotion', read);
  };
}
