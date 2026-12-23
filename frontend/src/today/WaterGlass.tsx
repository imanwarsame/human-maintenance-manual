import { useEffect, useRef, type ReactNode } from 'react';
import { reducedMotion } from '../lib/motion.tsx';
import { watchTilt, type Tilt } from '../lib/tilt.ts';

// The glass at the centre of the Day Dial: one flat colour with a live surface.
// The surface is a row of springs joined to their neighbours, so a drop landing
// or a finger sends real waves to the rim and back.
//
// Tilting the phone keeps the water level with the world. Because the glass is
// round, the whole simulation runs upright in its own frame, and that frame is
// simply turned: it swings after "up" like a heavy pendulum, which is the slosh.
// Shaking kicks the frame and the springs, and throws spray off the surface.
//
// The readout is rendered twice: in ink, and in white in a layer clipped to the
// water every frame, so the figures change colour exactly at the waterline.

// Units: the glass has radius 80 and its middle is (0, 0), y pointing down.
const R = 80;
const COLS = 41;
const DX = (R * 2) / (COLS - 1);
const STEP = 1 / 120;
const GRAVITY = 560;
/** How far past the rim the resting surface goes when full, so no trough shows. */
const OVERFILL = 14;
const MAX_WAVE = 30;
/** A jolt has to be this strong (in g) to count as a shake rather than a wobble. */
const SHAKE = 0.35;

interface Drop {
  x: number;
  y: number;
  v: number;
}
interface Spray extends Drop {
  vx: number;
  r: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const between = (a: number, b: number) => a + Math.random() * (b - a);

function levelFor(fill: number): number {
  // The last few per cent rise past the rim: a full glass is full to the brim.
  return R - fill * R * 2 - clamp((fill - 0.96) / 0.04, 0, 1) * OVERFILL;
}

class Water {
  private h = new Float32Array(COLS);
  private v = new Float32Array(COLS);
  private level = levelFor(0);
  private levelV = 0;
  private target = levelFor(0);
  private t = 0;
  private carry = 0;
  private drops: Drop[] = [];
  private spray: Spray[] = [];
  /** Turn of the water's frame, clockwise in radians, and where it is heading. */
  private angle = 0;
  private angleV = 0;
  private up: Tilt = { x: 0, y: 1 };

  /** Jump straight to a level, with a still surface (reduced motion). */
  rest(fill: number) {
    this.level = this.target = levelFor(fill);
    this.levelV = 0;
  }

  fillTo(fill: number) {
    this.target = levelFor(fill);
  }

  /** Let a drop fall; the level follows once it lands. */
  pour() {
    this.drops.push({ x: between(-14, 14), y: -R - 6, v: 40 });
  }

  get pouring() {
    return this.drops.length > 0;
  }

  /** Touch the glass at a point on screen. */
  touch(x: number, y: number) {
    this.poke(x * Math.cos(this.angle) + y * Math.sin(this.angle), 80);
  }

  private poke(x: number, force: number) {
    for (let i = 0; i < COLS; i++) {
      const d = (i * DX - R - x) / 14;
      this.v[i] += force * Math.exp(-d * d);
    }
  }

  /** A reading from the accelerometer. */
  sense(now: Tilt) {
    const jx = now.x - this.up.x;
    const jy = now.y - this.up.y;
    // Smooth out the hand's tremor; what is left over is movement.
    this.up = { x: this.up.x + jx * 0.18, y: this.up.y + jy * 0.18 };
    const jolt = Math.hypot(jx, jy);
    if (jolt < SHAKE) return;

    // Into the water's own frame: across the surface, and along up.
    const cos = Math.cos(this.angle);
    const sin = Math.sin(this.angle);
    const across = clamp(jx * cos - jy * sin, -2.5, 2.5);
    const along = clamp(jx * sin + jy * cos, -2.5, 2.5);
    this.angleV = clamp(this.angleV + across * 1.1, -9, 9);
    for (let i = 0; i < COLS; i++) {
      const x = (i * DX - R) / R;
      this.v[i] += across * -38 * Math.sin((x * Math.PI) / 2) + along * 34 * Math.cos(x * Math.PI * 1.5);
    }
    if (jolt < SHAKE * 2.4) return;
    const count = Math.min(5, Math.round(jolt * 2));
    for (let i = 0; i < count && this.spray.length < 24; i++) {
      const x = between(-R * 0.7, R * 0.7);
      this.spray.push({ x, y: this.surface(x) - 2, vx: across * 45 + between(-40, 40), v: -between(90, 150 + jolt * 45), r: between(1.6, 4.2) });
    }
  }

