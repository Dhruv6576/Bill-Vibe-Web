import { Seg } from '@/components/kit';
import { shopLabel } from '@/components/Shop';
import { getT } from '@/lib/i18n/server';
import type { Business } from '@/lib/types';

/** All / Shree Hari / H&D links (server only). `href` builds the link for a shop (undefined = all). */
export async function ShopFilter({ shops, current, href }: {
  shops: Pick<Business, 'id' | 'name' | 'short_name'>[]; current: number | undefined; href: (shop: string | undefined) => string;
}) {
  const t = await getT();
  if (shops.length < 2) return null;
  return (
    <Seg items={[
      { href: href(undefined), label: t('All shops'), active: current === undefined },
      ...shops.map((s) => ({ href: href(String(s.id)), label: shopLabel(s), active: current === s.id })),
    ]} />
  );
}
