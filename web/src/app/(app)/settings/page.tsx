import Link from 'next/link';
import { getBusiness, signedAssetUrl } from '@/lib/queries';
import { MonthLock } from './MonthLock';
import { SettingsForm } from './SettingsForm';

export default async function SettingsPage() {
  const business = await getBusiness();
  const [logoUrl, signatureUrl] = await Promise.all([signedAssetUrl(business?.logo_path), signedAssetUrl(business?.signature_path)]);
  return (
    <div className="max-w-3xl">
      <h1 className="page-title">Settings</h1>
      <SettingsForm initial={business} logoUrl={logoUrl} signatureUrl={signatureUrl} />
      {business && <div className="mt-6"><MonthLock lockedUntil={business.locked_until} /></div>}
      <section className="card mt-6 space-y-3">
        <h2 className="text-lg font-bold">Safety</h2>
        <p className="text-slate-600">The database is also backed up automatically every night.</p>
        <div className="flex flex-wrap gap-3">
          <a href="/api/backup" className="btn">Download full backup (Excel)</a>
          <Link href="/settings/bin" className="btn">Recycle bin</Link>
        </div>
      </section>
    </div>
  );
}
