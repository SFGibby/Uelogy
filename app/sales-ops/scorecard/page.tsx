import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import PrimaryNav from '../../../components/sales-ops/PrimaryNav';
import HubGibson from '../../../components/sales-ops/HubGibson';

export const dynamic = 'force-dynamic';

const DISPLAY = 'var(--font-gibson-display), "Archivo Black", Impact, sans-serif';
const MONO = 'var(--font-gibson-mono), ui-monospace, monospace';

export default async function ScorecardPage() {
  const store = await cookies();
  // Scorecard carries rep-level data -- gate stays. /sales-ops/unlock is the
  // login surface now that /sales-ops is a public hub redirect.
  if (store.get('sales_ops_auth')?.value !== '1') redirect('/sales-ops/unlock');
  return (
    <>
      <PrimaryNav />
      <div style={{ padding: '28px 32px 4px', background: '#0D1023', color: '#fff' }}>
        <div style={{ fontFamily: MONO, fontSize: 11, letterSpacing: '0.28em', textTransform: 'uppercase', color: '#8B91B5' }}>
          Sales Ops
        </div>
        <h1 style={{ fontFamily: DISPLAY, fontSize: 32, letterSpacing: '0.02em', margin: '6px 0 2px' }}>
          Scorecard
        </h1>
        <div style={{ fontFamily: 'var(--font-gibson-sans), system-ui, sans-serif', fontSize: 13, color: '#CED3E8' }}>
          Rep, team, and region performance by cadence. Pick a scope to drill in.
        </div>
      </div>
      <HubGibson />
    </>
  );
}
