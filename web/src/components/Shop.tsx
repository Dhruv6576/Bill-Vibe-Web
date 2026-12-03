import { Seg } from '@/components/kit';
import type { Business } from '@/lib/types';

type ShopLite = Pick<Business, 'id' | 'name' | 'short_name'>;

export const shopLabel = (s: ShopLite | undefined) => (s ? s.short_name || s.name : '');

/** Shop 1 gold, shop 2 sky blue: the same colours everywhere. */
export const SHOP_TONE: Record<number, string> = {
  1: 'bg-gold/15 text-gold',
  2: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
};

/** Small coloured tag saying which shop a row belongs to. */
export function ShopTag({ shop, className = '' }: { shop: ShopLite | undefined; className?: string }) {
  if (!shop) return null;
  return <span className={`chip whitespace-nowrap ${SHOP_TONE[shop.id] ?? SHOP_TONE[1]} ${className}`}>{shopLabel(shop)}</span>;
}

/** ?shop=1|2 from the URL; anything else means all shops. */
export const safeShop = (v: string | undefined): number | undefined => (v === '1' || v === '2' ? Number(v) : undefined);

/** All / Shree Hari / H&D links. `href` builds the link for a shop (undefined = all). */
export function ShopFilter({ shops, current, href }: { shops: ShopLite[]; current: number | undefined; href: (shop: string | undefined) => string }) {
  return (
    <Seg items={[
      { href: href(undefined), label: 'All shops', active: current === undefined },
      ...shops.map((s) => ({ href: href(String(s.id)), label: shopLabel(s), active: current === s.id })),
    ]} />
  );
}
