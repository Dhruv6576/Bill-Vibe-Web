import { ChevronRight, LogOut } from 'lucide-react';
import Link from 'next/link';
import { MORE_LINKS } from '@/components/navLinks';
import { PageHeader } from '@/components/kit';
import { getT } from '@/lib/i18n/server';
import { signOut } from '../../login/actions';

export default async function MorePage() {
  const t = await getT();
  return (
    <div className="space-y-4">
      <PageHeader title={t('More')} />
      <nav className="rows">
        {MORE_LINKS.map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} prefetch className="row text-lg font-medium">
            <span className="grid size-10 place-items-center rounded-lg bg-primary/8 text-primary"><Icon className="size-5" aria-hidden /></span>
            <span className="flex-1">{t(label)}</span>
            <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
          </Link>
        ))}
      </nav>
      <form action={signOut}><button className="btn w-full"><LogOut aria-hidden />{t('Log out')}</button></form>
    </div>
  );
}
