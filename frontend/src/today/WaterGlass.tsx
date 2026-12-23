import { useEffect, useRef, type ReactNode } from 'react';
import { reducedMotion } from '../lib/motion.tsx';

// The glass at the centre of the Day Dial, drawn on a canvas as a small liquid
// simulation. The surface is a row of springs joined to their neighbours, so a
// drop landing (or a finger) sends real waves out to the rim and back. Under it
// are light shafts and bubbles; over it, the shine of the glass.
//
// The readout is rendered twice: dark, and white in a layer that is clipped to
// the water every frame, so the figures change colour exactly at the waterline.

// Units: the glass has radius 80 and its middle is (0, 0).
const R = 80;
const COLS = 65;
const DX = (R * 2) / (COLS - 1);
const STEP = 1 / 120;
const GRAVITY = 520;
/** How far above the rim the resting surface goes when full, so no wave trough shows. */
const OVERFILL = 9;

type Rgb = string; // "r g b", from the CSS variables
interface Palette {
  lit: Rgb;
  mid: Rgb;
  deep: Rgb;
  drop: Rgb;
}
interface Drop {
  x: number;
  y: number;
  v: number;
}
interface Spray extends Drop {
  vx: number;
  r: number;
}
interface Bubble {
  x: number;
  y: number;
  r: number;
  phase: number;
  speed: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const between = (a: number, b: number) => a + Math.random() * (b - a);
const rgba = (c: Rgb, a: number) => `rgb(${c} / ${a})`;

function levelFor(fill: number): number {
  // The last few per cent rise past the rim: a full glass is full to the brim.
  const brim = clamp((fill - 0.96) / 0.04, 0, 1);
  return R - fill * R * 2 - brim * OVERFILL;
}

function readPalette(): Palette {
  const css = getComputedStyle(document.documentElement);
  const read = (name: string) => css.getPropertyValue(name).trim();
  return { lit: read('--water-lit'), mid: read('--water-mid'), deep: read('--water-deep'), drop: read('--water') };
}

class Liquid {
  palette = readPalette();
  private h = new Float32Array(COLS);
  private v = new Float32Array(COLS);
  private level = levelFor(0);
  private levelV = 0;
  private target = levelFor(0);
  private t = 0;
  private carry = 0;
  private drops: Drop[] = [];
  private spray: Spray[] = [];
  private bubbles: Bubble[] = [];

  /** Jump straight to a level, with a still surface (reduced motion). */
  rest(fill: number) {
    this.level = this.target = levelFor(fill);
    this.levelV = 0;
  }

  fillTo(fill: number) {
    this.target = levelFor(fill);
  }

  /** Let a drop fall; the level follows once it lands. */
  pour(x = between(-14, 14)) {
    this.drops.push({ x, y: -R - 6, v: 60 });
  }

  get pouring() {
    return this.drops.length > 0;
  }

  /** Push the surface down (positive) around x. */
  poke(x: number, force: number) {
    for (let i = 0; i < COLS; i++) {
      const d = (i * DX - R - x) / 9;
      this.v[i] += force * Math.exp(-d * d);
    }
  }

  fizz(count: number, x = 0, spread = R * 0.7, y?: number) {
    for (let i = 0; i < count && this.bubbles.length < 70; i++) {
      const bx = clamp(x + between(-spread, spread), -R * 0.8, R * 0.8);
      const floor = Math.sqrt(R * R - bx * bx);
      this.bubbles.push({
        x: bx,
        y: y === undefined ? between(floor * 0.4, floor) : y + between(0, 26),
        r: between(0.8, 3.2),
        phase: between(0, 6.3),
        speed: between(0.75, 1.25),
      });
    }
  }

  surface(x: number): number {
    const f = clamp((x + R) / DX, 0, COLS - 1.001);
    const i = Math.floor(f);
    const wave = this.h[i] + (this.h[i + 1] - this.h[i]) * (f - i);
    return this.level + wave + Math.sin(x * 0.045 + this.t * 1.5) * 2.4 + Math.sin(x * 0.083 - this.t * 2.1) * 1.1;
  }

