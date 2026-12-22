// Standalone shell for /pullthrough: the Big Board paper and fonts, and nothing
// that links to the rest of the site (no Sales Ops nav, Reporting tabs or chat).
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Archivo_Black, Geist, Geist_Mono } from 'next/font/google';
import PageviewBeacon from '../../components/sales-ops/PageviewBeacon';
import { BIGBOARD } from '../../lib/sales-ops/reporting-design';

const archivo = Archivo_Black({ subsets: ['latin'], weight: '400', variable: '--font-gibson-display', display: 'swap' });
const geist = Geist({ subsets: ['latin'], variable: '--font-gibson-sans', display: 'swap' });
const geistMono = Geist_Mono({ subsets: ['latin'], variable: '--font-gibson-mono', display: 'swap' });

export const metadata: Metadata = { title: 'Closer Pullthrough', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

export default function PullthroughLayout({ children }: { children: ReactNode }) {
  return (
    <div
      className={`${archivo.variable} ${geist.variable} ${geistMono.variable}`}
      style={{ minHeight: '100vh', background: BIGBOARD.paper, color: BIGBOARD.ink, fontFamily: BIGBOARD.fontSans, flex: 1 }}
    >
      <div style={{ maxWidth: BIGBOARD.contentMaxW, margin: '0 auto', padding: '32px 32px 64px' }}>
        {children}
      </div>
      <PageviewBeacon />
    </div>
  );
}
