// WIP Assessment: project aging by stage. Pulled from Ashley's sheet.
// All-EPC roll-up on top, per-EPC breakdowns below, WIP vs Hold Tracker
// reconciliation on the right, HVAC pipeline off to the side.

import { BIGBOARD } from '../../../../../lib/sales-ops/reporting-design';
import { BBCard, BBChip } from '../../../../../components/sales-ops/reporting/primitives';
import {
  WIP_ALL_EPCS, WIP_PER_EPC, WIP_VS_HOLD, HVAC_PIPELINE,
} from '../../../../../lib/sales-ops/fake-epc-ops-data';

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

export default function WipPage() {
  const grandActive = WIP_ALL_EPCS.reduce((s, r) => s + r.active, 0);
  const grandHold = WIP_ALL_EPCS.reduce((s, r) => s + r.on_hold, 0);
  const diffTotal = WIP_VS_HOLD.reduce((s, r) => s + r.diff, 0);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20, padding: '24px 32px' }}>
      <div>
        <div style={{ fontFamily: BIGBOARD.fontSans, fontSize: 15, fontWeight: 700, letterSpacing: '0.04em', textTransform: 'uppercase', color: BIGBOARD.ink }}>
          WIP Assessment
        </div>
        <div style={{ fontFamily: BIGBOARD.fontSans, fontSize: 12, color: BIGBOARD.inkSubtle, marginTop: 4 }}>
          Projects aging by stage. Excludes projects stuck in SS / Design older than 90 days. As of 12/3.
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 2fr) minmax(300px, 1fr)', gap: 16 }}>
        {/* Left column: all-EPC aging + per-EPC breakdowns */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <BBCard title="All EPCs Combined" noPad>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  <th style={{ ...TH, textAlign: 'left' }}>Stage</th>
                  <th style={TH}>Active</th>
                  <th style={TH}>On Hold</th>
                  <th style={TH}>Total</th>
                </tr>
              </thead>
              <tbody>
                {WIP_ALL_EPCS.map(r => (
                  <tr key={r.stage}>
                    <td style={{ ...TD, textAlign: 'left', fontFamily: BIGBOARD.fontSans, color: BIGBOARD.ink }}>{r.stage}</td>
                    <td style={TD}>{r.active}</td>
                    <td style={{ ...TD, color: r.on_hold > 0 ? BIGBOARD.warn : BIGBOARD.inkBody }}>{r.on_hold}</td>
                    <td style={{ ...TD, fontWeight: 600 }}>{r.active + r.on_hold}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr style={{ background: BIGBOARD.surfaceSub }}>
                  <td style={{ ...TD, textAlign: 'left', fontFamily: BIGBOARD.fontSans, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none' }}>Total SS Schedule to RTS</td>
                  <td style={{ ...TD, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none' }}>{grandActive}</td>
                  <td style={{ ...TD, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none', color: BIGBOARD.warn }}>{grandHold}</td>
                  <td style={{ ...TD, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none' }}>{grandActive + grandHold}</td>
                </tr>
              </tfoot>
            </table>
          </BBCard>

          {WIP_PER_EPC.map(epc => (
            <BBCard key={epc.epc} title={`${epc.epc}  ·  Active ${epc.total_active}  ·  Hold ${epc.total_hold}`} noPad>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr>
                    <th style={{ ...TH, textAlign: 'left' }}>Stage</th>
                    <th style={TH}>Active</th>
                    <th style={TH}>On Hold</th>
                    <th style={TH}>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {epc.rows.map(r => (
                    <tr key={r.stage}>
                      <td style={{ ...TD, textAlign: 'left', fontFamily: BIGBOARD.fontSans, color: BIGBOARD.ink }}>{r.stage}</td>
                      <td style={TD}>{r.active}</td>
                      <td style={{ ...TD, color: r.on_hold > 0 ? BIGBOARD.warn : BIGBOARD.inkBody }}>{r.on_hold}</td>
                      <td style={{ ...TD, fontWeight: 600 }}>{r.active + r.on_hold}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </BBCard>
          ))}
        </div>

        {/* Right column: WIP vs Hold Tracker + HVAC pipeline */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <BBCard title="WIP vs Hold Tracker" titleRight={<span style={{ fontFamily: BIGBOARD.fontMono, fontSize: 11, color: BIGBOARD.inkSubtle, letterSpacing: '0.08em', textTransform: 'uppercase' }}>Reconciliation</span>} noPad>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  <th style={{ ...TH, textAlign: 'left' }}>EPC</th>
                  <th style={TH}>WIP Hold</th>
                  <th style={TH}>Workable</th>
                  <th style={TH}>Diff</th>
                </tr>
              </thead>
              <tbody>
                {WIP_VS_HOLD.map(r => (
                  <tr key={r.epc}>
                    <td style={{ ...TD, textAlign: 'left', fontFamily: BIGBOARD.fontSans, color: BIGBOARD.ink }}>
                      {r.epc}
                      {r.note && (
                        <span style={{ marginLeft: 4, fontSize: 10, color: BIGBOARD.inkSubtle, fontFamily: BIGBOARD.fontSans }}>{r.note}</span>
                      )}
                    </td>
                    <td style={TD}>{r.wip_on_hold}</td>
                    <td style={TD}>{r.tracker_workable}</td>
                    <td style={{ ...TD, color: r.diff < 0 ? BIGBOARD.bad : r.diff > 0 ? BIGBOARD.good : BIGBOARD.inkMuted, fontWeight: 600 }}>
                      {r.diff > 0 ? `+${r.diff}` : String(r.diff)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr style={{ background: BIGBOARD.surfaceSub }}>
                  <td style={{ ...TD, textAlign: 'left', fontFamily: BIGBOARD.fontSans, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none' }}>Total</td>
                  <td style={{ ...TD, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none' }}>{WIP_VS_HOLD.reduce((s, r) => s + r.wip_on_hold, 0)}</td>
                  <td style={{ ...TD, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none' }}>{WIP_VS_HOLD.reduce((s, r) => s + r.tracker_workable, 0)}</td>
                  <td style={{ ...TD, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none', color: diffTotal < 0 ? BIGBOARD.bad : BIGBOARD.good }}>{diffTotal > 0 ? `+${diffTotal}` : String(diffTotal)}</td>
                </tr>
              </tfoot>
            </table>
          </BBCard>

          <BBCard title={`HVAC Active Pipeline (${HVAC_PIPELINE.as_of})`} noPad>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <tbody>
                {HVAC_PIPELINE.rows.map(r => (
                  <tr key={r.stage}>
                    <td style={{ ...TD, textAlign: 'left', fontFamily: BIGBOARD.fontSans, color: BIGBOARD.ink }}>{r.stage}</td>
                    <td style={TD}>{r.count}</td>
                  </tr>
                ))}
                <tr style={{ background: BIGBOARD.surfaceSub }}>
                  <td style={{ ...TD, textAlign: 'left', fontFamily: BIGBOARD.fontSans, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none' }}>Total</td>
                  <td style={{ ...TD, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none' }}>{HVAC_PIPELINE.total}</td>
                </tr>
              </tbody>
            </table>
          </BBCard>

          <BBCard title="Notes" noPad>
            <div style={{ padding: '12px 14px', fontFamily: BIGBOARD.fontSans, fontSize: 12, color: BIGBOARD.inkBody, lineHeight: 1.5 }}>
              Negative Diff = Hold Tracker is missing projects the WIP shows as on hold. Positive Diff = tracker shows more workable than WIP. <BBChip variant="warn" style={{ marginLeft: 4 }}>reconcile weekly</BBChip>
            </div>
          </BBCard>
        </div>
      </div>
    </div>
  );
}
