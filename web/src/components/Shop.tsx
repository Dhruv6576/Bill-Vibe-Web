import type { Business } from '@/lib/types';

type ShopLite = Pick<Business, 'id' | 'name' | 'short_name'>;

export const shopLabel = (s: ShopLite | undefined) => (s ? s.short_name || s.name : '');

/** Shop 1 gold, shop 2 sky blue: the same colours everywhere. */
export const SHOP_TONE: Record<number, string> = {
  1: 'bg-gold/15 text-gold',
  2: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
};

/** Small coloured tag saying which shop a row belongs to. Hidden by globals.css while only shop 1 is open (app key). */
export function ShopTag({ shop, className = '' }: { shop: ShopLite | undefined; className?: string }) {
  if (!shop) return null;
  return <span className={`shop-tag chip whitespace-nowrap ${SHOP_TONE[shop.id] ?? SHOP_TONE[1]} ${className}`}>{shopLabel(shop)}</span>;
}

/** ?shop=1|2 from the URL; anything else means all shops. */
export const safeShop = (v: string | undefined): number | undefined => (v === '1' || v === '2' ? Number(v) : undefined);
