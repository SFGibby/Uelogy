import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { Barlow, Barlow_Condensed, IBM_Plex_Mono, IBM_Plex_Sans_Condensed, Inter_Tight } from 'next/font/google';

const plexCond = IBM_Plex_Sans_Condensed({ subsets: ['latin'], weight: ['400', '500', '600'], variable: '--f-plex', display: 'swap' });
const plexMono = IBM_Plex_Mono({ subsets: ['latin'], weight: ['400', '500'], variable: '--f-plexmono', display: 'swap' });
const interTight = Inter_Tight({ subsets: ['latin'], variable: '--f-inter', display: 'swap' });
const barlowCond = Barlow_Condensed({ subsets: ['latin'], weight: ['600', '800'], variable: '--f-barlowc', display: 'swap' });
const barlow = Barlow({ subsets: ['latin'], weight: ['400', '500', '600'], variable: '--f-barlow', display: 'swap' });

export const metadata: Metadata = {
  title: 'Plot mocks',
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
};

export const viewport: Viewport = {
  themeColor: '#0D1023',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function LabPlotLayout({ children }: { children: ReactNode }) {
  return (
    <div className={`${plexCond.variable} ${plexMono.variable} ${interTight.variable} ${barlowCond.variable} ${barlow.variable}`}>
      {children}
    </div>
  );
}
