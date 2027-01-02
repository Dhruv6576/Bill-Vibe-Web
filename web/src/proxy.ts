import { createServerClient } from '@supabase/ssr';
import { type NextRequest, NextResponse } from 'next/server';
import { LOCK_COOKIE, lockCookieOptions, lockTokenFresh, makeLockToken } from './lib/lock';
import { supabaseEnv } from './lib/supabase/server';

// getClaims verifies the JWT locally (asymmetric signing keys), so no Auth round trip per request.
// 1. Refreshes the Supabase session cookie and sends logged-out visitors to /login.
// 2. Idle lock: after 10 minutes without a request, pages go to /lock (PIN) and APIs answer 401.
// Real authorisation is RLS in the database; this is only the gate.
export async function proxy(request: NextRequest) {
  // The admin site is a second deployment of this code with MUNIM_SITE=admin, at its own address. It serves only
  // src/app/admin; the shop site answers 404 there. Real authorisation is in the database (0032_admin.sql).
  const admin = process.env.MUNIM_SITE === 'admin';
  const page = request.nextUrl.pathname;
  if (admin ? !['/', '/login', '/backup'].includes(page) : /^\/admin(\/|$)/.test(page)) return new NextResponse('Not found', { status: 404 });
  // Keep-awake ping (.github/workflows/keep-warm.yml): let it reach the page so that page's server function
  // wakes up. It has no login, so the page sends it to /login and the database rules show it nothing.
  if (!admin && request.method === 'HEAD' && request.headers.get('x-munim-warm') === '1' && !request.nextUrl.pathname.startsWith('/api/')) {
    return NextResponse.next();
  }
  const next = () => admin ? NextResponse.rewrite(new URL(`/admin${page === '/' ? '' : page}${request.nextUrl.search}`, request.url), { request }) : NextResponse.next({ request });
  let response = next();
  const { url, key } = supabaseEnv();
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = next();
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  const path = request.nextUrl.pathname;
  const { data } = await supabase.auth.getClaims();
  const sub = data?.claims?.sub;
  if (!sub) {
    return path.startsWith('/login') ? response : NextResponse.redirect(new URL('/login', request.url));
  }
  if (admin || path.startsWith('/login') || path.startsWith('/lock')) return response;

  if (!(await lockTokenFresh(request.cookies.get(LOCK_COOKIE)?.value, sub))) {
    if (path.startsWith('/api/')) return NextResponse.json({ error: 'locked' }, { status: 401 });
    const to = new URL('/lock', request.url);
    to.searchParams.set('next', path + request.nextUrl.search);
    return NextResponse.redirect(to);
  }
  // Sliding window: every request counts as activity.
  response.cookies.set(LOCK_COOKIE, await makeLockToken(sub), lockCookieOptions);
  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|privacy.html|sw.js|manifest.webmanifest|app-icon).*)'],
};
