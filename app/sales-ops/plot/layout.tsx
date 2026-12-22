import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { IBM_Plex_Mono, IBM_Plex_Sans_Condensed } from 'next/font/google';
import PrimaryNav from '../../../components/sales-ops/PrimaryNav';
import FieldLayoutShell from './FieldLayoutShell';

// Theodolite type: condensed Plex for words, Plex Mono for every number.
const plexCond = IBM_Plex_Sans_Condensed({ subsets: ['latin'], weight: ['400', '500', '600', '700'], variable: '--plot-sans-face', display: 'swap' });
const plexMono = IBM_Plex_Mono({ subsets: ['latin'], weight: ['400', '500'], variable: '--plot-mono-face', display: 'swap' });

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'PLOT',
  description: 'Doors, calls, visits and deals for the whole field team in one place.',
};

// Open to anyone with the link (Sam, 2026-12-11: no passwords on the site).
export default async function FieldLayout({ children }: { children: ReactNode }) {

  return (
    <>
      <PrimaryNav />
      <div className={`${plexCond.variable} ${plexMono.variable}`} style={{ ['--plot-sans' as string]: 'var(--plot-sans-face), system-ui, sans-serif', ['--plot-mono' as string]: 'var(--plot-mono-face), ui-monospace, monospace' }}>
        <FieldLayoutShell>{children}</FieldLayoutShell>
      </div>
    </>
  );
}
