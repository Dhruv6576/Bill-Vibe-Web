'use client';

import { LoaderCircle } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { Suspense, useActionState } from 'react';
import { AuthCard } from '@/app/login/AuthCard';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { adminSignIn } from '../actions';

export default function AdminLoginPage() {
  return <Suspense><Login /></Suspense>;
}

function Login() {
  const [error, action, pending] = useActionState(adminSignIn, null);
  const idle = useSearchParams().get('reason') === 'idle';
  return (
    <AuthCard title="Admin" sub="App lock and backups">
      <form action={action} className="grid gap-5">
        <div className="grid gap-2">
          <Label htmlFor="email">Email</Label>
          <Input id="email" name="email" type="email" autoComplete="email" required className="h-10" />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="password">Password</Label>
          <Input id="password" name="password" type="password" autoComplete="current-password" required className="h-10" />
        </div>
        {idle && !error && <p role="status" className="rounded-md bg-warn-soft px-3 py-2 text-sm text-warn">Closed after 10 minutes without use. Log in again.</p>}
        {error && <p role="alert" className="rounded-md bg-pay-soft px-3 py-2 text-sm text-pay">{error}</p>}
        <Button type="submit" size="lg" className="w-full" disabled={pending}>
          {pending && <LoaderCircle className="animate-spin" aria-hidden />}{pending ? 'Logging in…' : 'Log in'}
        </Button>
      </form>
    </AuthCard>
  );
}
