'use client';

import { LoaderCircle } from 'lucide-react';
import Link from 'next/link';
import { useActionState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { sendReset } from '../actions';
import { AuthCard } from '../AuthCard';

export default function ForgotPage() {
  const [result, action, pending] = useActionState(sendReset, null);
  if (result === 'sent') {
    return (
      <AuthCard title="Check your email" sub="If that email has an account, a link to set a new password is on its way.">
        <div className="grid gap-3 text-sm text-muted-foreground">
          <p>Open the email on this device and tap the link. It works once and expires in one hour. Check Spam if you do not see it.</p>
          <Link href="/login" className="font-medium text-foreground underline">Back to log in</Link>
        </div>
      </AuthCard>
    );
  }
  return (
    <AuthCard title="Forgot password" sub="We will email you a link to set a new one">
      <form action={action} className="grid gap-5">
        <div className="grid gap-2">
          <Label htmlFor="email">Email</Label>
          <Input id="email" name="email" type="email" autoComplete="email" required className="h-10" />
        </div>
        {result && <p role="alert" className="rounded-md bg-pay-soft px-3 py-2 text-sm text-pay">{result}</p>}
        <Button type="submit" size="lg" className="w-full" disabled={pending}>
          {pending && <LoaderCircle className="animate-spin" aria-hidden />}
          {pending ? 'Sending…' : 'Send reset link'}
        </Button>
        <Link href="/login" className="text-center text-sm text-muted-foreground underline">Back to log in</Link>
      </form>
    </AuthCard>
  );
}
