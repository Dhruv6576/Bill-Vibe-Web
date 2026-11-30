import { redirect } from 'next/navigation';
import { getBusiness } from '@/lib/queries';

export default async function HomePage() {
  if (!(await getBusiness())) redirect('/settings');
  return <h1 className="page-title">Home</h1>;
}
