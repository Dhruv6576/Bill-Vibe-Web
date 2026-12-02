import type { Metadata, Viewport } from 'next';
import { IBM_Plex_Sans } from 'next/font/google';
import './globals.css';

const plex = IBM_Plex_Sans({ subsets: ['latin'], weight: ['400', '500', '600', '700'], variable: '--font-plex', display: 'swap' });

export const metadata: Metadata = {
  title: 'BillVibe',
  description: 'Billing, stock and accounts',
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#0f3b2c', viewportFit: 'cover' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" className={plex.variable}>
      <body className="font-sans">{children}</body>
    </html>
  );
}