  private backSurface(x: number): number {
    return this.level - 2 + (this.surface(-x) - this.level) * 0.7 + Math.sin(x * 0.036 - this.t * 1.1) * 3;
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

    // Level: a critically damped spring, so it swells up without bouncing.
    const w = 4.2;
    this.levelV += (w * w * (this.target - this.level) - 2 * w * this.levelV) * STEP;
    this.level += this.levelV * STEP;
    // Rising water is restless.
    if (this.levelV < -12) {
      this.poke(between(-R, R), between(-1, 1) * Math.min(26, -this.levelV * 0.3));
      if (Math.random() < 0.12) this.fizz(1);
    }

    for (let i = 0; i < COLS; i++) {
      const l = h[i ? i - 1 : 0];
      const r = h[i < COLS - 1 ? i + 1 : i];
      v[i] += (3200 * (l + r - 2 * h[i]) - 26 * h[i] - 1.9 * v[i]) * STEP;
    }
    for (let i = 0; i < COLS; i++) h[i] = clamp(h[i] + v[i] * STEP, -24, 24);

    this.drops = this.drops.filter((d) => {
      d.v += GRAVITY * STEP;
      d.y += d.v * STEP;
      const at = this.surface(d.x);
      if (d.y < Math.max(at, -R + 4)) return true;
      this.poke(d.x, 150);
      this.fizz(9, d.x, 12, Math.max(at, -R) + 6);
      for (let k = 0; k < 9; k++) {
        this.spray.push({ x: d.x, y: at - 1, vx: between(-60, 60), v: between(-150, -70), r: between(0.9, 2.4) });
      }
      return false;
    });

    this.spray = this.spray.filter((s) => {
      s.v += GRAVITY * STEP;
      s.x += s.vx * STEP;
      s.y += s.v * STEP;
      return Math.abs(s.x) < R && (s.v < 0 || s.y < this.surface(s.x));
    });

    if (Math.random() < STEP * 1.6) this.fizz(1);
    this.bubbles = this.bubbles.filter((b) => {
      b.phase += STEP * 3;
      b.y -= (12 + b.r * 9) * b.speed * STEP;
      b.x += Math.sin(b.phase) * 5 * STEP;
      if (b.x * b.x + b.y * b.y > R * R && b.y < 0) return false;
      if (b.y - b.r > this.surface(b.x)) return true;
      this.poke(b.x, -b.r * 1.5);
      return false;
    });
  }

  /** The water as a clip-path, in percentages of the glass's box. */
  clip(): string {
    const pct = (n: number) => `${(((n + R) / (R * 2)) * 100).toFixed(2)}%`;
    const points: string[] = [];
    for (let x = -R; x <= R; x += 5) points.push(`${pct(x)} ${pct(this.surface(x))}`);
    return `polygon(${points.join(',')},100% 101%,0% 101%)`;
  }

  draw(ctx: CanvasRenderingContext2D, px: number) {
    const { lit, mid, deep, drop } = this.palette;
    const k = px / (R * 2);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, px, px);
    ctx.setTransform(k, 0, 0, k, px / 2, px / 2);
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, Math.PI * 2);
    ctx.clip();

    // Empty glass
    const air = ctx.createRadialGradient(0, -10, R * 0.3, 0, 0, R);
    air.addColorStop(0, rgba(lit, 0.04));
    air.addColorStop(1, rgba(lit, 0.2));
    ctx.fillStyle = air;
    ctx.fillRect(-R, -R, R * 2, R * 2);

    // The far side of the surface, seen through the glass
    this.trace(ctx, (x) => this.backSurface(x));
    ctx.fillStyle = rgba(lit, 0.45);
    ctx.fill();

