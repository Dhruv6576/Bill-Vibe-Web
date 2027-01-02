'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { IDLE_MS } from '@/lib/lock';

/** Goes to the login page after 10 minutes without use; while in use, a refresh a minute keeps the login alive. The database enforces it either way. */
export function Idle() {
  const router = useRouter();
  useEffect(() => {
    let last = Date.now();
    let ping = last;
    const active = () => { if (Date.now() - last < IDLE_MS) last = Date.now(); };
    const check = () => {
      // Full page load on purpose: drops everything shown, such as backup codes.
      if (Date.now() - last >= IDLE_MS) window.location.replace('/login?reason=idle');
      else if (last > ping && Date.now() - ping > 60_000) { ping = Date.now(); router.refresh(); }
    };
    const events = ['pointerdown', 'pointermove', 'keydown', 'touchstart', 'wheel'] as const;
    events.forEach((e) => window.addEventListener(e, active, { passive: true }));
    document.addEventListener('visibilitychange', check);
    const timer = setInterval(check, 15_000);
    return () => { events.forEach((e) => window.removeEventListener(e, active)); document.removeEventListener('visibilitychange', check); clearInterval(timer); };
  }, [router]);
  return null;
}
