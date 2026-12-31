import { Suspense } from 'react';
import PrimaryNav from '../../../components/sales-ops/PrimaryNav';
import HubGibson from '../../../components/sales-ops/HubGibson';
import AwaitingData from '../../../components/sales-ops/reporting/AwaitingData';
import SalesOpsUnlock from '../../../components/sales-ops/reporting/SalesOpsUnlock';
import { loadScorecard } from '../../../lib/sales-ops/scorecard-live';

// Sales-facing Scorecard on real numbers from the daily data pull. Rep numbers live in
// Supabase (not the public repo) and show only with the Sales Ops password.
export const dynamic = 'force-dynamic';

const DISPLAY = 'var(--font-gibson-display), "Archivo Black", Impact, sans-serif';
const MONO = 'var(--font-gibson-mono), ui-monospace, monospace';

export default async function ScorecardPage() {
  const load = await loadScorecard();
  if (load.ok) {
    return (
      <>
        <PrimaryNav />
        <Suspense>
          <HubGibson raw={load.raw} />
        </Suspense>
      </>
    );
  }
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
      </div>
      <div style={{ padding: '20px 32px 48px', background: '#0D1023', minHeight: '60vh', display: 'flex', flexDirection: 'column', gap: 16 }}>
        {load.reason === 'locked' ? (
          <>
            <AwaitingData dark title="Password needed" lines={['Rep numbers are private. Enter the Sales Ops password to see the Scorecard.']} />
            <div><SalesOpsUnlock unlocked={false} placeholder="Sales Ops password" /></div>
          </>
        ) : (
          <AwaitingData dark title={load.reason === 'missing' ? 'No data loaded yet' : 'Could not load the numbers'} lines={['The Scorecard reads the daily data pull. Try again in a minute.']} />
        )}
      </div>
    </>
  );
}
