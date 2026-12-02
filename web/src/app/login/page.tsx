'use client';

import { LoaderCircle, Zap } from 'lucide-react';
import { useActionState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { signIn } from './actions';

export default function LoginPage() {
  const [error, action, pending] = useActionState(signIn, null);
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-6 bg-muted p-6 md:p-10">
      <div className="flex w-full max-w-sm flex-col gap-6">
        <div className="flex items-center gap-2 self-center font-medium">
          <span className="grid size-7 place-items-center rounded-md bg-primary text-primary-foreground"><Zap className="size-4" aria-hidden /></span>
          BillVibe
        </div>
        <Card>
          <CardHeader className="text-center">
            <CardTitle className="text-xl">Welcome back</CardTitle>
            <CardDescription>Log in with the owner email and password</CardDescription>
          </CardHeader>
          <CardContent>
            <form action={action} className="grid gap-5">
              <div className="grid gap-2">
                <Label htmlFor="email">Email</Label>
                <Input id="email" name="email" type="email" autoComplete="email" required className="h-10" />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="password">Password</Label>
                <Input id="password" name="password" type="password" autoComplete="current-password" required className="h-10" />
              </div>
              {error && <p role="alert" className="rounded-md bg-pay-soft px-3 py-2 text-sm text-pay">{error}</p>}
              <Button type="submit" size="lg" className="w-full" disabled={pending}>
                {pending && <LoaderCircle className="animate-spin" aria-hidden />}
                {pending ? 'Logging in…' : 'Log in'}
              </Button>
            </form>
          </CardContent>
        </Card>
        <p className="text-center text-xs text-balance text-muted-foreground">Every entry is saved on the server and backed up every night.</p>
      </div>
    </main>
  );
}
