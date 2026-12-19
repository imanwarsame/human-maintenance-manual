import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { Icon, type IconName } from '../ui/icons.tsx';
import { UndoProvider } from '../ui/UndoToast.tsx';
import { LogProvider, useLog, type LogKind } from './LogSheets.tsx';
import { isDemoMode, setDemoMode } from '../demo/mode.ts';
import { tick } from '../lib/haptics.ts';
import { directionBetween, setNavDirection } from '../lib/nav.ts';

const TABS: { to: string; label: string; icon: IconName }[] = [
  { to: '/', label: 'Today', icon: 'today' },
  { to: '/plan', label: 'Plan', icon: 'plan' },
  { to: '/trends', label: 'Trends', icon: 'trends' },
];

function DemoRibbon() {
  if (!isDemoMode()) return null;
  return (
    <div className="sticky top-0 z-40 pt-[env(safe-area-inset-top)] bg-ink text-sky">
      <div className="mx-auto flex h-9 max-w-lg items-center justify-between px-5 text-xs">
        <p>
          <span className="font-semibold">Demo data.</span> <span className="opacity-70">Nothing here is real.</span>
        </p>
        <button
          className="font-semibold text-sun"
          onClick={() => {
            setDemoMode(false);
            window.location.reload();
          }}
        >
          Exit demo
        </button>
      </div>
    </div>
  );
}

const BLOOM: { kind: LogKind; label: string; icon: IconName; hue: string; angle: number }[] = [
  { kind: 'water', label: 'Water', icon: 'water', hue: 'bg-water', angle: -150 },
  { kind: 'meal', label: 'Meal', icon: 'meal', hue: 'bg-fuel', angle: -90 },
  { kind: 'weight', label: 'Weight', icon: 'weight', hue: 'bg-rest', angle: -30 },
];

// The + in the dock. Tap and three petals fan out above it; tap one to log.
function LogBloom() {
  const [open, setOpen] = useState(false);
  const { open: openLog } = useLog();
  const loc = useLocation();
  useEffect(() => {
    setOpen(false);
  }, [loc.pathname]);

  return (
    <>
      {/* Portalled: the dock's backdrop blur would otherwise trap a fixed child inside it. */}
      {createPortal(
        <div
          className={`fixed inset-0 z-30 bg-[rgb(var(--shade)/0.25)] backdrop-blur-[3px] transition-opacity duration-300 ${
            open ? 'opacity-100' : 'pointer-events-none opacity-0'
          }`}
          onClick={() => setOpen(false)}
        />,
        document.body,
      )}
      <div className="relative z-40">
        {BLOOM.map((b, i) => {
          const r = 96;
          const x = Math.cos((b.angle * Math.PI) / 180) * r;
          const y = Math.sin((b.angle * Math.PI) / 180) * r;
          return (
            <button
              key={b.kind}
              tabIndex={open ? 0 : -1}
              aria-hidden={!open}
              onClick={() => {
                tick(10);
                setOpen(false);
                openLog(b.kind);
              }}
              className="absolute left-1/2 top-1/2 flex flex-col items-center gap-1.5"
              style={{
                transform: open
                  ? `translate(calc(-50% + ${x}px), calc(-50% + ${y}px)) scale(1)`
                  : 'translate(-50%, -50%) scale(0.3)',
                opacity: open ? 1 : 0,
                transition: `transform 480ms cubic-bezier(0.22,1.4,0.36,1) ${open ? i * 45 : 0}ms, opacity 200ms ease ${open ? i * 45 : 0}ms`,
                pointerEvents: open ? 'auto' : 'none',
              }}
            >
              <span className={`press grid h-14 w-14 place-items-center rounded-full ${b.hue} text-white shadow-float`}>
                <Icon name={b.icon} className="h-6 w-6" strokeWidth={2} />
              </span>
              <span className="rounded-full bg-cloud px-2 py-0.5 text-xs font-semibold shadow-lift">{b.label}</span>
            </button>
          );
        })}
        <button
          onClick={() => {
            tick(10);
            setOpen((o) => !o);
          }}
          aria-expanded={open}
          aria-label={open ? 'Close log menu' : 'Log something'}
          className="press relative grid h-14 w-14 place-items-center rounded-full bg-sun text-on-sun shadow-float"
        >
          <span className="transition-transform duration-300 ease-settle" style={{ transform: open ? 'rotate(135deg)' : 'none' }}>
            <Icon name="plus" className="h-7 w-7" strokeWidth={2.25} />
          </span>
        </button>
      </div>
    </>
  );
}

