'use client';

import { LoaderCircle } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useActionState, useEffect } from 'react';
import { AppLogo } from '@/components/Brand';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { signIn } from './actions';
import { useT } from '@/components/I18n';

export default function LoginPage() {
  return <Suspense><Login /></Suspense>;
}

function Login() {
  const t = useT();
  const [error, action, pending] = useActionState(signIn, null);
  // Logged out: drop the page copies kept on this phone for offline use (entries waiting to upload stay).
  useEffect(() => { globalThis.caches?.delete('munim-pages-v1').catch(() => {}); }, []);
  const reason = useSearchParams().get('reason');
  const notice = reason === 'pin' ? t('Too many wrong PINs. Log in with your password.')
    : reason === 'link' ? t('That reset link has expired or was already used. Ask for a new one.')
    : reason === 'key' ? t('Munim was locked on every device. Log in again.') : null;
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-6 bg-muted p-6 md:p-10">
      <div className="flex w-full max-w-sm flex-col gap-6">
        <div className="self-center"><AppLogo /></div>
        <Card>
          <CardHeader className="text-center">
            <CardTitle className="text-xl">{t('Welcome back')}</CardTitle>
            <CardDescription>{t('Log in with the owner email and password')}</CardDescription>
          </CardHeader>
          <CardContent>
            <form action={action} className="grid gap-5">
              <div className="grid gap-2">
                <Label htmlFor="email">{t('Email')}</Label>
                <Input id="email" name="email" type="email" autoComplete="email" required className="h-10" />
              </div>
              <div className="grid gap-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="password">{t('Password')}</Label>
                  <Link href="/login/forgot" className="text-sm text-muted-foreground underline-offset-4 hover:underline">{t('Forgot password?')}</Link>
                </div>
                <Input id="password" name="password" type="password" autoComplete="current-password" required className="h-10" />
              </div>
              {notice && !error && <p role="status" className="rounded-md bg-warn-soft px-3 py-2 text-sm text-warn">{notice}</p>}
              {error && <p role="alert" className="rounded-md bg-pay-soft px-3 py-2 text-sm text-pay">{t(error)}</p>}
              <Button type="submit" size="lg" className="w-full" disabled={pending}>
                {pending && <LoaderCircle className="animate-spin" aria-hidden />}
                {pending ? t('Logging in…') : t('Log in')}
              </Button>
            </form>
          </CardContent>
        </Card>
        <p className="text-center text-xs text-balance text-muted-foreground">{t('Every entry is saved on the server and backed up every night.')}</p>
      </div>
    </main>
  );
}