  private surface(x: number): number {
    const f = clamp((x + R) / DX, 0, COLS - 1.001);
    const i = Math.floor(f);
    return this.level + this.h[i] + (this.h[i + 1] - this.h[i]) * (f - i) + Math.sin(x * 0.04 + this.t * 1.2) * 3.5;
  }

  advance(dt: number) {
    this.carry += Math.min(dt, 0.05);
    while (this.carry >= STEP) {
      this.carry -= STEP;
      this.step();
    }
  }

  private step() {
    const { h, v } = this;
    this.t += STEP;

    // Level: critically damped, so it swells up without bouncing.
    this.levelV += (16 * (this.target - this.level) - 8 * this.levelV) * STEP;
    this.level += this.levelV * STEP;

    // Swing towards level. Lying flat there is no "up" across the screen, so the
    // pull fades out and the water stays where it was.
    const pull = clamp((Math.hypot(this.up.x, this.up.y) - 0.12) / 0.3, 0, 1);
    const off = Math.atan2(this.up.x, this.up.y) - this.angle;
    const away = Math.atan2(Math.sin(off), Math.cos(off)); // the short way round
    const swing = (55 * pull * away - 3.4 * this.angleV) * STEP;
    this.angleV += swing;
    this.angle += this.angleV * STEP;
    // Water lags behind a turning glass, piling up at one side.
    for (let i = 0; i < COLS; i++) v[i] += ((i * DX - R) / R) * swing * 14;

    let mean = 0;
    for (let i = 0; i < COLS; i++) {
      const l = h[i ? i - 1 : 0];
      const r = h[i < COLS - 1 ? i + 1 : i];
      v[i] += (700 * (l + r - 2 * h[i]) - 30 * h[i] - 3 * v[i]) * STEP;
    }
    for (let i = 0; i < COLS; i++) {
      h[i] = clamp(h[i] + v[i] * STEP, -MAX_WAVE, MAX_WAVE);
      mean += h[i] / COLS;
    }
    // Waves move water about; they never add or remove any.
    for (let i = 0; i < COLS; i++) h[i] -= mean * 0.2;

    this.drops = this.drops.filter((d) => {
      d.v += GRAVITY * STEP;
      d.y += d.v * STEP;
      if (d.y < Math.max(-R + 6, this.surface(d.x))) return true;
      this.poke(d.x, 120);
      return false;
    });
    this.spray = this.spray.filter((s) => {
      s.v += GRAVITY * STEP;
      s.x += s.vx * STEP;
      s.y += s.v * STEP;
      if (s.v < 0 || s.y < this.surface(s.x)) return Math.hypot(s.x, s.y) < R + 6;
      this.poke(s.x, s.r * 5);
      return false;
    });
  }

  /** The water as a clip-path on the glass's box. */
  clip(): string {
    const cos = Math.cos(this.angle);
    const sin = Math.sin(this.angle);
    const at = (x: number, y: number) =>
      `${(50 + ((x * cos - y * sin) / R) * 50).toFixed(2)}% ${(50 + ((x * sin + y * cos) / R) * 50).toFixed(2)}%`;
    const points: string[] = [];
    for (let x = -R; x <= R; x += 8) points.push(at(x, this.surface(x)));
    // Deep corners, so the rim stays covered however far it is turned.
    return `polygon(${points.join(',')},${at(R * 2, R * 2)},${at(-R * 2, R * 2)})`;
  }

  draw(ctx: CanvasRenderingContext2D, px: number, colour: string) {
    const k = px / (R * 2);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, px, px);
    ctx.setTransform(k, 0, 0, k, px / 2, px / 2);
    ctx.rotate(this.angle);
    ctx.fillStyle = colour;