    // The body of the water: bright at the surface, darker with depth
    const top = Math.max(-R, this.level);
    const body = ctx.createLinearGradient(0, top - 4, 0, Math.max(R, top + 40));
    body.addColorStop(0, rgba(lit, 1));
    body.addColorStop(0.27, rgba(mid, 1));
    body.addColorStop(0.55, rgba(mid, 1));
    body.addColorStop(1, rgba(deep, 1));
    this.trace(ctx, (x) => this.surface(x));
    ctx.fillStyle = body;
    ctx.fill();

    ctx.save();
    ctx.clip();
    this.drawLight(ctx, top);
    this.drawBubbles(ctx);
    ctx.restore();

    // The waterline catches the light
    ctx.beginPath();
    for (let x = -R; x <= R; x += DX) ctx.lineTo(x, this.surface(x) + 0.6);
    ctx.strokeStyle = 'rgb(255 255 255 / 0.75)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = rgba(drop, 1);
    for (const s of this.spray) {
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const d of this.drops) {
      ctx.beginPath();
      ctx.moveTo(d.x, d.y - 13);
      ctx.bezierCurveTo(d.x + 5, d.y - 4, d.x + 6, d.y + 5, d.x, d.y + 5);
      ctx.bezierCurveTo(d.x - 6, d.y + 5, d.x - 5, d.y - 4, d.x, d.y - 13);
      ctx.fill();
    }

