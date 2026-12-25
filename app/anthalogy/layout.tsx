// Standalone shell for /anthalogy (Samuel's Christmas gift shop for his wife).
// No site nav, nothing links here, and it's kept out of search.
import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { Cormorant_Garamond, Bodoni_Moda, IBM_Plex_Mono, Instrument_Sans } from 'next/font/google';

const cormorant = Cormorant_Garamond({ subsets: ['latin'], weight: ['400', '500', '600'], style: ['normal', 'italic'], variable: '--an-folio', display: 'swap' });
const bodoni = Bodoni_Moda({ subsets: ['latin'], style: ['normal', 'italic'], variable: '--an-salon', display: 'swap', axes: ['opsz'] });
const plexMono = IBM_Plex_Mono({ subsets: ['latin'], weight: ['400', '500'], variable: '--an-mono', display: 'swap' });
const sans = Instrument_Sans({ subsets: ['latin'], variable: '--an-sans', display: 'swap' });

export const metadata: Metadata = {
  title: 'Anthalogy',
  description: 'A little shop with only one customer.',
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
  icons: { icon: '/anthalogy/icon.svg', apple: '/anthalogy/apple-icon.png' },
  appleWebApp: { title: 'Anthalogy', capable: true, statusBarStyle: 'default' },
  // The link preview she sees in Messages.
  openGraph: { title: 'Anthalogy', description: 'A little shop with only one customer.', url: 'https://uelogy.com/anthalogy', type: 'website', images: [{ url: 'https://uelogy.com/anthalogy/og.jpg', width: 1200, height: 1200, alt: 'Anthalogy' }] },
  twitter: { card: 'summary_large_image', title: 'Anthalogy', images: ['https://uelogy.com/anthalogy/og.jpg'] },
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#efe6d6', colorScheme: 'only light' };

export default function AnthalogyLayout({ children }: { children: ReactNode }) {
  return <div className={`${cormorant.variable} ${bodoni.variable} ${plexMono.variable} ${sans.variable}`} style={{ flex: 1, colorScheme: 'only light', background: '#efe6d6' }}>{children}</div>;
}
