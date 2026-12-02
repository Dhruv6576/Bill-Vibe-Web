import type { Metadata, Viewport } from 'next';
import { Inter, Parisienne } from 'next/font/google';
import { cookies } from 'next/headers';
import { TooltipProvider } from '@/components/ui/tooltip';
import './globals.css';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap' });
const script = Parisienne({ subsets: ['latin'], weight: '400', variable: '--font-script', display: 'swap' });

export const metadata: Metadata = {
  title: 'BillVibe',
  description: 'Billing, stock and accounts',
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#0B0B0A', viewportFit: 'cover' };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Dark unless the owner switched to light (cookie set by ThemeToggle).
  const light = (await cookies()).get('theme')?.value === 'light';
  return (
    <html lang="en-IN" className={`${inter.variable} ${script.variable} ${light ? '' : 'dark'}`}>
      <body className="font-sans">
        <TooltipProvider>{children}</TooltipProvider>
      </body>
    </html>
  );
}
