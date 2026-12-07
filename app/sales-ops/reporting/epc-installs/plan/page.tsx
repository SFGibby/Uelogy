// Run Rate (formerly Q4 Install Plan): weekly booking forecast vs actual, scheduled installs,
// revenue per week (EPC + HVAC), plus the WIP progression forecast.

import { BIGBOARD } from '../../../../../lib/sales-ops/reporting-design';
import { BBCard } from '../../../../../components/sales-ops/reporting/primitives';
import { Q4_PLAN, WIP_PROGRESSION } from '../../../../../lib/sales-ops/fake-epc-ops-data';
import { RUN_RATE_WEEKLY } from '../../../../../lib/sales-ops/epc-money';
import { MOCK_EPC_INSTALL_WEEKS, totalsFor } from '../../../../../lib/sales-ops/fake-epc-installs-data';

// Installed revenue per WW label, where we have install data.
const INSTALLED: Record<string, number> = Object.fromEntries(
  MOCK_EPC_INSTALL_WEEKS.filter(w => w.rows.some(r => r.actual_installed > 0))
    .map(w => [w.week_label, totalsFor(w).actual_revenue]),
);

export const dynamic = 'force-dynamic';

const TH: React.CSSProperties = {
  textAlign: 'right', padding: '6px 10px', borderBottom: `1.5px solid ${BIGBOARD.ink}`,
  fontFamily: BIGBOARD.fontSans, fontSize: 11, fontWeight: 700, color: BIGBOARD.inkBody,
  textTransform: 'uppercase', letterSpacing: '0.06em', whiteSpace: 'nowrap',
};
const TD: React.CSSProperties = {
  textAlign: 'right', padding: '7px 10px', borderBottom: `1px solid ${BIGBOARD.line}`,
  fontFamily: BIGBOARD.fontMono, fontSize: 13, color: BIGBOARD.ink, whiteSpace: 'nowrap',
};

function usd(n: number): string { return `$${Math.round(n).toLocaleString()}`; }

