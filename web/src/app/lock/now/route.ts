import { type NextRequest, NextResponse } from 'next/server';
import { LOCK_COOKIE, safeNext } from '@/lib/lock';

/** "Lock now" button: ends the unlocked time on the server, then shows the lock page. */
export function GET(request: NextRequest) {
  const to = new URL('/lock', request.url);
  to.searchParams.set('next', safeNext(request.nextUrl.searchParams.get('next')));
  const res = NextResponse.redirect(to);
  res.cookies.delete(LOCK_COOKIE);
  res.headers.set('Cache-Control', 'no-store');
  return res;
}
