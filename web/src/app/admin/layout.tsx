import type { Metadata } from 'next';
import { Toaster } from '@/components/ui/sonner';

export const metadata: Metadata = { title: 'Munim Admin', description: 'App lock and backups', robots: { index: false, follow: false }, manifest: null };

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <>{children}<Toaster /></>;
}
