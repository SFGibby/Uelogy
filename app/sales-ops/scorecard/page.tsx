import PrimaryNav from '../../../components/sales-ops/PrimaryNav';
// HubGibson (components/sales-ops/HubGibson.tsx) draws mock numbers; it comes back when real data lands.
import AwaitingData from '../../../components/sales-ops/reporting/AwaitingData';

export const dynamic = 'force-dynamic';

const DISPLAY = 'var(--font-gibson-display), "Archivo Black", Impact, sans-serif';
const MONO = 'var(--font-gibson-mono), ui-monospace, monospace';

export default async function ScorecardPage() {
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
          Rep, team, and division performance.
        </div>
      </div>
      <div style={{ padding: '20px 32px 48px', background: '#0D1023', minHeight: '60vh' }}>
        <AwaitingData
          dark
          title="Numbers coming soon"
          lines={[
            'The Scorecard turns on when the daily sales data feed starts.',
            'It will show knocks, convos, appointments, pitches, assists, verified sales, installs, pull-through, recruits, solid recruits and active reps, with a score out of 100 for every division, team and rep.',
          ]}
        />
      </div>
    </>
  );
}
