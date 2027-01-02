'use client';

import { LoaderCircle } from 'lucide-react';
import { useActionState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { setNewPassword } from '../actions';
import { AuthCard } from '../AuthCard';
import { useT } from '@/components/I18n';

export default function ResetPage() {
  const t = useT();
  const [error, action, pending] = useActionState(setNewPassword, null);
  return (
    <AuthCard title={t('Set a new password')} sub={t('At least 8 characters')}>
      <form action={action} className="grid gap-5">
        <div className="grid gap-2">
          <Label htmlFor="password">{t('New password')}</Label>
          <Input id="password" name="password" type="password" autoComplete="new-password" minLength={8} required className="h-10" />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="confirm">{t('Type it again')}</Label>
          <Input id="confirm" name="confirm" type="password" autoComplete="new-password" minLength={8} required className="h-10" />
        </div>
        {error && <p role="alert" className="rounded-md bg-pay-soft px-3 py-2 text-sm text-pay">{t(error)}</p>}
        <Button type="submit" size="lg" className="w-full" disabled={pending}>
          {pending && <LoaderCircle className="animate-spin" aria-hidden />}
          {pending ? t('Saving…') : t('Save and log in')}
        </Button>
      </form>
    </AuthCard>
  );
}
