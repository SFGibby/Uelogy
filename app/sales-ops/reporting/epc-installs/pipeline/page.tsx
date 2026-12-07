// EPC Remaining Quarter: stage-level pipeline per EPC with IC-approved-onward
// revenue totals. Mirrors Ashley's "EPC Remaining Quarter" + "HVAC Remaining
// Quarter" tabs, consolidated into one surface.

import { BIGBOARD } from '../../../../../lib/sales-ops/reporting-design';
import { BBCard } from '../../../../../components/sales-ops/reporting/primitives';
import { EPC_REMAINING_Q, PIPELINE_REV_PER_INSTALL, HVAC_PIPELINE } from '../../../../../lib/sales-ops/fake-epc-ops-data';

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

function usd(n: number): string {
  return `$${Math.round(n).toLocaleString()}`;
}

export default function PipelinePage() {
  // Derived IC-Approved-onward count per EPC: ic + permit_sub + permit_rec + pending_up + rts + scheduled
  const rowsDerived = EPC_REMAINING_Q.map(r => {
    const ic_onward = r.ic_approved + r.permit_submitted + r.permit_received + r.pending_upgrade + r.rts + r.scheduled;
    const revenue = ic_onward * PIPELINE_REV_PER_INSTALL.EPC;
    return { ...r, ic_onward, revenue };
  });
  const totals = rowsDerived.reduce((acc, r) => {
    acc.ss_scheduled += r.ss_scheduled; acc.design += r.design; acc.ic_approved += r.ic_approved;
    acc.permit_submitted += r.permit_submitted; acc.permit_received += r.permit_received;
    acc.pending_upgrade += r.pending_upgrade; acc.rts += r.rts; acc.scheduled += r.scheduled;
    acc.ic_onward += r.ic_onward; acc.revenue += r.revenue;
    return acc;
  }, { ss_scheduled: 0, design: 0, ic_approved: 0, permit_submitted: 0, permit_received: 0, pending_upgrade: 0, rts: 0, scheduled: 0, ic_onward: 0, revenue: 0 });

  const hvacRevenue = HVAC_PIPELINE.total * PIPELINE_REV_PER_INSTALL.HVAC;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20, padding: '24px 32px' }}>
      <div>
        <div style={{ fontFamily: BIGBOARD.fontSans, fontSize: 15, fontWeight: 700, letterSpacing: '0.04em', textTransform: 'uppercase', color: BIGBOARD.ink }}>
          Remaining Quarter Pipeline
        </div>
        <div style={{ fontFamily: BIGBOARD.fontSans, fontSize: 12, color: BIGBOARD.inkSubtle, marginTop: 4 }}>
          Stage pipeline per EPC. "IC Approved onward" is the realistic install-eligible bucket.
          Revenue uses the current install values ({usd(PIPELINE_REV_PER_INSTALL.EPC)} EPC · {usd(PIPELINE_REV_PER_INSTALL.HVAC)} HVAC).
        </div>
      </div>

      <BBCard title="EPC Remaining Quarter" noPad>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr>
              <th style={{ ...TH, textAlign: 'left' }}>EPC</th>
              <th style={{ ...TH, textAlign: 'left', fontFamily: BIGBOARD.fontMono, textTransform: 'none', letterSpacing: 0, color: BIGBOARD.inkSubtle, fontWeight: 400 }}>Updated</th>
              <th style={TH}>SS</th>
              <th style={TH}>Design</th>
              <th style={TH}>IC</th>
              <th style={TH}>Permit Sub</th>
              <th style={TH}>Permit Rec</th>
              <th style={TH}>Pending Up</th>
              <th style={TH}>RTS</th>
              <th style={TH}>Scheduled</th>
              <th style={{ ...TH, background: BIGBOARD.surfaceSub }}>IC Onward</th>
              <th style={{ ...TH, background: BIGBOARD.surfaceSub }}>Revenue</th>
            </tr>
          </thead>
          <tbody>
            {rowsDerived.map(r => (
              <tr key={r.epc}>
                <td style={{ ...TD, textAlign: 'left', fontFamily: BIGBOARD.fontSans, color: BIGBOARD.ink, fontWeight: 500 }}>
                  {r.epc}
                  {r.note && <span style={{ marginLeft: 6, fontSize: 10, color: BIGBOARD.inkSubtle }}>{r.note}</span>}
                </td>
                <td style={{ ...TD, textAlign: 'left', fontFamily: BIGBOARD.fontMono, fontSize: 11, color: BIGBOARD.inkSubtle }}>
                  {r.updated_at ?? '—'}
                </td>
                <td style={TD}>{r.ss_scheduled}</td>
                <td style={TD}>{r.design}</td>
                <td style={TD}>{r.ic_approved}</td>
                <td style={TD}>{r.permit_submitted}</td>
                <td style={TD}>{r.permit_received}</td>
                <td style={TD}>{r.pending_upgrade}</td>
                <td style={TD}>{r.rts}</td>
                <td style={TD}>{r.scheduled}</td>
                <td style={{ ...TD, background: BIGBOARD.surfaceSub, fontWeight: 600 }}>{r.ic_onward}</td>
                <td style={{ ...TD, background: BIGBOARD.surfaceSub, fontWeight: 600, color: BIGBOARD.accent }}>{usd(r.revenue)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr style={{ background: BIGBOARD.surfaceSub }}>
              <td style={{ ...TD, textAlign: 'left', fontFamily: BIGBOARD.fontSans, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none' }}>Total</td>
              <td style={{ ...TD, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none' }} />
              <td style={{ ...TD, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none' }}>{totals.ss_scheduled}</td>
              <td style={{ ...TD, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none' }}>{totals.design}</td>
              <td style={{ ...TD, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none' }}>{totals.ic_approved}</td>
              <td style={{ ...TD, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none' }}>{totals.permit_submitted}</td>
              <td style={{ ...TD, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none' }}>{totals.permit_received}</td>
              <td style={{ ...TD, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none' }}>{totals.pending_upgrade}</td>
              <td style={{ ...TD, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none' }}>{totals.rts}</td>
              <td style={{ ...TD, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none' }}>{totals.scheduled}</td>
              <td style={{ ...TD, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none' }}>{totals.ic_onward}</td>
              <td style={{ ...TD, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none', color: BIGBOARD.accent }}>{usd(totals.revenue)}</td>
            </tr>
          </tfoot>
        </table>
      </BBCard>

      <BBCard title="HVAC Remaining Quarter" noPad>
        <table style={{ width: '60%', borderCollapse: 'collapse' }}>
          <thead>
            <tr>
              <th style={{ ...TH, textAlign: 'left' }}>Stage</th>
              <th style={TH}>Count</th>
              <th style={TH}>Revenue</th>
            </tr>
          </thead>
          <tbody>
            {HVAC_PIPELINE.rows.map(r => (
              <tr key={r.stage}>
                <td style={{ ...TD, textAlign: 'left', fontFamily: BIGBOARD.fontSans, color: BIGBOARD.ink }}>{r.stage}</td>
                <td style={TD}>{r.count}</td>
                <td style={{ ...TD, color: BIGBOARD.inkBody }}>{usd(r.count * PIPELINE_REV_PER_INSTALL.HVAC)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr style={{ background: BIGBOARD.surfaceSub }}>
              <td style={{ ...TD, textAlign: 'left', fontFamily: BIGBOARD.fontSans, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none' }}>Total</td>
              <td style={{ ...TD, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none' }}>{HVAC_PIPELINE.total}</td>
              <td style={{ ...TD, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none', color: BIGBOARD.accent }}>{usd(hvacRevenue)}</td>
            </tr>
          </tfoot>
        </table>
      </BBCard>
    </div>
  );
}
