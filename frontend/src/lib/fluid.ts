// A small 2D liquid in a round glass, for the water on Today.
//
// It is a FLIP simulation: particles carry the water, and each step their speeds
// are copied to a grid, made incompressible there, and handed back. That is what
// makes it heap up, fold over, break into drops and slosh back like water, where
// a line of springs could only ripple.
//
// Units: the glass has radius 80 and its middle is (0, 0), y pointing down.

export const R = 80;

const H = 6.4; // grid cell
const N = Math.ceil((R * 2) / H) + 3; // cells along a side, with a margin
const HALF = (N * H) / 2;
const SIZE = 1.9; // particle radius
const AREA = 13.8; // what one particle stands for, loosely packed
const MAX = Math.ceil((Math.PI * R * R) / AREA) + 40;
const WALL = R - SIZE;

/** Pull of 1 g. Chosen for how it feels: about one slosh a second. */
const G = 1700;
const STEP = 1 / 120;
const PRESSURE_STEPS = 32;
const SPREAD_STEPS = 16;
/** How much of any crowding is undone in a step. */
const EASE = 0.12;
/** Share of the particles' own motion that is kept; the rest is smoothed away. */
const LIVELY = 0.975;
const TOP_SPEED = 750;

const at = (i: number, j: number) => i * N + j;
const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

/** How much of the segment a..b lies inside the glass (one axis fixed at c). */
function open(c: number, a: number, b: number): number {
  const r2 = R * R - c * c;
  if (r2 <= 0) return 0;
  const half = Math.sqrt(r2);
  const f = Math.max(0, Math.min(b, half) - Math.max(a, -half)) / (b - a);
  return f < 0.12 ? 0 : f;
}

/** Particles that fill the glass to a height, given as a fraction of it. */
function countFor(fill: number): number {
  const d = R - clamp(fill, 0, 1) * R * 2; // the surface, below the middle
  const area = R * R * Math.acos(d / R) - d * Math.sqrt(Math.max(0, R * R - d * d));
  // A full glass keeps a sliver of air, so there is something to see when shaken.
  return Math.round(Math.min(area, Math.PI * R * R * 0.95) / AREA);
}

export class Fluid {
  count = 0;
  readonly x = new Float32Array(MAX);
  readonly y = new Float32Array(MAX);
  private vx = new Float32Array(MAX);
  private vy = new Float32Array(MAX);
  /** Typical speed of the water; near zero at rest. */
  speed = 0;

  private u = new Float32Array(N * N);
  private v = new Float32Array(N * N);
  private u0 = new Float32Array(N * N);
  private v0 = new Float32Array(N * N);
  private wu = new Float32Array(N * N);
  private wv = new Float32Array(N * N);
  // How open each cell edge is. Partly open edges let water glide along the
  // curve of the glass rather than catching on a staircase of cells.
  private openU = new Float32Array(N * N);
  private openV = new Float32Array(N * N);
  private wet = new Uint8Array(N * N);
  /** What `crowd` reads when a cell is packed; less where the wall cuts it. */
  private full = new Float32Array(N * N);
  private cut = new Uint8Array(N * N);
  private cells = new Int32Array(N * N);
  private known = new Uint8Array(N * N);
  private crowd = new Float32Array(N * N);
  private first = new Int32Array(N * N + 1);
  private sorted = new Int32Array(MAX);

  private want = 0;
  private rate = 0;
  private owed = 0;
  private carry = 0;

  constructor() {
    for (let i = 0; i < N; i++) {
      for (let j = 0; j < N; j++) {
        const x = i * H - HALF;
        const y = j * H - HALF;
        this.openU[at(i, j)] = open(x, y, y + H);
        this.openV[at(i, j)] = open(y, x, x + H);
      }
    }
    const gap = H / 8;
    const room = new Float32Array(N * N);
    for (let x = -R + gap / 2; x < R; x += gap) {
      for (let y = -R + gap / 2; y < R; y += gap) {
        const r = Math.hypot(x, y);
        if (r < R) splat(this.full, null, x, y, 0.5, 0.5, (gap * gap) / AREA);
        if (r < WALL) room[this.cell(x, y)] += 1 / 64;
      }
    }
    // Slivers at the rim that can hardly hold a particle count as wall. Left
    // open they always look empty, and the water would drain into them for ever.
    for (let i = 1; i < N; i++) {
      for (let j = 1; j < N; j++) {
        const c = at(i, j);
        if (room[c] < 0.3 || room[c - N] < 0.3) this.openU[c] = 0;
        if (room[c] < 0.3 || room[c - 1] < 0.3) this.openV[c] = 0;
        this.cut[c] = room[c] > 0 && room[c] < 0.99 ? 1 : 0;
      }
    }
  }

