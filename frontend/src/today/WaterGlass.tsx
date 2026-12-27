import { useEffect, useRef, type ReactNode } from 'react';
import { Fluid, R } from '../lib/fluid.ts';
import { reducedMotion } from '../lib/motion.tsx';
import { watchTilt, type Tilt } from '../lib/tilt.ts';
import { Waterline } from '../lib/waterline.ts';

// The glass at the centre of the Day Dial: one flat colour of water that behaves
// like water. The liquid itself is in lib/fluid.ts, and its outline is drawn by
// lib/waterline.ts.
//
// The accelerometer reads gravity and movement together, which is exactly what
// the water in a moving glass feels, so readings go straight in as its pull:
// tilting pours it to the low side, and shaking throws it about. It then sloshes
// for a couple of seconds until it comes to rest, level with the world.
//
// The readout is rendered twice: in ink, and in white in a layer clipped to the
// water every frame, so the figures change colour exactly at the waterline.

/** Movement is felt a little more strongly than gravity, so a shake reads as one. */
const SHAKE = 1.5;
const MAX_PULL = 4;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

class Water {
  private fluid = new Fluid();
  private line = new Waterline();
  private fill = 0;
  private calm = 0;
  private time = 0;
  // Pull on the water in g, y pointing down: as felt now, and its steady part.
  private pull = { x: 0, y: 1 };
  private steady = { x: 0, y: 1 };
  private down = { x: 0, y: 1 };
  private asleep = { x: 0, y: 0 };
  /** Seconds since anything last stirred the water. */
  private quiet = 0;

  /** Show a still, level surface (reduced motion). */
  rest(fill: number) {
    this.fill = fill;
    this.calm = 1;
  }

  fillTo(fill: number) {
    this.fill = fill;
    this.fluid.fillTo(fill);
  }

  /** Full to the brim, with nowhere to slosh: movement and touch do nothing. */
  private get brimming() {
    return this.fill >= 1 && this.fluid.settledCount;
  }

  touch(x: number, y: number) {
    if (this.brimming) return;
    this.wake();
    this.fluid.push(x, y);
  }

  /** A reading from the accelerometer. */
  sense(up: Tilt) {
    const now = { x: -up.x, y: up.y };
    this.steady.x += (now.x - this.steady.x) * 0.12;
    this.steady.y += (now.y - this.steady.y) * 0.12;
    const jx = (now.x - this.steady.x) * SHAKE;
    const jy = (now.y - this.steady.y) * SHAKE;
    if (Math.hypot(jx, jy) > 0.12) this.wake();

    // Lying flat there is no "down" across the screen: keep the last one, and
    // never let the pull fade so far that the water floats.
    const size = Math.hypot(this.steady.x, this.steady.y);
    if (size > 0.2) this.down = { x: this.steady.x / size, y: this.steady.y / size };
    const hold = Math.max(size, 0.6);
    this.pull = {
      x: clamp(this.down.x * hold + jx, -MAX_PULL, MAX_PULL),
      y: clamp(this.down.y * hold + jy, -MAX_PULL, MAX_PULL),
    };
  }

  private wake() {
    this.quiet = 0;
    this.asleep = { x: 0, y: 0 };
  }

  advance(dt: number) {
    this.time += dt;
    const { fluid, down, asleep } = this;
    if (this.brimming) {
      // The last of the pour closes over, then the glass stays solid.
      this.calm = Math.min(1, this.calm + dt * 2.5);
      if (this.calm === 1) return;
    }
    // At rest the level line is all that shows, so the particles can stop until
    // something moves them: a touch, a jolt, more water, or a turn of 2 degrees.
    if (fluid.settledCount && asleep.x * down.x + asleep.y * down.y > 0.9994) return;
    fluid.advance(dt, this.pull.x, this.pull.y);
    this.quiet = fluid.settledCount ? this.quiet + dt : 0;
    // Calm once it has slowed down, or failing that a little while after the
    // last disturbance, so the level can always be read.
    const slow = (CALM_FROM - fluid.speed) / (CALM_FROM - CALM_TO);
    const still = fluid.settledCount ? clamp(Math.max(slow, this.quiet - SETTLE), 0, 1) : 0;
    if (!this.brimming) this.calm += (still - this.calm) * Math.min(1, dt * (still > this.calm ? 2.5 : 14));
    if (this.calm > 0.995) {
      this.calm = 1;
      this.asleep = { ...down };
    }
  }

  /** Draws the water and returns its outline as a clip-path for the readout. */
  draw(ctx: CanvasRenderingContext2D, px: number, cssPx: number, colour: string): string {
    const k = px / (R * 2);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, px, px);
    ctx.setTransform(k, 0, 0, k, px / 2, px / 2);
    ctx.fillStyle = colour;
    ctx.beginPath();
    const css = cssPx / (R * 2);
    let clip = '';
    const level = { fill: this.fill, dx: this.down.x, dy: this.down.y, calm: this.calm, time: this.time };
    this.line.trace(this.fluid, level, (points) => {
      for (let i = 0; i < points.length; i += 2) {
        const x = points[i];
        const y = points[i + 1];
        if (i) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
        clip += `${i ? 'L' : 'M'}${((x + R) * css).toFixed(1)} ${((y + R) * css).toFixed(1)}`;
      }
      ctx.closePath();
      clip += 'Z';
    });
    ctx.fill();
    const { drops } = this.line;
    for (let i = 0; i < drops.length; i += 3) {
      ctx.beginPath();
      ctx.arc(drops[i], drops[i + 1], drops[i + 2], 0, Math.PI * 2);
      ctx.fill();
    }
    return clip ? `path('${clip}')` : 'inset(100% 0 0 0)';
  }
}

/** Speeds between which the moving water hands over to the level line. */
const CALM_FROM = 26;
const CALM_TO = 9;
/** Seconds of sloshing after a shake before it is eased to rest. */
const SETTLE = 1.8;

const readColour = () => `rgb(${getComputedStyle(document.documentElement).getPropertyValue('--water-fill').trim()})`;

interface Props {
  /** 0 to 1. */
  fill: number;
  /** Drawn above the water in ink, and in white wherever it is under water. */
  readout: (submerged: boolean) => ReactNode;
}

export default function WaterGlass({ fill, readout }: Props) {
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
      const clip = w.draw(ctx, el.width, el.clientWidth, colour);
      if (under.current) under.current.style.clipPath = clip;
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
      if (now - start > 300) w.fillTo(latest.current);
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

  // Frames pick up a new level by themselves; with reduced motion there are none.
  useEffect(() => {
    if (reducedMotion()) paint.current();
  }, [fill]);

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
