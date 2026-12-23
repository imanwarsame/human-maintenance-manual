import { R, type Fluid } from './fluid.ts';

// Turns the particles into one smooth shape. Each particle spreads a soft blob
// over a grid; where the blobs add up to more than half of what solid water
// would, it is water, and the outline between is traced (marching squares).
//
// Particles are never perfectly still, so as the water calms down the shape
// blends into a true level line at exactly the logged amount.

const M = 56;
const GAP = (R * 2 + 12) / (M - 1);
const EDGE = R + 6;
const BLOB = 7.5;
const RIM = R - 6;
/** How far past the rim the calm surface goes when full, so no trough shows. */
const OVERFILL = 14;

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

export interface Level {
  fill: number;
  /** Unit vector pointing down. */
  dx: number;
  dy: number;
  /** 0: only the particles. 1: only the level line. */
  calm: number;
  time: number;
}

function spread(field: Float32Array, x: number, y: number) {
  const i0 = Math.max(0, Math.ceil((x - BLOB + EDGE) / GAP));
  const i1 = Math.min(M - 1, Math.floor((x + BLOB + EDGE) / GAP));
  const j0 = Math.max(0, Math.ceil((y - BLOB + EDGE) / GAP));
  const j1 = Math.min(M - 1, Math.floor((y + BLOB + EDGE) / GAP));
  for (let i = i0; i <= i1; i++) {
    const ex = i * GAP - EDGE - x;
    for (let j = j0; j <= j1; j++) {
      const ey = j * GAP - EDGE - y;
      const q = 1 - (ex * ex + ey * ey) / (BLOB * BLOB);
      if (q > 0) field[i * M + j] += q * q;
    }
  }
}

function sample(field: Float32Array, x: number, y: number): number {
  const fx = clamp((x + EDGE) / GAP, 0, M - 1.001);
  const fy = clamp((y + EDGE) / GAP, 0, M - 1.001);
  const i = fx | 0;
  const j = fy | 0;
  const tx = fx - i;
  const ty = fy - j;
  const c = i * M + j;
  return (1 - tx) * ((1 - ty) * field[c] + ty * field[c + 1]) + tx * ((1 - ty) * field[c + M] + ty * field[c + M + 1]);
}

// What the grid would read if the glass were packed with water. Dividing by it
// stops the water thinning out where it meets the wall.
const packed = new Float32Array(M * M);
{
  const s = 1.9 * 2;
  const row = (s * Math.sqrt(3)) / 2;
  for (let k = -30; k <= 30; k++) {
    for (let n = -30; n <= 30; n++) {
      const x = n * s + (k & 1 ? s / 2 : 0);
      if (Math.hypot(x, k * row) <= R - 1.9) spread(packed, x, k * row);
    }
  }
}

export class Waterline {
  private raw = new Float32Array(M * M);
  private field = new Float32Array(M * M);

  /** Particles flying free of the body of water: x, y and radius. */
  readonly drops: number[] = [];

  /** Work out the shape. `emit` gets each closed piece of it, point by point. */
  trace(fluid: Fluid, level: Level, emit: (points: number[]) => void) {
    const { raw, field } = this;
    const { calm, dx, dy, time } = level;
    this.drops.length = 0;
    raw.fill(0);
    if (calm < 1) {
      for (let p = 0; p < fluid.count; p++) spread(raw, fluid.x[p], fluid.y[p]);
      for (let c = 0; c < M * M; c++) raw[c] = packed[c] > 0.15 ? raw[c] / packed[c] : 0;
    }
    const brim = clamp((level.fill - 0.96) / 0.04, 0, 1) * OVERFILL;
    const line = R - level.fill * R * 2 - brim;
    for (let i = 0; i < M; i++) {
      for (let j = 0; j < M; j++) {
        const x = i * GAP - EDGE;
        const y = j * GAP - EDGE;
        let water = 0;
        if (calm < 1) {
          // At the wall and past it, carry on whatever is just inside.
          const r = Math.hypot(x, y);
          water = r > RIM ? sample(raw, (x / r) * RIM, (y / r) * RIM) : raw[i * M + j];
          water = Math.min(1, water);
        }
        if (calm > 0) {
          const along = x * dy - y * dx;
          const depth = x * dx + y * dy - line - Math.sin(along * 0.04 + time * 1.2) * 2.4;
          water += (clamp(0.5 + depth / 9, 0, 1) - water) * calm;
        }
        field[i * M + j] = water;
      }
    }

    if (calm < 0.9) {
      for (let p = 0; p < fluid.count; p++) {
        const lone = clamp((0.46 - sample(field, fluid.x[p], fluid.y[p])) / 0.2, 0, 1) * (1 - calm);
        if (lone > 0.05) this.drops.push(fluid.x[p], fluid.y[p], lone * (1.5 + ((p * 7) % 11) * 0.16));
      }
    }

    for (let j = 0; j < M - 1; j++) {
      let run: number | null = null; // start of a stretch of cells that are water all through
      for (let i = 0; i < M; i++) {
        const c = i * M + j;
        const a = i < M - 1 ? field[c] : 0;
        const b = i < M - 1 ? field[c + M] : 0;
        const d = i < M - 1 ? field[c + M + 1] : 0;
        const e = i < M - 1 ? field[c + 1] : 0;
        const solid = a >= 0.5 && b >= 0.5 && d >= 0.5 && e >= 0.5;
        const x = i * GAP - EDGE;
        const y = j * GAP - EDGE;
        if (solid) {
          run ??= x;
          continue;
        }
        if (run !== null) {
          emit([run, y, x, y, x, y + GAP, run, y + GAP]);
          run = null;
        }
        if (a < 0.5 && b < 0.5 && d < 0.5 && e < 0.5) continue;
        const points: number[] = [];
        const corner = (px: number, py: number, here: number, nx: number, ny: number, next: number) => {
          if (here >= 0.5) points.push(px, py);
          if (here >= 0.5 !== next >= 0.5) {
            const t = (0.5 - here) / (next - here);
            points.push(px + (nx - px) * t, py + (ny - py) * t);
          }
        };
        corner(x, y, a, x + GAP, y, b);
        corner(x + GAP, y, b, x + GAP, y + GAP, d);
        corner(x + GAP, y + GAP, d, x, y + GAP, e);
        corner(x, y + GAP, e, x, y, a);
        emit(points);
      }
    }
  }
}