  /** Pour in, or draw off, until the glass is filled to this height. */
  fillTo(fill: number) {
    const want = countFor(fill);
    if (want === this.want) return;
    this.want = want;
    this.rate = Math.max(380, Math.abs(want - this.count) / 1.1);
  }

  get settledCount(): boolean {
    return this.count === this.want;
  }

  /** A finger on the glass pushes the water away from it. */
  push(x: number, y: number) {
    for (let p = 0; p < this.count; p++) {
      const dx = this.x[p] - x;
      const dy = this.y[p] - y;
      const d = Math.hypot(dx, dy) + 0.01;
      if (d > 34) continue;
      const f = (1 - d / 34) * 330;
      this.vx[p] += (dx / d) * f;
      this.vy[p] += (dy / d) * f;
    }
  }

  /** Move on by dt seconds, under a pull given in g. */
  advance(dt: number, gx: number, gy: number) {
    this.carry += Math.min(dt, 0.034);
    while (this.carry >= STEP) {
      this.carry -= STEP;
      this.step(gx, gy);
    }
  }

  private step(gx: number, gy: number) {
    this.pour(gx, gy);
    const { x, y, vx, vy, count } = this;
    if (!count) {
      this.speed = 0;
      return;
    }
    for (let p = 0; p < count; p++) {
      vx[p] += gx * G * STEP;
      vy[p] += gy * G * STEP;
      const s = Math.hypot(vx[p], vy[p]);
      if (s > TOP_SPEED) {
        vx[p] *= TOP_SPEED / s;
        vy[p] *= TOP_SPEED / s;
      }
      x[p] += vx[p] * STEP;
      y[p] += vy[p] * STEP;
    }
    this.contain();
    this.separate();
    this.contain();
    this.toGrid();
    this.solve(this.u, this.v, PRESSURE_STEPS, null);
    this.fromGrid();
    this.uncrowd();
    this.slowSwirl();
  }

  private pour(gx: number, gy: number) {
    if (this.count === this.want) {
      this.owed = 0;
      return;
    }
    const g = Math.hypot(gx, gy) || 1;
    const dx = gx / g;
    const dy = gy / g;
    this.owed += this.rate * STEP;
    while (this.owed >= 1 && this.count !== this.want) {
      this.owed--;
      if (this.count < this.want) {
        // A stream from the top of the glass, whichever side that is.
        const p = this.count++;
        const side = (Math.random() - 0.5) * 15;
        const down = -R + 7 + Math.random() * 5;
        this.x[p] = dx * down - dy * side;
        this.y[p] = dy * down + dx * side;
        this.vx[p] = dx * 230;
        this.vy[p] = dy * 230;
      } else {
        // Take from near the surface.
        let best = 0;
        let high = Infinity;
        for (let k = 0; k < 14; k++) {
          const p = (Math.random() * this.count) | 0;
          const depth = this.x[p] * dx + this.y[p] * dy;
          if (depth < high) {
            high = depth;
            best = p;
          }
        }
        const last = --this.count;
        for (const a of [this.x, this.y, this.vx, this.vy]) a[best] = a[last];
      }
    }
  }

  private contain() {
    const { x, y, vx, vy } = this;
    for (let p = 0; p < this.count; p++) {
      const r = Math.hypot(x[p], y[p]);
      if (r <= WALL) continue;
      const nx = x[p] / r;
      const ny = y[p] / r;
      x[p] = nx * WALL;
      y[p] = ny * WALL;
      const out = vx[p] * nx + vy[p] * ny;
      if (out > 0) {
        vx[p] -= nx * out;
        vy[p] -= ny * out;
      }
    }
  }

  private cell(x: number, y: number): number {
    return at(clamp(((x + HALF) / H) | 0, 0, N - 1), clamp(((y + HALF) / H) | 0, 0, N - 1));
  }

