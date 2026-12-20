/** @type {import('tailwindcss').Config} */

// Every colour is a CSS variable set by the current sky phase (see
// src/index.css). The palette follows the real time of day: dawn peach,
// clear-day blue, dusk lavender, night ink. Category hues stay constant in
// meaning across phases: water, fuel, effort, rest.
const v = (name) => `rgb(var(--${name}) / <alpha-value>)`;

export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  // Chart and bead hues are chosen at runtime by category name.
  safelist: [{ pattern: /^(text|bg|fill|stroke|ring)-(water|fuel|effort|rest|sun|ink)$/ }],
  theme: {
    extend: {
      colors: {
        sky: v('sky'),
        horizon: v('horizon'),
        cloud: v('cloud'),
        mist: v('mist'),
        well: v('well'),
        ink: {
          DEFAULT: v('ink'),
          soft: v('ink-soft'),
          faint: v('ink-faint'),
          ghost: v('ink-ghost'),
        },
        rule: v('rule'),
        sun: v('sun'),
        'on-sun': v('on-sun'),
        water: v('water'),
        fuel: v('fuel'),
        effort: v('effort'),
        rest: v('rest'),
        alarm: v('alarm'),
        better: v('better'),
        worse: v('worse'),
      },
      fontFamily: {
        display: ['"Bricolage Grotesque Variable"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        sans: ['"Figtree Variable"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        pebble: '1.375rem',
      },
      boxShadow: {
        lift: '0 1px 2px rgb(var(--shade) / 0.06), 0 6px 20px -8px rgb(var(--shade) / 0.18)',
        float: '0 2px 6px rgb(var(--shade) / 0.08), 0 18px 40px -12px rgb(var(--shade) / 0.32)',
      },
      transitionTimingFunction: {
        settle: 'cubic-bezier(0.22, 1, 0.36, 1)',
      },
      keyframes: {
        rise: {
          from: { opacity: '0', transform: 'translateY(10px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        appear: { from: { opacity: '0' }, to: { opacity: '1' } },
        pop: {
          '0%': { transform: 'scale(0.6)', opacity: '0' },
          '60%': { transform: 'scale(1.12)', opacity: '1' },
          '100%': { transform: 'scale(1)' },
        },
        ripple: {
          from: { transform: 'scale(0.4)', opacity: '0.55' },
          to: { transform: 'scale(1.6)', opacity: '0' },
        },
        // Slides the Day Dial's water by one wave period (160 SVG units).
        sway: {
          from: { transform: 'translateX(0)' },
          to: { transform: 'translateX(-160px)' },
        },
        breathe: {
          '0%, 100%': { transform: 'scale(1)', opacity: '1' },
          '50%': { transform: 'scale(1.18)', opacity: '0.75' },
        },
        // Seeds thrown out of a Burst: fly to (--bx, --by) and fade.
        burst: {
          '0%': { transform: 'translate(0,0) scale(1)', opacity: '1' },
          '70%': { opacity: '1' },
          '100%': { transform: 'translate(var(--bx),var(--by)) scale(0.2)', opacity: '0' },
        },
        // A tab icon landing: squash, overshoot, settle.
        nudge: {
          '0%': { transform: 'scale(0.7) rotate(-12deg)' },
          '55%': { transform: 'scale(1.18) rotate(6deg)' },
          '100%': { transform: 'scale(1) rotate(0)' },
        },
        // A drop of water falling into the glass by --fall.
        drop: {
          '0%': { transform: 'translateY(-14px) scale(0.6)', opacity: '0' },
          '20%': { opacity: '1' },
          '85%': { transform: 'translateY(var(--fall)) scale(1)', opacity: '1' },
          '100%': { transform: 'translateY(var(--fall)) scale(0.2,0.1)', opacity: '0' },
        },
        // The water surface rocking after something lands in it.
        slosh: {
          '0%': { transform: 'translateY(0)' },
          '25%': { transform: 'translateY(-7px)' },
          '50%': { transform: 'translateY(3px)' },
          '75%': { transform: 'translateY(-1.5px)' },
          '100%': { transform: 'translateY(0)' },
        },
        // Spray thrown up where a drop hits: up by --sy, sideways by --sx, then down.
        spray: {
          '0%': { transform: 'translate(0,0)', opacity: '0' },
          '10%': { opacity: '1' },
          '50%': { transform: 'translate(calc(var(--sx) * 0.6), var(--sy))' },
          '100%': { transform: 'translate(var(--sx), 6px)', opacity: '0' },
        },
        // A ring of light: rays push outward from the glass and fade.
        rays: {
          '0%': { transform: 'scale(0.82)', opacity: '0' },
          '30%': { opacity: '1' },
          '100%': { transform: 'scale(1.22)', opacity: '0' },
        },
        glow: {
          '0%, 100%': { opacity: '0' },
          '35%': { opacity: '1' },
        },
        twinkle: {
          '0%, 100%': { opacity: '0.25', transform: 'scale(0.8)' },
          '50%': { opacity: '1', transform: 'scale(1.1)' },
        },
        // Draws an SVG stroke that has pathLength=1.
        draw: {
          from: { strokeDashoffset: '1' },
          to: { strokeDashoffset: '0' },
        },
        // Wipes a chart in from the left.
        reveal: {
          from: { clipPath: 'inset(0 100% 0 0)' },
          to: { clipPath: 'inset(0 0 0 0)' },
        },
        'grow-x': { from: { transform: 'scaleX(0)' }, to: { transform: 'scaleX(1)' } },
        'grow-y': { from: { transform: 'scaleY(0)' }, to: { transform: 'scaleY(1)' } },
        // The undo toast's fuse.
        fuse: { from: { transform: 'scaleX(1)' }, to: { transform: 'scaleX(0)' } },
        'toast-in': {
          '0%': { transform: 'translateY(24px) scale(0.9)', opacity: '0' },
          '60%': { transform: 'translateY(-3px) scale(1.02)', opacity: '1' },
          '100%': { transform: 'translateY(0) scale(1)' },
        },
        'roll-up': { from: { transform: 'translateY(60%)', opacity: '0' }, to: { transform: 'translateY(0)', opacity: '1' } },
        'roll-down': { from: { transform: 'translateY(-60%)', opacity: '0' }, to: { transform: 'translateY(0)', opacity: '1' } },
        'slide-left': { from: { transform: 'translateX(48px)', opacity: '0' }, to: { transform: 'translateX(0)', opacity: '1' } },
        'slide-right': { from: { transform: 'translateX(-48px)', opacity: '0' }, to: { transform: 'translateX(0)', opacity: '1' } },
        spin: { to: { transform: 'rotate(360deg)' } },
      },
      animation: {
        rise: 'rise 420ms cubic-bezier(0.22,1,0.36,1) both',
        appear: 'appear 240ms ease both',
        pop: 'pop 360ms cubic-bezier(0.22,1,0.36,1) both',
        ripple: 'ripple 700ms cubic-bezier(0.22,1,0.36,1) both',
        sway: 'sway 6s linear infinite',
        'sway-slow': 'sway 9s linear infinite',
        breathe: 'breathe 3.2s ease-in-out infinite',
        burst: 'burst 720ms cubic-bezier(0.16,1,0.3,1) both',
        nudge: 'nudge 520ms cubic-bezier(0.22,1,0.36,1) both',
        drop: 'drop 520ms cubic-bezier(0.55,0,0.75,0.4) both',
        slosh: 'slosh 900ms cubic-bezier(0.37,0,0.63,1) both',
        spray: 'spray 620ms cubic-bezier(0.22,1,0.36,1) both',
        rays: 'rays 1400ms cubic-bezier(0.22,1,0.36,1) both',
        glow: 'glow 1800ms ease-in-out both',
        twinkle: 'twinkle 3.6s ease-in-out infinite',
        draw: 'draw 900ms cubic-bezier(0.65,0,0.35,1) both',
        reveal: 'reveal 1000ms cubic-bezier(0.65,0,0.35,1) both',
        'grow-x': 'grow-x 900ms cubic-bezier(0.22,1,0.36,1) both',
        'grow-y': 'grow-y 620ms cubic-bezier(0.22,1.2,0.36,1) both',
        'toast-in': 'toast-in 520ms cubic-bezier(0.22,1,0.36,1) both',
        'roll-up': 'roll-up 260ms cubic-bezier(0.22,1,0.36,1) both',
        'roll-down': 'roll-down 260ms cubic-bezier(0.22,1,0.36,1) both',
        'slide-left': 'slide-left 380ms cubic-bezier(0.22,1,0.36,1) both',
        'slide-right': 'slide-right 380ms cubic-bezier(0.22,1,0.36,1) both',
        'spin-slow': 'spin 24s linear infinite',
      },
    },
  },
  plugins: [],
};
