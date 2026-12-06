import { Archive, ChevronDown, Download, History } from 'lucide-react';
import Link from 'next/link';
import { PageHeader } from '@/components/kit';
import { getShops, signedAssetUrl } from '@/lib/queries';
import { ShopTag } from '@/components/Shop';
import { createServerSupabase } from '@/lib/supabase/server';
import { MonthLock } from './MonthLock';
import { PinLock } from './PinLock';
import { FingerprintSetup } from './FingerprintSetup';
import { SettingsForm } from './SettingsForm';
import { getT } from '@/lib/i18n/server';

export default async function SettingsPage() {
  const t = await getT();
  const shops = await getShops();
  const business = shops.find((s) => s.id === 1) ?? null;
  const supabase = await createServerSupabase();
  const [images, { data: hasPin }, { data: photoRows }, { data: keys }] = await Promise.all([
    Promise.all([1, 2].map(async (id) => {
      const s = shops.find((x) => x.id === id);
      return { logo: await signedAssetUrl(s?.logo_path), signature: await signedAssetUrl(s?.signature_path) };
    })),
    supabase.rpc('has_pin'),
    supabase.from('attachment').select('size_bytes').is('deleted_at', null),
    supabase.rpc('passkey_list'),
  ]);
  // Supabase free plan: 1 GB for files. Logo and signature are tiny, so proof photos are what count.
  const photos = (photoRows ?? []) as { size_bytes: number }[];
  const photoMb = photos.reduce((s, p) => s + p.size_bytes, 0) / 1024 / 1024;
  return (
    <div className="space-y-4">
      <PageHeader title={t('Settings')} />
      {[1, 2].map((id) => {
        const s = shops.find((x) => x.id === id) ?? null;
        return (
          <details key={id} open={id === 1} className="group space-y-4">
            <summary className="card flex cursor-pointer list-none items-center gap-3">
              <ShopTag shop={s ?? undefined} />
              <span className="min-w-0 flex-1 font-semibold">{s?.name ?? (id === 1 ? t('Main shop') : t('Second shop'))}</span>
              <span className="hidden text-sm text-muted-foreground sm:inline">{s?.gst_registered === false ? t('No GST') : t('GST')}, {s?.invoice_prefix}</span>
              <ChevronDown className="size-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
            </summary>
            <div className="mt-4"><SettingsForm shop={id} initial={s} logoUrl={images[id - 1].logo} signatureUrl={images[id - 1].signature} /></div>
          </details>
        );
      })}
      <PinLock hasPin={!!hasPin} />
      <FingerprintSetup phones={Array.isArray(keys) ? keys.length : 0} />
      {business && <MonthLock lockedUntil={business.locked_until} />}
      <section className="card space-y-3">
        <h2 className="section-title">{t('Safety')}</h2>
        <p className="text-muted-foreground">{t('Everything is saved on the server and backed up every night. Download a full copy any time.')}</p>
        <div className="space-y-1.5">
          <div className="flex justify-between text-sm"><span>{t('Proof photos: {n}', { n: photos.length })}</span><span className="num">{photoMb.toFixed(1)} MB / 1024 MB</span></div>
          <div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full bg-gold" style={{ width: `${Math.min(100, Math.max(photoMb / 10.24, photos.length ? 1 : 0))}%` }} /></div>
        </div>
        <div className="flex flex-wrap gap-3">
          <a href="/api/backup" className="btn"><Download aria-hidden />{t('Download full backup (Excel)')}</a>
          <Link href="/settings/bin" className="btn"><Archive aria-hidden />{t('Recycle bin')}</Link>
          <Link href="/audit" className="btn"><History aria-hidden />{t('Change history')}</Link>
        </div>
      </section>
    </div>
  );
}