export default function PlanPage() {
  const totalRev = Q4_PLAN.reduce((s, r) => s + r.total_revenue, 0);
  const totalInstalls = Q4_PLAN.reduce((s, r) => s + r.epc_installs + r.hvac_installs, 0);

  const progressionTotal = WIP_PROGRESSION.reduce((s, r) => s + r.projects_to_progress, 0);
  const progressionAfterCancel = WIP_PROGRESSION.reduce((s, r) => s + Math.round(r.projects_to_progress * (1 - r.cancel_rate)), 0);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20, padding: '24px 32px' }}>
      <div>
        <div style={{ fontFamily: BIGBOARD.fontSans, fontSize: 15, fontWeight: 700, letterSpacing: '0.04em', textTransform: 'uppercase', color: BIGBOARD.ink }}>
          Run Rate
        </div>
        <div style={{ fontFamily: BIGBOARD.fontSans, fontSize: 12, color: BIGBOARD.inkSubtle, marginTop: 4 }}>
          The overarching weekly target every install number is measured against. Run rate: $615k/wk. Q4 Plan column is the original weekly plan, kept for reference. EPC rev / install $13,784. HVAC $7,000.
        </div>
      </div>

      <BBCard title="Weekly Run Rate" noPad>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr>
              <th style={{ ...TH, textAlign: 'left' }}>Week</th>
              <th style={TH}>Eric Forecast</th>
              <th style={TH}>Actual</th>
              <th style={TH}>EPC Installs</th>
              <th style={TH}>EPC Rev</th>
              <th style={TH}>HVAC Installs</th>
              <th style={TH}>HVAC Rev</th>
              <th style={{ ...TH, background: BIGBOARD.surfaceSub }}>Q4 Plan $</th>
              <th style={TH}>Installed $</th>
              <th style={TH}>vs Run Rate</th>
              <th style={{ ...TH, textAlign: 'left' }}>Notes</th>
            </tr>
          </thead>
          <tbody>
            {Q4_PLAN.map(r => (
              <tr key={r.work_week}>
                <td style={{ ...TD, textAlign: 'left', fontFamily: BIGBOARD.fontSans, color: BIGBOARD.ink, fontWeight: 500 }}>{r.work_week}</td>
                <td style={TD}>{r.eric_booking_forecast ?? '—'}</td>
                <td style={{ ...TD, color: r.actual_bookings !== null ? BIGBOARD.good : BIGBOARD.inkMuted, fontWeight: r.actual_bookings !== null ? 600 : 400 }}>
                  {r.actual_bookings ?? '—'}
                </td>
                <td style={TD}>{r.epc_installs}</td>
                <td style={{ ...TD, color: BIGBOARD.inkBody }}>{usd(r.epc_revenue)}</td>
                <td style={TD}>{r.hvac_installs}</td>
                <td style={{ ...TD, color: BIGBOARD.inkBody }}>{usd(r.hvac_revenue)}</td>
                <td style={{ ...TD, background: BIGBOARD.surfaceSub, fontWeight: 600, color: BIGBOARD.accent }}>{usd(r.total_revenue)}</td>
                <td style={{ ...TD, fontWeight: 600 }}>{INSTALLED[r.work_week] !== undefined ? usd(INSTALLED[r.work_week]) : <span style={{ color: BIGBOARD.inkMuted }}>—</span>}</td>
                <td style={{ ...TD, fontWeight: 600, color: INSTALLED[r.work_week] === undefined ? BIGBOARD.inkMuted : INSTALLED[r.work_week] >= RUN_RATE_WEEKLY ? BIGBOARD.good : BIGBOARD.bad }}>
                  {INSTALLED[r.work_week] !== undefined ? usd(INSTALLED[r.work_week] - RUN_RATE_WEEKLY).replace('$-', '-$') : '—'}
                </td>
                <td style={{ ...TD, textAlign: 'left', fontFamily: BIGBOARD.fontSans, fontSize: 11, color: BIGBOARD.inkSubtle }}>
                  {r.bookings_delta ?? r.note ?? ''}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr style={{ background: BIGBOARD.surfaceSub }}>
              <td style={{ ...TD, textAlign: 'left', fontFamily: BIGBOARD.fontSans, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none' }}>Total</td>
              <td style={{ ...TD, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none' }} />
              <td style={{ ...TD, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none' }} />
              <td style={{ ...TD, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none' }}>{Q4_PLAN.reduce((s, r) => s + r.epc_installs, 0)}</td>
              <td style={{ ...TD, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none' }}>{usd(Q4_PLAN.reduce((s, r) => s + r.epc_revenue, 0))}</td>
              <td style={{ ...TD, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none' }}>{Q4_PLAN.reduce((s, r) => s + r.hvac_installs, 0)}</td>
              <td style={{ ...TD, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none' }}>{usd(Q4_PLAN.reduce((s, r) => s + r.hvac_revenue, 0))}</td>
              <td style={{ ...TD, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none', color: BIGBOARD.accent }}>{usd(totalRev)}</td>
              <td style={{ ...TD, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none' }}>{usd(Object.values(INSTALLED).reduce((a, b) => a + b, 0))}</td>
              <td style={{ ...TD, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none' }} />
              <td style={{ ...TD, textAlign: 'left', fontFamily: BIGBOARD.fontSans, fontSize: 11, color: BIGBOARD.inkSubtle, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none' }}>
                {totalInstalls} total installs
              </td>
            </tr>
          </tfoot>
        </table>
      </BBCard>

      <BBCard title="WIP Progression Forecast" titleRight={<span style={{ fontFamily: BIGBOARD.fontMono, fontSize: 11, color: BIGBOARD.inkSubtle, letterSpacing: '0.08em', textTransform: 'uppercase' }}>After cancellation</span>} noPad>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr>
              <th style={{ ...TH, textAlign: 'left' }}>Stage</th>
              <th style={TH}>Projects to progress</th>
              <th style={TH}>Cancel rate</th>
              <th style={TH}>After cancel</th>
            </tr>
          </thead>
          <tbody>
            {WIP_PROGRESSION.map(r => {
              const after = Math.round(r.projects_to_progress * (1 - r.cancel_rate));
              return (
                <tr key={r.stage}>
                  <td style={{ ...TD, textAlign: 'left', fontFamily: BIGBOARD.fontSans, color: BIGBOARD.ink }}>{r.stage}</td>
                  <td style={TD}>{r.projects_to_progress}</td>
                  <td style={{ ...TD, color: BIGBOARD.inkBody }}>{Math.round(r.cancel_rate * 100)}%</td>
                  <td style={{ ...TD, fontWeight: 600 }}>{after}</td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr style={{ background: BIGBOARD.surfaceSub }}>
              <td style={{ ...TD, textAlign: 'left', fontFamily: BIGBOARD.fontSans, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none' }}>Total</td>
              <td style={{ ...TD, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none' }}>{progressionTotal}</td>
              <td style={{ ...TD, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none' }} />
              <td style={{ ...TD, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none', color: BIGBOARD.accent }}>{progressionAfterCancel}</td>
            </tr>
          </tfoot>
        </table>
        <div style={{ padding: '10px 14px', fontFamily: BIGBOARD.fontSans, fontSize: 12, color: BIGBOARD.inkSubtle }}>
          Assuming the cancel rates above, {progressionAfterCancel} jobs progress. At ~40 installs/wk pace and ~50 bookings/wk, this is the realistic install ceiling for the rest of the quarter.
        </div>
      </BBCard>
    </div>
  );
}
