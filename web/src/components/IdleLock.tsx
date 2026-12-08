'use client';

import { useEffect } from 'react';

const IDLE_MS = 15 * 60 * 1000; // same as src/lib/lock.ts
const PING_EVERY = 60 * 1000;

/**
 * Locks the screen after 15 minutes without mouse, keyboard or touch.
 * While the owner is active (even just typing a long invoice) it pings the server once a minute,
 * which keeps the server-side idle cookie fresh. The server enforces the lock either way.
 */
export function IdleLock() {
  useEffect(() => {
    let last = Date.now();
    let lastPing = Date.now();
    const lock = () => {
      // No internet (or showing the copy saved on the phone): the server lock page cannot load, so lock on the spot.
      if (!navigator.onLine || (window as { __munimCopy?: number }).__munimCopy) {
        last = Date.now();
        window.dispatchEvent(new Event('munim-offline-lock'));
        return;
      }
      // Full page load on purpose: drops every bit of on-screen data and client cache.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.href = `/lock?next=${encodeURIComponent(location.pathname + location.search)}`;
    };
    const active = () => {
      const now = Date.now();
      if (now - last >= IDLE_MS) return lock();
      last = now;
      if (now - lastPing > PING_EVERY) {
        lastPing = now;
        fetch('/api/alive', { method: 'POST' }).then((r) => { if (r.status === 401) lock(); }).catch(() => {});
      }
    };
    const check = () => { if (Date.now() - last >= IDLE_MS) lock(); };
    const events = ['pointerdown', 'pointermove', 'keydown', 'touchstart', 'wheel'] as const;
    events.forEach((e) => window.addEventListener(e, active, { passive: true }));
    document.addEventListener('visibilitychange', check);
    window.addEventListener('pageshow', check);
    const timer = setInterval(check, 15_000);
    return () => {
      events.forEach((e) => window.removeEventListener(e, active));
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('pageshow', check);
      clearInterval(timer);
    };
  }, []);
  return null;
}
