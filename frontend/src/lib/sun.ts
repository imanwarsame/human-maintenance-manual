// Sunrise and sunset for a place and day, worked out on the device. This is
// the standard low-precision solar position (as used by SunCalc and the NOAA
// tables): good to a minute or two, which is plenty for changing the light.

const RAD = Math.PI / 180;
const DAY_MS = 86_400_000;
const J1970 = 2440588;
const J2000 = 2451545;
const J0 = 0.0009;
const OBLIQUITY = RAD * 23.4397;
const H0 = -0.833 * RAD; // sun's upper edge on the horizon, with refraction

const toDays = (d: Date) => d.valueOf() / DAY_MS - 0.5 + J1970 - J2000;
const fromJulian = (j: number) => new Date((j + 0.5 - J1970) * DAY_MS);

export type SunDay =
  | { kind: 'normal'; rise: Date; set: Date }
  | { kind: 'polar-day' } // the sun never sets
  | { kind: 'polar-night' }; // the sun never rises

/** Sunrise and sunset on the local calendar day of `date`. */
export function sunTimes(date: Date, lat: number, lon: number): SunDay {
  const noon = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12);
  const lw = RAD * -lon;
  const phi = RAD * lat;
  const d = toDays(noon);
  const n = Math.round(d - J0 - lw / (2 * Math.PI));
  const ds = J0 + lw / (2 * Math.PI) + n;
  const M = RAD * (357.5291 + 0.98560028 * ds);
  const C = RAD * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M));
  const L = M + C + RAD * 102.9372 + Math.PI;
  const dec = Math.asin(Math.sin(OBLIQUITY) * Math.sin(L));
  const transit = (a: number) => J2000 + a + 0.0053 * Math.sin(M) - 0.0069 * Math.sin(2 * L);
  const jNoon = transit(ds);

  const cosW = (Math.sin(H0) - Math.sin(phi) * Math.sin(dec)) / (Math.cos(phi) * Math.cos(dec));
  if (cosW < -1) return { kind: 'polar-day' };
  if (cosW > 1) return { kind: 'polar-night' };
  const w = Math.acos(cosW);
  const jSet = transit(J0 + (w + lw) / (2 * Math.PI) + n);
  const jRise = jNoon - (jSet - jNoon);
  return { kind: 'normal', rise: fromJulian(jRise), set: fromJulian(jSet) };
}
