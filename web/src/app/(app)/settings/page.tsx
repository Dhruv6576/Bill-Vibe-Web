import { Archive, Download } from 'lucide-react';
import Link from 'next/link';
import { PageHeader } from '@/components/kit';
import { getBusiness, signedAssetUrl } from '@/lib/queries';
import { MonthLock } from './MonthLock';
import { SettingsForm } from './SettingsForm';

export default async function SettingsPage() {
  const business = await getBusiness();
  const [logoUrl, signatureUrl] = await Promise.all([signedAssetUrl(business?.logo_path), signedAssetUrl(business?.signature_path)]);
  return (
    <div className="space-y-6">
      <PageHeader title="Settings" />
      <SettingsForm initial={business} logoUrl={logoUrl} signatureUrl={signatureUrl} />
      {business && <MonthLock lockedUntil={business.locked_until} />}
      <section className="card space-y-3">
        <h2 className="section-title">Safety</h2>
        <p className="text-muted-foreground">Everything is saved on the server and backed up every night. Download a full copy any time.</p>
        <div className="flex flex-wrap gap-3">
          <a href="/api/backup" className="btn"><Download aria-hidden />Download full backup (Excel)</a>
          <Link href="/settings/bin" className="btn"><Archive aria-hidden />Recycle bin</Link>
        </div>
      </section>
    </div>
  );
}
