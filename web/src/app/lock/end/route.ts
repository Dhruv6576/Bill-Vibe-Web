import { type NextRequest, NextResponse } from 'next/server';
import { keyGate } from '@/lib/appKey';
import { LOCK_COOKIE } from '@/lib/lock';
import { createServerSupabase } from '@/lib/supabase/server';

/** "Lock everything" ended this device's login (app key): log out here only, then ask for the password. */
export async function GET(request: NextRequest) {
  const supabase = await createServerSupabase();
  const gate = await keyGate(supabase);
  // Still approved, or the server cannot say: nothing to end.
  if (!gate || gate.approved) return NextResponse.redirect(new URL('/lock', request.url));
  await supabase.auth.signOut({ scope: 'local' });
  const res = NextResponse.redirect(new URL('/login?reason=key', request.url));
  res.cookies.delete(LOCK_COOKIE);
  res.headers.set('Cache-Control', 'no-store');
  return res;
}
