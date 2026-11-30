import Link from 'next/link';
import { getBusiness, signedAssetUrl } from '@/lib/queries';
import { SettingsForm } from './SettingsForm';

export default async function SettingsPage() {
  const business = await getBusiness();
  const [logoUrl, signatureUrl] = await Promise.all([signedAssetUrl(business?.logo_path), signedAssetUrl(business?.signature_path)]);
  return (
    <div className="max-w-3xl">
      <h1 className="page-title">Settings</h1>
      <SettingsForm initial={business} logoUrl={logoUrl} signatureUrl={signatureUrl} />
      <div className="mt-6 flex flex-wrap gap-3">
        <Link href="/settings/bin" className="btn">Recycle bin</Link>
      </div>
    </div>
  );
}
