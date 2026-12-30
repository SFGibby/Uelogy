import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Archivo_Black, Geist, Geist_Mono, IBM_Plex_Mono, IBM_Plex_Sans_Condensed } from 'next/font/google';
import PageviewBeacon from '../../components/sales-ops/PageviewBeacon';
import FieldLayoutShell from './FieldLayoutShell';
import PlotLock from '../../components/sales-ops/field/PlotLock';
import { isAreaAuthed } from '../../lib/area-auth';

// Theodolite type: condensed Plex for words, Plex Mono for every number.
const plexCond = IBM_Plex_Sans_Condensed({ subsets: ['latin'], weight: ['400', '500', '600', '700'], variable: '--plot-sans-face', display: 'swap' });
const plexMono = IBM_Plex_Mono({ subsets: ['latin'], weight: ['400', '500'], variable: '--plot-mono-face', display: 'swap' });
// Shared design tokens (FIELD/GIBSON) still point at these.
const archivo = Archivo_Black({ subsets: ['latin'], weight: '400', variable: '--font-gibson-display', display: 'swap' });
const geist = Geist({ subsets: ['latin'], variable: '--font-gibson-sans', display: 'swap' });
const geistMono = Geist_Mono({ subsets: ['latin'], variable: '--font-gibson-mono', display: 'swap' });

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Plot',
  robots: { index: false, follow: false },
  description: 'Doors, calls, visits and deals for the whole field team in one place.',
};

// Locked with Plot's own password (PLOT_PASSWORD) since real customer data went in (2026-12-30).
// Still no per-person logins: once unlocked, the rep picks their name.
export default async function FieldLayout({ children }: { children: ReactNode }) {
  const open = await isAreaAuthed('plot');

  return (
    // Standalone like /pullthrough: no Sales Ops menu, chat or links out, so the
    // link can be sent on its own.
    <>
      <div className={`${archivo.variable} ${geist.variable} ${geistMono.variable} ${plexCond.variable} ${plexMono.variable}`} style={{ minHeight: '100vh', background: '#0D1023', flex: 1,  ['--plot-sans' as string]: 'var(--plot-sans-face), system-ui, sans-serif', ['--plot-mono' as string]: 'var(--plot-mono-face), ui-monospace, monospace' }}>
        {open ? <FieldLayoutShell>{children}</FieldLayoutShell> : <PlotLock />}
      </div>
      <PageviewBeacon />
    </>
  );
}
