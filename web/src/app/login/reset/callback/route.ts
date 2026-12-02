import { type NextRequest, NextResponse } from 'next/server';
import { lockCookieOptions, makeLockToken } from '@/lib/lock';
import { createServerSupabase } from '@/lib/supabase/server';

const RESET_COOKIE = 'munim_reset'; // read by setNewPassword in ../../actions.ts

// The reset email lands here with a one-time code; trading it for a session lets the owner set a new password.
// The signed munim_reset cookie proves the session came from the email link, so a locked session cannot use /login/reset.
export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get('code');
  const supabase = await createServerSupabase();
  const { data, error } = code ? await supabase.auth.exchangeCodeForSession(code) : { data: null, error: true };
  if (error || !data?.user) return NextResponse.redirect(new URL('/login?reason=link', request.url));
  const res = NextResponse.redirect(new URL('/login/reset', request.url));
  res.cookies.set(RESET_COOKIE, await makeLockToken(data.user.id), { ...lockCookieOptions, maxAge: 15 * 60 });
  return res;
}
