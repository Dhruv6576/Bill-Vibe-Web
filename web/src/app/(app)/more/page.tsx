import Link from 'next/link';
import { MORE_LINKS } from '@/components/Nav';
import { signOut } from '../../login/actions';

export default function MorePage() {
  return (
    <div className="space-y-3">
      <h1 className="page-title">More</h1>
      {MORE_LINKS.map((l) => (
        <Link key={l.href} href={l.href} className="card block text-lg font-semibold">{l.label}</Link>
      ))}
      <form action={signOut}><button className="btn w-full">Log out</button></form>
    </div>
  );
}
