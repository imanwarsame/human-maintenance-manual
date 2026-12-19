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
      },
      animation: {
        rise: 'rise 420ms cubic-bezier(0.22,1,0.36,1) both',
        appear: 'appear 240ms ease both',
        pop: 'pop 360ms cubic-bezier(0.22,1,0.36,1) both',
        ripple: 'ripple 700ms cubic-bezier(0.22,1,0.36,1) both',
        sway: 'sway 6s linear infinite',
        'sway-slow': 'sway 9s linear infinite',
        breathe: 'breathe 3.2s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};
