'use client';

import { LoaderCircle } from 'lucide-react';
import { useActionState } from 'react';
import { useT } from '@/components/I18n';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { openWithBackupCode } from '../actions';
import { AuthCard } from '../AuthCard';

export default function BackupCodePage() {
  const t = useT();
  const [result, action, pending] = useActionState(openWithBackupCode, null);
  if (result === 'ok') {
    return (
      <AuthCard title={t('Code accepted')} sub={t('Now unlock with your PIN or password within 3 minutes. This code cannot be used again.')}>
        {/* Locks first, as the code counts at the next unlock. Full page load: PIN or login page, whichever this device needs. */}
        <Button asChild size="lg" className="w-full"><a href="/lock/now">{t('Continue')}</a></Button>
      </AuthCard>
    );
  }
  return (
    <AuthCard title={t('Backup code')} sub={t('Type one code from your printed list.')}>
      <form action={action} className="grid gap-5">
        <div className="grid gap-2">
          <Label htmlFor="code">{t('Backup code')}</Label>
          <Input id="code" name="code" required autoFocus autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={20} className="h-11 text-center font-mono text-lg tracking-widest uppercase" />
        </div>
        {result && <p role="alert" className="rounded-md bg-pay-soft px-3 py-2 text-sm text-pay">{t(result)}</p>}
        <Button type="submit" size="lg" className="w-full" disabled={pending}>
          {pending && <LoaderCircle className="animate-spin" aria-hidden />}{t('Use this code')}
        </Button>
      </form>
    </AuthCard>
  );
}
