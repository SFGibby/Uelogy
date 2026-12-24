// Standalone shell for /anthalogy (Samuel's Christmas gift shop for his wife).
// No site nav, nothing links here, and it's kept out of search.
import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { Fraunces, DM_Serif_Display, Instrument_Serif, DM_Sans } from 'next/font/google';

const fraunces = Fraunces({ subsets: ['latin'], variable: '--an-book', display: 'swap', axes: ['SOFT', 'WONK', 'opsz'] });
const dmSerif = DM_Serif_Display({ subsets: ['latin'], weight: '400', style: ['normal', 'italic'], variable: '--an-present', display: 'swap' });
const instrument = Instrument_Serif({ subsets: ['latin'], weight: '400', style: ['normal', 'italic'], variable: '--an-gallery', display: 'swap' });
const dmSans = DM_Sans({ subsets: ['latin'], variable: '--an-sans', display: 'swap' });

export const metadata: Metadata = {
  title: 'Anthalogy',
  description: 'A little shop with only one customer.',
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
  icons: { icon: '/anthalogy/icon.svg', apple: '/anthalogy/apple-icon.png' },
  appleWebApp: { title: 'Anthalogy', capable: true, statusBarStyle: 'default' },
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#efe6d6' };

export default function AnthalogyLayout({ children }: { children: ReactNode }) {
  return <div className={`${fraunces.variable} ${dmSerif.variable} ${instrument.variable} ${dmSans.variable}`} style={{ flex: 1 }}>{children}</div>;
}
