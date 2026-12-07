// Bookings History: per-EPC bookings over trailing 4 weeks + historical
// snapshots of Bookings Confirmed per WW. Mirrors Ashley's two bookings tabs.

import { BIGBOARD } from '../../../../../lib/sales-ops/reporting-design';
import { BBCard, BBStatTile } from '../../../../../components/sales-ops/reporting/primitives';
import {
  LAST_4_WEEKS, LAST_4_WEEKS_HEADERS, BOOKINGS_CONFIRMED,
  ASP_TABLE, PULL_THROUGH_RATE,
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

function usd(n: number): string { return `$${Math.round(n).toLocaleString()}`; }

export default function BookingsHistoryPage() {
  const weeklyTotals = LAST_4_WEEKS_HEADERS.map(wk => ({
    wk,
    bookings: LAST_4_WEEKS.reduce((s, r) => s + (r.bookings_by_week[wk] ?? 0), 0),
  }));
  const grand = LAST_4_WEEKS.reduce((acc, r) => {
    acc.total += r.total; acc.revenue += r.revenue; acc.pt += r.pull_through_revenue;
    return acc;
  }, { total: 0, revenue: 0, pt: 0 });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20, padding: '24px 32px' }}>
      <div>
        <div style={{ fontFamily: BIGBOARD.fontSans, fontSize: 15, fontWeight: 700, letterSpacing: '0.04em', textTransform: 'uppercase', color: BIGBOARD.ink }}>
          Bookings History
        </div>
        <div style={{ fontFamily: BIGBOARD.fontSans, fontSize: 12, color: BIGBOARD.inkSubtle, marginTop: 4 }}>
          3rd party EPC bookings trailing 4 weeks + historical WW snapshots. Pull-through = {Math.round(PULL_THROUGH_RATE * 100)}%.
        </div>
      </div>

      {/* ASP reference row */}
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        {Object.entries(ASP_TABLE).map(([lane, v]) => (
          <BBStatTile key={lane} label={`ASP · ${lane}`} value={usd(v)} style={{ minWidth: 150 }} />
        ))}
        <BBStatTile label="Pull-through" value={`${Math.round(PULL_THROUGH_RATE * 100)}%`} style={{ minWidth: 120 }} />
      </div>

      <BBCard title="Last 4 Weeks · 3rd Party EPC Bookings" noPad>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr>
              <th style={{ ...TH, textAlign: 'left' }}>EPC</th>
              {LAST_4_WEEKS_HEADERS.map(wk => (
                <th key={wk} style={TH}>{wk}</th>
              ))}
              <th style={TH}>Total</th>
              <th style={{ ...TH, background: BIGBOARD.surfaceSub }}>Revenue</th>
              <th style={{ ...TH, background: BIGBOARD.surfaceSub }}>Pull-through Rev</th>
            </tr>
          </thead>
          <tbody>
            {LAST_4_WEEKS.map(r => (
              <tr key={r.epc}>
                <td style={{ ...TD, textAlign: 'left', fontFamily: BIGBOARD.fontSans, color: BIGBOARD.ink, fontWeight: 500 }}>{r.epc}</td>
                {LAST_4_WEEKS_HEADERS.map(wk => (
                  <td key={wk} style={TD}>{r.bookings_by_week[wk] ?? 0}</td>
                ))}
                <td style={{ ...TD, fontWeight: 600 }}>{r.total}</td>
                <td style={{ ...TD, background: BIGBOARD.surfaceSub, color: BIGBOARD.inkBody }}>{usd(r.revenue)}</td>
                <td style={{ ...TD, background: BIGBOARD.surfaceSub, color: BIGBOARD.accent, fontWeight: 600 }}>{usd(r.pull_through_revenue)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr style={{ background: BIGBOARD.surfaceSub }}>
              <td style={{ ...TD, textAlign: 'left', fontFamily: BIGBOARD.fontSans, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none' }}>Total</td>
              {weeklyTotals.map(w => (
                <td key={w.wk} style={{ ...TD, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none' }}>{w.bookings}</td>
              ))}
              <td style={{ ...TD, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none' }}>{grand.total}</td>
              <td style={{ ...TD, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none' }}>{usd(grand.revenue)}</td>
              <td style={{ ...TD, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none', color: BIGBOARD.accent }}>{usd(grand.pt)}</td>
            </tr>
          </tfoot>
        </table>
      </BBCard>

      <div>
        <div style={{ fontFamily: BIGBOARD.fontSans, fontSize: 13, fontWeight: 700, letterSpacing: '0.04em', textTransform: 'uppercase', color: BIGBOARD.ink, marginBottom: 10 }}>
          Weekly Confirmed Snapshots
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 12 }}>
          {BOOKINGS_CONFIRMED.map(wk => (
            <BBCard key={wk.work_week} title={wk.work_week} noPad>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr>
                    <th style={{ ...TH, textAlign: 'left' }}>EPC</th>
                    <th style={TH}>Bookings</th>
                  </tr>
                </thead>
                <tbody>
                  {wk.epc_rows.map(r => (
                    <tr key={r.epc}>
                      <td style={{ ...TD, textAlign: 'left', fontFamily: BIGBOARD.fontSans, color: BIGBOARD.ink }}>{r.epc}</td>
                      <td style={TD}>{r.bookings}</td>
                    </tr>
                  ))}
                  <tr style={{ background: BIGBOARD.surfaceSub }}>
                    <td style={{ ...TD, textAlign: 'left', fontFamily: BIGBOARD.fontSans, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none' }}>EPC Total</td>
                    <td style={{ ...TD, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none' }}>{wk.epc_total_bookings} · {usd(wk.epc_total_revenue)}</td>
                  </tr>
                  <tr>
                    <td style={{ ...TD, textAlign: 'left', fontFamily: BIGBOARD.fontSans, color: BIGBOARD.inkBody }}>Direct</td>
                    <td style={TD}>{wk.direct_bookings} · {usd(wk.direct_revenue)}</td>
                  </tr>
                  <tr>
                    <td style={{ ...TD, textAlign: 'left', fontFamily: BIGBOARD.fontSans, color: BIGBOARD.inkBody }}>HVAC</td>
                    <td style={TD}>{wk.hvac_bookings} · {usd(wk.hvac_revenue)}</td>
                  </tr>
                  <tr style={{ background: BIGBOARD.surfaceSub }}>
                    <td style={{ ...TD, textAlign: 'left', fontFamily: BIGBOARD.fontSans, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none' }}>All</td>
                    <td style={{ ...TD, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none', color: BIGBOARD.accent }}>{wk.all_total_bookings} · {usd(wk.all_total_revenue)}</td>
                  </tr>
                </tbody>
              </table>
            </BBCard>
          ))}
        </div>
      </div>
    </div>
  );
}
