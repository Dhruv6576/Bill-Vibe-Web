'use client';

import { useEffect } from 'react';
import { IDLE_MS } from '@/lib/lock';

const PING_EVERY = 60 * 1000;

/** Shows the lock. path: '/lock' when the idle time is over, '/lock/now' to also end it on the server. */
export function lockScreen(path: '/lock' | '/lock/now') {
  // No internet (or showing the copy saved on the phone): the server lock page cannot load, so lock on the spot.
  if (!navigator.onLine || (window as { __munimCopy?: number }).__munimCopy) {
    window.dispatchEvent(new Event('munim-offline-lock'));
    return;
  }
  // Full page load on purpose: drops every bit of on-screen data and client cache.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.href = `${path}?next=${encodeURIComponent(location.pathname + location.search)}`;
}

/**
 * Locks the screen after 10 minutes without mouse, keyboard or touch.
 * While the owner is active (even just typing a long invoice) it pings the server once a minute,
 * which keeps the server-side idle cookie fresh. The server enforces the lock either way.
 */
export function IdleLock() {
  useEffect(() => {
    let last = Date.now();
    let lastPing = Date.now();
    const lock = () => {
      last = Date.now();
      lockScreen('/lock');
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
