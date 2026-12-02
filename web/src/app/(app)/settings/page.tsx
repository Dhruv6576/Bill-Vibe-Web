import { Archive, Download, History } from 'lucide-react';
import Link from 'next/link';
import { PageHeader } from '@/components/kit';
import { getBusiness, signedAssetUrl } from '@/lib/queries';
import { createServerSupabase } from '@/lib/supabase/server';
import { MonthLock } from './MonthLock';
import { PinLock } from './PinLock';
import { SettingsForm } from './SettingsForm';

export default async function SettingsPage() {
  const business = await getBusiness();
  const supabase = await createServerSupabase();
  const [logoUrl, signatureUrl, { data: hasPin }] = await Promise.all([
    signedAssetUrl(business?.logo_path), signedAssetUrl(business?.signature_path), supabase.rpc('has_pin'),
  ]);
  return (
    <div className="space-y-4">
      <PageHeader title="Settings" />
      <SettingsForm initial={business} logoUrl={logoUrl} signatureUrl={signatureUrl} />
      <PinLock hasPin={!!hasPin} />
      {business && <MonthLock lockedUntil={business.locked_until} />}
      <section className="card space-y-3">
        <h2 className="section-title">Safety</h2>
        <p className="text-muted-foreground">Everything is saved on the server and backed up every night. Download a full copy any time.</p>
        <div className="flex flex-wrap gap-3">
          <a href="/api/backup" className="btn"><Download aria-hidden />Download full backup (Excel)</a>
          <Link href="/settings/bin" className="btn"><Archive aria-hidden />Recycle bin</Link>
          <Link href="/audit" className="btn"><History aria-hidden />Change history</Link>
        </div>
      </section>
    </div>
  );
}