// A floating dock: the current place gets a pill with its name, the others
// are just their marks. The pill is one shape that slides between tabs (it
// follows the labels as they open and close), and the icon that receives it
// lands with a little spring. The + sits in the middle.
function Dock() {
  const loc = useLocation();
  const links = useRef<Record<string, HTMLAnchorElement | null>>({});
  const [pill, setPill] = useState<{ x: number; w: number } | null>(null);
  const active = TABS.find((t) => (t.to === '/' ? loc.pathname === '/' : loc.pathname.startsWith(t.to)))?.to ?? null;

  useLayoutEffect(() => {
    // Track the active tab for the length of the label animation, so the pill
    // glides with the layout rather than jumping to where it will end up.
    let raf = 0;
    const until = performance.now() + 420;
    const measure = () => {
      const el = active ? links.current[active] : null;
      setPill((prev) => {
        const next = el ? { x: el.offsetLeft, w: el.offsetWidth } : prev;
        return next && prev && next.x === prev.x && next.w === prev.w ? prev : next;
      });
      if (performance.now() < until) raf = requestAnimationFrame(measure);
    };
    measure();
    return () => cancelAnimationFrame(raf);
  }, [active]);

  const tab = (t: (typeof TABS)[number]) => (
    <NavLink
      key={t.to}
      to={t.to}
      end={t.to === '/'}
      viewTransition
      ref={(el) => {
        links.current[t.to] = el;
      }}
      onClick={() => {
        tick(6);
        setNavDirection(directionBetween(loc.pathname, t.to));
      }}
      className={({ isActive }) =>
        `press relative z-10 flex h-12 items-center justify-center gap-2 rounded-full px-4 transition-colors duration-300 ${
          isActive ? 'text-sky' : 'text-ink-faint hover:text-ink'
        }`
      }
    >
      {({ isActive }) => (
        <>
          <span key={String(isActive)} className={isActive ? 'animate-nudge' : ''}>
            <Icon name={t.icon} className="h-[22px] w-[22px]" strokeWidth={isActive ? 2 : 1.75} />
          </span>
          <span
            className="overflow-hidden whitespace-nowrap text-sm font-semibold transition-all duration-300 ease-settle"
            style={{ maxWidth: isActive ? 72 : 0, opacity: isActive ? 1 : 0 }}
          >
            {t.label}
          </span>
          {!isActive && <span className="sr-only">{t.label}</span>}
        </>
      )}
    </NavLink>
  );
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 flex justify-center px-4 pointer-events-none"
      style={{ paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom))' }}
      aria-label="Main"
    >
      <div className="relative pointer-events-auto flex items-center gap-1 rounded-full bg-cloud/90 p-1.5 shadow-float backdrop-blur-xl border hairline">
        {pill && (
          <span
            aria-hidden="true"
            className="absolute top-1.5 bottom-1.5 left-0 rounded-full bg-ink"
            style={{
              width: pill.w,
              transform: `translateX(${pill.x}px)`,
              opacity: active ? 1 : 0,
              transition:
                'transform 460ms cubic-bezier(0.34,1.36,0.5,1), width 460ms cubic-bezier(0.34,1.36,0.5,1), opacity 240ms ease',
            }}
          />
        )}
        {tab(TABS[0])}
        {tab(TABS[1])}
        <div className="mx-1">
          <LogBloom />
        </div>
        {tab(TABS[2])}
      </div>
    </nav>
  );
}

export default function Shell() {
  const loc = useLocation();
  // Layout effect, so the new page is already at the top when the page
  // transition takes its picture.
  useLayoutEffect(() => {
    window.scrollTo({ top: 0 });
  }, [loc.pathname]);
  const demo = isDemoMode();
  return (
    <UndoProvider>
      <LogProvider>
        <DemoRibbon />
        <main
          className="mx-auto max-w-lg px-5 pl-[max(1.25rem,env(safe-area-inset-left))] pr-[max(1.25rem,env(safe-area-inset-right))]"
          style={{
            paddingTop: demo ? '1.25rem' : 'calc(1.25rem + env(safe-area-inset-top))',
            paddingBottom: 'calc(var(--dock-h) + 2rem)',
          }}
        >
          <Outlet />
        </main>
        <Dock />
      </LogProvider>
    </UndoProvider>
  );
}

/** The small round "you" button at the top right of each page, leading to Me. */
export function MeButton() {
  return (
    <NavLink
      to="/me"
      viewTransition
      onClick={() => {
        tick(6);
        setNavDirection('up');
      }}
      aria-label="Me: settings and sources"
      className="press grid h-11 w-11 place-items-center rounded-full bg-cloud shadow-lift border hairline"
    >
      <span className="relative block h-5 w-5">
        <span className="absolute left-1/2 top-0 h-2.5 w-2.5 -translate-x-1/2 rounded-full bg-ink-soft" />
        <span className="absolute bottom-0 left-0 right-0 h-2 rounded-t-full bg-ink-soft" />
      </span>
    </NavLink>
  );
}

export function PageHeader({ eyebrow, title, right }: { eyebrow?: string; title: string; right?: React.ReactNode }) {
  return (
    <header className="mb-6 flex items-end justify-between gap-4">
      <div className="min-w-0">
        {eyebrow && <p className="eyebrow mb-1">{eyebrow}</p>}
        <h1 className="text-[2rem] font-semibold leading-[1.05]">{title}</h1>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {right}
        <MeButton />
      </div>
    </header>
  );
}
