import type { Metadata, Viewport } from 'next';
import { Inter, Noto_Sans_Devanagari, Noto_Sans_Gujarati, Parisienne } from 'next/font/google';
import { LangProvider } from '@/components/I18n';
import { LANG_COOKIE, safeLang } from '@/lib/i18n';
import { cookies } from 'next/headers';
import { TooltipProvider } from '@/components/ui/tooltip';
import './globals.css';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap' });
const deva = Noto_Sans_Devanagari({ subsets: ['devanagari'], variable: '--font-deva', display: 'swap' });
const guj = Noto_Sans_Gujarati({ subsets: ['gujarati'], variable: '--font-guj', display: 'swap' });
const script = Parisienne({ subsets: ['latin'], weight: '400', variable: '--font-script', display: 'swap' });

export const metadata: Metadata = {
  title: 'Munim',
  description: 'Billing, stock and accounts',
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#0B0B0A', viewportFit: 'cover' };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Dark unless the owner switched to light (cookie set by ThemeToggle).
  const jar = await cookies();
  const light = jar.get('theme')?.value === 'light';
  const lang = safeLang(jar.get(LANG_COOKIE)?.value);
  return (
    <html lang={lang === 'en' ? 'en-IN' : `${lang}-IN`} className={`${inter.variable} ${deva.variable} ${guj.variable} ${script.variable} ${light ? '' : 'dark'}`}>
      <body className="font-sans">
        <LangProvider lang={lang}><TooltipProvider>{children}</TooltipProvider></LangProvider>
      </body>
    </html>
  );
}
