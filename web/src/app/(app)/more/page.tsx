import { ChevronRight, LogOut } from 'lucide-react';
import Link from 'next/link';
import { MORE_LINKS } from '@/components/navLinks';
import { PageHeader } from '@/components/kit';
import { signOut } from '../../login/actions';

export default function MorePage() {
  return (
    <div className="space-y-4">
      <PageHeader title="More" />
      <nav className="rows">
        {MORE_LINKS.map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} className="row text-lg font-medium">
            <span className="grid size-10 place-items-center rounded-lg bg-primary/8 text-primary"><Icon className="size-5" aria-hidden /></span>
            <span className="flex-1">{label}</span>
            <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
          </Link>
        ))}
      </nav>
      <form action={signOut}><button className="btn w-full"><LogOut aria-hidden />Log out</button></form>
    </div>
  );
}