  /** Nudge overlapping particles apart, so the water keeps its volume. */
  private separate() {
    const { x, y, first, sorted, count } = this;
    first.fill(0);
    for (let p = 0; p < count; p++) first[this.cell(x[p], y[p])]++;
    let sum = 0;
    for (let c = 0; c <= N * N; c++) first[c] = sum += c < N * N ? first[c] : 0;
    for (let p = 0; p < count; p++) sorted[--first[this.cell(x[p], y[p])]] = p;

    const near = SIZE * 2;
    for (let p = 0; p < count; p++) {
      const i0 = clamp(((x[p] - near + HALF) / H) | 0, 0, N - 1);
      const i1 = clamp(((x[p] + near + HALF) / H) | 0, 0, N - 1);
      const j0 = clamp(((y[p] - near + HALF) / H) | 0, 0, N - 1);
      const j1 = clamp(((y[p] + near + HALF) / H) | 0, 0, N - 1);
      for (let i = i0; i <= i1; i++) {
        for (let j = j0; j <= j1; j++) {
          const c = at(i, j);
          for (let k = first[c]; k < first[c + 1]; k++) {
            const q = sorted[k];
            if (q <= p) continue;
            const dx = x[q] - x[p];
            const dy = y[q] - y[p];
            const d2 = dx * dx + dy * dy;
            if (d2 >= near * near || d2 === 0) continue;
            const d = Math.sqrt(d2);
            const s = (0.5 * (near - d)) / d;
            x[p] -= dx * s;
            y[p] -= dy * s;
            x[q] += dx * s;
            y[q] += dy * s;
          }
        }
      }
    }
  }

  private toGrid() {
    const { x, y, vx, vy, u, v, wu, wv, wet, crowd } = this;
    for (const a of [u, v, wu, wv, crowd]) a.fill(0);
    wet.fill(0);
    for (let p = 0; p < this.count; p++) {
      wet[this.cell(x[p], y[p])] = 1;
      splat(u, wu, x[p], y[p], 0, 0.5, vx[p]);
      splat(v, wv, x[p], y[p], 0.5, 0, vy[p]);
      splat(crowd, null, x[p], y[p], 0.5, 0.5, 1);
    }
    for (let c = 0; c < N * N; c++) {
      if (wu[c]) u[c] /= wu[c];
      if (wv[c]) v[c] /= wv[c];
      // A cell the wall cuts may miss out on a particle by chance.
      if (this.cut[c] && crowd[c] > this.full[c] * 0.5) wet[c] = 1;
    }
    this.u0.set(u);
    this.v0.set(v);
  }

  /**
   * Adjust a flow, cell by cell, until each wet cell lets out `out` more than it
   * takes in: nothing, for water that neither piles up nor opens gaps.
   */
  private solve(u: Float32Array, v: Float32Array, rounds: number, out: Float32Array | null) {
    const { openU, openV, wet, cells } = this;
    let count = 0;
    for (let c = N; c < N * (N - 1); c++) {
      if (wet[c] && openU[c] + openU[c + N] + openV[c] + openV[c + 1] > 0) cells[count++] = c;
    }
    for (let n = 0; n < rounds; n++) {
      for (let k = 0; k < count; k++) {
        const c = cells[k];
        const l = openU[c];
        const r = openU[c + N];
        const t = openV[c];
        const b = openV[c + 1];
        const s = l + r + t + b;
        let flow = r * u[c + N] - l * u[c] + b * v[c + 1] - t * v[c];
        if (out) flow -= (out[c] * s) / 4;
        const push = (-flow / s) * 1.8;
        if (l) u[c] -= push;
        if (r) u[c + N] += push;
        if (t) v[c] -= push;
        if (b) v[c + 1] += push;
      }
    }
  }

  /**
   * Ease crowded cells apart. This moves the particles without changing their
   * speed: done through the flow, it would keep the water simmering at rest.
   */
  private uncrowd() {
    const { x, y, u, v, crowd, wu, wv } = this;
    for (let c = 0; c < N * N; c++) {
      const full = this.full[c];
      crowd[c] = full > 0.3 ? Math.max(0, crowd[c] / full - 1) * H * EASE : 0;
    }
    u.fill(0);
    v.fill(0);
    this.solve(u, v, SPREAD_STEPS, crowd);
    this.extend(u, null, wu, this.openU);
    this.extend(v, null, wv, this.openV);
    for (let p = 0; p < this.count; p++) {
      const dx = sample(u, x[p], y[p], 0, 0.5);
      const dy = sample(v, x[p], y[p], 0.5, 0);
      x[p] += dx;
      y[p] += dy;
    }
  }