    this.drawGlass(ctx);
    ctx.restore();
  }

  private trace(ctx: CanvasRenderingContext2D, y: (x: number) => number) {
    ctx.beginPath();
    ctx.moveTo(-R, R + 2);
    for (let x = -R; x <= R; x += DX) ctx.lineTo(x, y(x));
    ctx.lineTo(R, R + 2);
    ctx.closePath();
  }

  /** Slow shafts of light from the surface. Faint, so the figures stay readable. */
  private drawLight(ctx: CanvasRenderingContext2D, top: number) {
    const fade = ctx.createLinearGradient(0, top, 0, top + 135);
    fade.addColorStop(0, rgba(this.palette.lit, 0.13));
    fade.addColorStop(1, rgba(this.palette.lit, 0));
    ctx.fillStyle = fade;
    for (let i = 0; i < 5; i++) {
      const x = -78 + i * 34 + Math.sin(this.t * 0.35 + i * 1.9) * 13;
      const w = 8 + Math.sin(this.t * 0.55 + i * 2.6) * 4;
      // Layered from wide to narrow, for a soft edge without a blur filter.
      for (const soft of [1.5, 1.15, 0.8, 0.45]) {
        ctx.beginPath();
        ctx.moveTo(x - w * soft, top - 12);
        ctx.lineTo(x + w * soft, top - 12);
        ctx.lineTo(x + w * soft * 2.6 + 28, top + 135);
        ctx.lineTo(x - w * soft * 2.6 + 28, top + 135);
        ctx.fill();
      }
    }
    // A pool of brightness drifting along the bottom
    const gx = Math.sin(this.t * 0.4) * 26;
    const pool = ctx.createRadialGradient(gx, R, 0, gx, R, 58);
    pool.addColorStop(0, rgba(this.palette.lit, 0.7));
    pool.addColorStop(1, rgba(this.palette.lit, 0));
    ctx.fillStyle = pool;
    ctx.fillRect(-R, 0, R * 2, R);
  }

  private drawBubbles(ctx: CanvasRenderingContext2D) {
    ctx.lineWidth = 0.6;
    ctx.strokeStyle = 'rgb(255 255 255 / 0.5)';
    for (const b of this.bubbles) {
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgb(255 255 255 / 0.14)';
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(b.x - b.r * 0.35, b.y - b.r * 0.35, b.r * 0.28, 0, Math.PI * 2);
      ctx.fillStyle = 'rgb(255 255 255 / 0.85)';
      ctx.fill();
    }
  }

  /** Thickness at the edge and two highlights turn the disc into a globe. */
  private drawGlass(ctx: CanvasRenderingContext2D) {
    const edge = ctx.createRadialGradient(0, 0, R * 0.78, 0, 0, R);
    edge.addColorStop(0, rgba(this.palette.deep, 0));
    edge.addColorStop(1, rgba(this.palette.deep, 0.38));
    ctx.fillStyle = edge;
    ctx.fillRect(-R, -R, R * 2, R * 2);

    ctx.lineCap = 'round';
    const shine = (from: number, to: number, r: number, width: number, alpha: number) => {
      ctx.beginPath();
      ctx.arc(0, 0, r, from * Math.PI, to * Math.PI);
      ctx.strokeStyle = `rgb(255 255 255 / ${alpha})`;
      ctx.lineWidth = width;
      ctx.stroke();
    };
    shine(1.13, 1.38, R - 8, 4.5, 0.55);
    shine(1.43, 1.46, R - 8, 4.5, 0.55);
    shine(0.12, 0.34, R - 6, 2, 0.35);
    shine(0, 2, R - 0.6, 1.2, 0.3);
  }
}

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
  const liquid = useRef<Liquid | null>(null);
  const latest = useRef(fill);
  const paint = useRef<() => void>(() => {});
  latest.current = fill;

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext('2d');
    if (!el || !ctx) return;
    const water = new Liquid();
    liquid.current = water;
    const still = reducedMotion();

    paint.current = () => {
      if (still) water.rest(latest.current);
      water.draw(ctx, el.width);
      if (under.current) under.current.style.clipPath = water.clip();
    };

    const resize = new ResizeObserver(() => {
      el.width = el.height = Math.max(1, Math.round(el.clientWidth * Math.min(3, window.devicePixelRatio || 1)));
      paint.current();
    });
    resize.observe(el);

    // The palette follows the sky.
    const sky = new MutationObserver(() => {
      water.palette = readPalette();
      paint.current();
    });
    sky.observe(document.documentElement, { attributes: true, attributeFilter: ['data-sky'] });

    // Runs only while the glass is on screen (and the browser pauses frames in
    // a hidden tab), so it costs nothing further down the page.
    let raf = 0;
    let last = 0;
    const start = performance.now();
    const frame = (now: number) => {
      const dt = last ? (now - last) / 1000 : 0;
      last = now;
      if (now - start > 300 && !water.pouring) water.fillTo(latest.current);
      water.advance(dt);
      paint.current();
      raf = requestAnimationFrame(frame);
    };
    const seen = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(raf);
      last = 0;
      if (entry.isIntersecting && !still) raf = requestAnimationFrame(frame);
    });
    seen.observe(el);

    return () => {
      cancelAnimationFrame(raf);
      resize.disconnect();
      sky.disconnect();
      seen.disconnect();
      liquid.current = null;
    };
  }, []);

  // Water that arrives falls in as a drop; filling the glass makes it fizz.
  const before = useRef({ ml, fill });
  useEffect(() => {
    const was = before.current;
    before.current = { ml, fill };
    if (reducedMotion()) {
      paint.current();
      return;
    }
    if (ml <= was.ml) return;
    liquid.current?.pour();
    if (was.fill >= 1 || fill < 1) return;
    const t = setTimeout(() => liquid.current?.fizz(45), 550);
    return () => clearTimeout(t);
  }, [ml, fill]);

  function touch(e: React.PointerEvent) {
    const r = box.current?.getBoundingClientRect();
    if (!r || reducedMotion()) return;
    liquid.current?.poke(((e.clientX - r.left) / r.width) * R * 2 - R, 70);
  }

  return (
    <div ref={box} className="absolute inset-0 overflow-hidden rounded-full" onPointerDown={touch}>
      <canvas ref={canvas} className="absolute inset-0 h-full w-full" aria-hidden="true" />
      <div className="pointer-events-none absolute inset-0 grid place-items-center">{readout(false)}</div>
      <div ref={under} aria-hidden="true" className="pointer-events-none absolute inset-0 grid place-items-center" style={{ clipPath: 'inset(100% 0 0 0)' }}>
        {readout(true)}
      </div>
    </div>
  );
}
