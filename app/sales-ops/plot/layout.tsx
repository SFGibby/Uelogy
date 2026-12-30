import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { IBM_Plex_Mono, IBM_Plex_Sans_Condensed } from 'next/font/google';
import PrimaryNav from '../../../components/sales-ops/PrimaryNav';
import FieldLayoutShell from './FieldLayoutShell';
import PlotLock from '../../../components/sales-ops/field/PlotLock';
import { isSalesOpsAuthed } from '../../../lib/sales-ops-auth';

// Theodolite type: condensed Plex for words, Plex Mono for every number.
const plexCond = IBM_Plex_Sans_Condensed({ subsets: ['latin'], weight: ['400', '500', '600', '700'], variable: '--plot-sans-face', display: 'swap' });
const plexMono = IBM_Plex_Mono({ subsets: ['latin'], weight: ['400', '500'], variable: '--plot-mono-face', display: 'swap' });

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'PLOT',
  description: 'Doors, calls, visits and deals for the whole field team in one place.',
};

// Locked with the Sales Ops password since real customer data went in (2026-12-30).
// Still no per-person logins: once unlocked, the rep picks their name.
export default async function FieldLayout({ children }: { children: ReactNode }) {
  const open = await isSalesOpsAuthed();

  return (
    <>
      <PrimaryNav />
      <div className={`${plexCond.variable} ${plexMono.variable}`} style={{ ['--plot-sans' as string]: 'var(--plot-sans-face), system-ui, sans-serif', ['--plot-mono' as string]: 'var(--plot-mono-face), ui-monospace, monospace' }}>
        {open ? <FieldLayoutShell>{children}</FieldLayoutShell> : <PlotLock />}
      </div>
    </>
  );
}