    ctx.beginPath();
    ctx.moveTo(-R - 4, R + 4);
    for (let x = -R - 4; x <= R + 4; x += 4) ctx.lineTo(x, this.surface(x));
    ctx.lineTo(R + 4, R + 4);
    ctx.fill();

    for (const s of this.spray) {
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const { x, y } of this.drops) {
      ctx.beginPath();
      ctx.moveTo(x, y - 10);
      ctx.bezierCurveTo(x + 3.5, y - 4, x + 6, y - 1, x + 6, y + 3);
      ctx.arc(x, y + 3, 6, 0, Math.PI);
      ctx.bezierCurveTo(x - 6, y - 1, x - 3.5, y - 4, x, y - 10);
      ctx.fill();
    }
  }
}

const readColour = () => `rgb(${getComputedStyle(document.documentElement).getPropertyValue('--water-fill').trim()})`;

interface Props {
  /** 0 to 1. */
  fill: number;
  ml: number;
  /** Drawn above the water in ink, and in white wherever it is under water. */
  readout: (submerged: boolean) => ReactNode;
}

export default function WaterGlass({ fill, ml, readout }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const under = useRef<HTMLDivElement>(null);
  const water = useRef<Water | null>(null);
  const latest = useRef(fill);
  const paint = useRef<() => void>(() => {});
  latest.current = fill;

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext('2d');
    if (!el || !ctx) return;
    const w = new Water();
    water.current = w;
    const still = reducedMotion();
    let colour = readColour();

    paint.current = () => {
      if (still) w.rest(latest.current);
      w.draw(ctx, el.width, colour);
      if (under.current) under.current.style.clipPath = w.clip();
    };

    const resize = new ResizeObserver(() => {
      el.width = el.height = Math.max(1, Math.round(el.clientWidth * Math.min(3, window.devicePixelRatio || 1)));
      paint.current();
    });
    resize.observe(el);

    // The colour follows the sky.
    const sky = new MutationObserver(() => {
      colour = readColour();
      paint.current();
    });
    sky.observe(document.documentElement, { attributes: true, attributeFilter: ['data-sky'] });

    // Draws and listens to the accelerometer only while the glass is on screen.
    let raf = 0;
    let last = 0;
    let stopTilt = () => {};
    const start = performance.now();
    const frame = (now: number) => {
      const dt = last ? (now - last) / 1000 : 0;
      last = now;
      if (now - start > 300 && !w.pouring) w.fillTo(latest.current);
      w.advance(dt);
      paint.current();
      raf = requestAnimationFrame(frame);
    };
    const pause = () => {
      cancelAnimationFrame(raf);
      stopTilt();
      last = 0;
    };
    const seen = new IntersectionObserver((entries) => {
      pause();
      if (still || !entries[entries.length - 1].isIntersecting) return;
      raf = requestAnimationFrame(frame);
      stopTilt = watchTilt((up) => w.sense(up));
    });
    seen.observe(el);

    return () => {
      pause();
      resize.disconnect();
      sky.disconnect();
      seen.disconnect();
      water.current = null;
    };
  }, []);

  // Water that arrives falls in as a drop.
  const before = useRef(ml);
  useEffect(() => {
    const was = before.current;
    before.current = ml;
    if (reducedMotion()) paint.current();
    else if (ml > was) water.current?.pour();
  }, [ml, fill]);

  function touch(e: React.PointerEvent) {
    const r = box.current?.getBoundingClientRect();
    if (!r || reducedMotion()) return;
    const unit = (at: number, from: number, size: number) => ((at - from) / size) * R * 2 - R;
    water.current?.touch(unit(e.clientX, r.left, r.width), unit(e.clientY, r.top, r.height));
  }

  return (
    <div ref={box} className="absolute inset-0 overflow-hidden rounded-full bg-water/[.12]" onPointerDown={touch}>
      <canvas ref={canvas} className="absolute inset-0 h-full w-full" aria-hidden="true" />
      <div className="pointer-events-none absolute inset-0 grid place-items-center">{readout(false)}</div>
      <div ref={under} aria-hidden="true" className="pointer-events-none absolute inset-0 grid place-items-center" style={{ clipPath: 'inset(100% 0 0 0)' }}>
        {readout(true)}
      </div>
    </div>
  );
}
