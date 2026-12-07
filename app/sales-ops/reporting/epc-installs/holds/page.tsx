// Holds: root-blocker summary + recent individual holds. Mirrors Ashley's
// Hold Tracker (summary by root blocker) and Holds (300+ row deal list).

import { BIGBOARD } from '../../../../../lib/sales-ops/reporting-design';
import { BBCard, BBChip } from '../../../../../components/sales-ops/reporting/primitives';
import type { BigBoardChipVariant } from '../../../../../lib/sales-ops/reporting-design';
import { HOLD_TRACKER_SUMMARY, HOLDS_SAMPLE } from '../../../../../lib/sales-ops/fake-epc-ops-data';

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

const STATE_CHIP: Record<string, BigBoardChipVariant> = {
  'Workable':           'good',
  'Cancelled/Pending':  'warn',
  'Abandoned':          'bad',
};

export default function HoldsPage() {
  const summaryTotals = HOLD_TRACKER_SUMMARY.reduce((acc, r) => {
    acc.w += r.workable; acc.c += r.cancelled_pending; acc.a += r.abandoned; acc.t += r.total;
    return acc;
  }, { w: 0, c: 0, a: 0, t: 0 });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20, padding: '24px 32px' }}>
      <div>
        <div style={{ fontFamily: BIGBOARD.fontSans, fontSize: 15, fontWeight: 700, letterSpacing: '0.04em', textTransform: 'uppercase', color: BIGBOARD.ink }}>
          Holds
        </div>
        <div style={{ fontFamily: BIGBOARD.fontSans, fontSize: 12, color: BIGBOARD.inkSubtle, marginTop: 4 }}>
          Root blocker summary plus recent hold records. Workable = still recoverable. Cancelled/Pending = paperwork catching up. Abandoned = effectively dead.
        </div>
      </div>

      <BBCard title="By Root Blocker" noPad>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr>
              <th style={{ ...TH, textAlign: 'left' }}>Root Blocker</th>
              <th style={TH}>Workable</th>
              <th style={TH}>Cancelled / Pending</th>
              <th style={TH}>Abandoned</th>
              <th style={{ ...TH, background: BIGBOARD.surfaceSub }}>Total</th>
            </tr>
          </thead>
          <tbody>
            {HOLD_TRACKER_SUMMARY.map(r => (
              <tr key={r.root_blocker}>
                <td style={{ ...TD, textAlign: 'left', fontFamily: BIGBOARD.fontSans, color: BIGBOARD.ink }}>{r.root_blocker}</td>
                <td style={{ ...TD, color: r.workable > 0 ? BIGBOARD.good : BIGBOARD.inkMuted }}>{r.workable}</td>
                <td style={{ ...TD, color: r.cancelled_pending > 0 ? BIGBOARD.warn : BIGBOARD.inkMuted }}>{r.cancelled_pending}</td>
                <td style={{ ...TD, color: r.abandoned > 0 ? BIGBOARD.bad : BIGBOARD.inkMuted }}>{r.abandoned}</td>
                <td style={{ ...TD, background: BIGBOARD.surfaceSub, fontWeight: 600 }}>{r.total}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr style={{ background: BIGBOARD.surfaceSub }}>
              <td style={{ ...TD, textAlign: 'left', fontFamily: BIGBOARD.fontSans, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none' }}>Total</td>
              <td style={{ ...TD, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none', color: BIGBOARD.good }}>{summaryTotals.w}</td>
              <td style={{ ...TD, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none', color: BIGBOARD.warn }}>{summaryTotals.c}</td>
              <td style={{ ...TD, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none', color: BIGBOARD.bad }}>{summaryTotals.a}</td>
              <td style={{ ...TD, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none' }}>{summaryTotals.t}</td>
            </tr>
          </tfoot>
        </table>
      </BBCard>

      <BBCard title={`Recent Holds (sample ${HOLDS_SAMPLE.length} of 304)`} noPad>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr>
              <th style={{ ...TH, textAlign: 'left' }}>State</th>
              <th style={{ ...TH, textAlign: 'left' }}>Root Blocker</th>
              <th style={{ ...TH, textAlign: 'left' }}>EPC</th>
              <th style={{ ...TH, textAlign: 'left' }}>Homeowner</th>
              <th style={{ ...TH, textAlign: 'left' }}>City</th>
              <th style={{ ...TH, textAlign: 'left' }}>ST</th>
              <th style={TH}>Days</th>
              <th style={{ ...TH, textAlign: 'left' }}>Pending Detail</th>
              <th style={{ ...TH, textAlign: 'left' }}>Rep</th>
            </tr>
          </thead>
          <tbody>
            {[...HOLDS_SAMPLE].sort((a, b) => b.days_on_hold - a.days_on_hold).map((h, i) => (
              <tr key={i}>
                <td style={{ ...TD, textAlign: 'left' }}>
                  <BBChip variant={STATE_CHIP[h.state_bucket] ?? 'mute'}>{h.state_bucket}</BBChip>
                </td>
                <td style={{ ...TD, textAlign: 'left', fontFamily: BIGBOARD.fontSans, color: BIGBOARD.ink }}>{h.root_blocker}</td>
                <td style={{ ...TD, textAlign: 'left', fontFamily: BIGBOARD.fontSans, color: BIGBOARD.ink, fontWeight: 500 }}>{h.epc}</td>
                <td style={{ ...TD, textAlign: 'left', fontFamily: BIGBOARD.fontSans, color: BIGBOARD.inkBody }}>{h.homeowner}</td>
                <td style={{ ...TD, textAlign: 'left', fontFamily: BIGBOARD.fontMono, fontSize: 12, color: BIGBOARD.inkBody }}>{h.city}</td>
                <td style={{ ...TD, textAlign: 'left', fontFamily: BIGBOARD.fontMono, fontSize: 12, color: BIGBOARD.inkBody }}>{h.state}</td>
                <td style={{ ...TD, color: h.days_on_hold > 60 ? BIGBOARD.bad : h.days_on_hold > 30 ? BIGBOARD.warn : BIGBOARD.inkBody, fontWeight: h.days_on_hold > 30 ? 600 : 400 }}>{h.days_on_hold}</td>
                <td style={{ ...TD, textAlign: 'left', fontFamily: BIGBOARD.fontSans, fontSize: 12, color: BIGBOARD.inkBody }}>{h.pending_detail}</td>
                <td style={{ ...TD, textAlign: 'left', fontFamily: BIGBOARD.fontSans, fontSize: 12, color: BIGBOARD.inkBody }}>{h.sales_rep ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div style={{ padding: '10px 14px', fontFamily: BIGBOARD.fontSans, fontSize: 11, color: BIGBOARD.inkSubtle }}>
          Showing {HOLDS_SAMPLE.length}, longest on hold first. Full list (304 rows) attaches when Merdeka pull wires up.
        </div>
      </BBCard>
    </div>
  );
}
