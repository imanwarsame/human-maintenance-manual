// Which way a navigation feels: along the dock (forward/back), or up into Me
// and back down. The view-transition CSS in index.css reads html[data-nav].

function rank(path: string): number {
  if (path.startsWith('/trends')) return 2;
  if (path.startsWith('/plan')) return 1;
  return 0;
}

export type NavDirection = 'forward' | 'back' | 'up' | 'down';

export function directionBetween(from: string, to: string): NavDirection {
  const fromMe = from.startsWith('/me');
  const toMe = to.startsWith('/me');
  if (toMe && !fromMe) return 'up';
  if (fromMe && !toMe) return 'down';
  return rank(to) >= rank(from) ? 'forward' : 'back';
}

export function setNavDirection(dir: NavDirection) {
  document.documentElement.dataset.nav = dir;
}

type VT = { startViewTransition?: (cb: () => Promise<void> | void) => unknown };

/**
 * History back with the same page transition the dock uses. Popstate is
 * asynchronous, so the transition waits for the router to land (two frames
 * after popstate, or 350 ms at most) before it takes the "after" picture.
 */
export function goBackWithTransition(back: () => void, dir: NavDirection) {
  const doc = document as unknown as VT;
  setNavDirection(dir);
  if (!doc.startViewTransition || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    back();
    return;
  }
  doc.startViewTransition(
    () =>
      new Promise<void>((resolve) => {
        const done = () => requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
        window.addEventListener('popstate', done, { once: true });
        setTimeout(resolve, 350);
        back();
      }),
  );
}
