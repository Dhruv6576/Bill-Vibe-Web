import { Archive, ChevronDown, History } from 'lucide-react';
import Link from 'next/link';
import { PageHeader } from '@/components/kit';
import { shopMode } from '@/lib/appKey';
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
  const [shops, mode] = await Promise.all([getShops(), shopMode()]);
  const business = shops.find((s) => s.id === 1) ?? null;
  const supabase = await createServerSupabase();
  const [images, { data: hasPin }, { data: keys }] = await Promise.all([
    Promise.all([1, 2].map(async (id) => {
      const s = shops.find((x) => x.id === id);
      return { logo: await signedAssetUrl(s?.logo_path), signature: await signedAssetUrl(s?.signature_path) };
    })),
    supabase.rpc('has_pin'),
    supabase.rpc('passkey_list'),
  ]);
  return (
    <div className="space-y-4">
      <PageHeader title={t('Settings')} />
      {(mode === 'one' ? [1] : [1, 2]).map((id) => {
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
        <div className="flex flex-wrap gap-3">
          <Link href="/settings/bin" className="btn"><Archive aria-hidden />{t('Recycle bin')}</Link>
          <Link href="/audit" className="btn"><History aria-hidden />{t('Change history')}</Link>
        </div>
      </section>
    </div>
  );
}
