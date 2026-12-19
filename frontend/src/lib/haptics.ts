// A short tick on devices that support it (Android Chrome). iOS ignores it.
export function tick(ms = 8): void {
  try {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate(ms);
  } catch {
    // no-op
  }
}