  private fromGrid() {
    const { x, y, vx, vy, u, v, u0, v0 } = this;
    // From here on u0 and v0 hold the change the solver made.
    for (let c = 0; c < N * N; c++) {
      u0[c] = u[c] - u0[c];
      v0[c] = v[c] - v0[c];
    }
    this.extend(u, u0, this.wu, this.openU);
    this.extend(v, v0, this.wv, this.openV);
    let energy = 0;
    for (let p = 0; p < this.count; p++) {
      // Mostly its own speed plus the change the grid made, which keeps the
      // water lively, and a little of the smooth flow, which settles it.
      const px = x[p];
      const py = y[p];
      vx[p] = LIVELY * (vx[p] + sample(u0, px, py, 0, 0.5)) + (1 - LIVELY) * sample(u, px, py, 0, 0.5);
      vy[p] = LIVELY * (vy[p] + sample(v0, px, py, 0.5, 0)) + (1 - LIVELY) * sample(v, px, py, 0.5, 0);
      energy += vx[p] * vx[p] + vy[p] * vy[p];
    }
    this.speed = Math.sqrt(energy / this.count);
  }

  /**
   * A nearly full round glass will spin like a top long after its surface has
   * gone flat. The fuller it is, the more the glass drags on that spin.
   */
  private slowSwirl() {
    const { x, y, vx, vy, count } = this;
    const grip = clamp((count / MAX - 0.4) / 0.4, 0, 1) * STEP * 6;
    if (!grip) return;
    let turn = 0;
    let size = 0;
    for (let p = 0; p < count; p++) {
      turn += x[p] * vy[p] - y[p] * vx[p];
      size += x[p] * x[p] + y[p] * y[p];
    }
    const spin = (turn / size) * grip;
    for (let p = 0; p < count; p++) {
      vx[p] += y[p] * spin;
      vy[p] -= x[p] * spin;
    }
  }

  /**
   * Carry the flow a little way into the wall and the air. Without this a
   * particle against the glass finds no flow beside it and falls on its own.
   */
  private extend(flow: Float32Array, change: Float32Array | null, weight: Float32Array, isOpen: Float32Array) {
    const { known } = this;
    for (let c = 0; c < N * N; c++) known[c] = weight[c] && isOpen[c] ? 1 : 0;
    for (let pass = 2; pass < 4; pass++) {
      for (let i = 1; i < N - 1; i++) {
        for (let j = 1; j < N - 1; j++) {
          const c = at(i, j);
          if (known[c]) continue;
          let n = 0;
          let f = 0;
          let d = 0;
          for (let a = -N; a <= N; a += N) {
            for (let b = -1; b <= 1; b++) {
              const k = known[c + a + b];
              if (!k || k >= pass) continue;
              n++;
              f += flow[c + a + b];
              if (change) d += change[c + a + b];
            }
          }
          if (!n) continue;
          flow[c] = f / n;
          if (change) change[c] = d / n;
          known[c] = pass;
        }
      }
    }
  }
}

/** Share a particle's value between the four grid points round it. */
function splat(grid: Float32Array, weight: Float32Array | null, x: number, y: number, ox: number, oy: number, value: number) {
  const fx = clamp((x + HALF) / H - ox, 0, N - 1.001);
  const fy = clamp((y + HALF) / H - oy, 0, N - 1.001);
  const i = fx | 0;
  const j = fy | 0;
  const tx = fx - i;
  const ty = fy - j;
  const c = at(i, j);
  const a = (1 - tx) * (1 - ty);
  const b = tx * (1 - ty);
  const d = (1 - tx) * ty;
  const e = tx * ty;
  grid[c] += a * value;
  grid[c + N] += b * value;
  grid[c + 1] += d * value;
  grid[c + N + 1] += e * value;
  if (!weight) return;
  weight[c] += a;
  weight[c + N] += b;
  weight[c + 1] += d;
  weight[c + N + 1] += e;
}

/** Read a grid between its points. */
function sample(grid: Float32Array, x: number, y: number, ox: number, oy: number): number {
  const fx = clamp((x + HALF) / H - ox, 0, N - 1.001);
  const fy = clamp((y + HALF) / H - oy, 0, N - 1.001);
  const i = fx | 0;
  const j = fy | 0;
  const tx = fx - i;
  const ty = fy - j;
  const c = at(i, j);
  return (1 - tx) * ((1 - ty) * grid[c] + ty * grid[c + 1]) + tx * ((1 - ty) * grid[c + N] + ty * grid[c + N + 1]);
}
