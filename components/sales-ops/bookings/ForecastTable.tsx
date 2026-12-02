'use client';

// ForecastTable -- Big Board skin
// Booking COUNT forecast vs actual (not dollars).
// Columns: Region | Actual Bookings | Forecast Bookings | Variance (count) | Variance %
// Variance columns use good/bad color and inline delta badge.
// Bullet bar: actual count vs forecast count per row.

import type { ForecastTableData } from '../../../lib/sales-ops/booking-aggregates';
import { BIGBOARD } from '../../../lib/sales-ops/reporting-design';
import { BBCard, BBBulletBar, BBDeltaBadge } from '../reporting/primitives';

const TH: React.CSSProperties = {
  textAlign: 'right',
  padding: '6px 12px',
  borderBottom: `1.5px solid ${BIGBOARD.ink}`,
  fontFamily: BIGBOARD.fontSans,
  fontSize: 13,
  fontWeight: 700,
  color: BIGBOARD.inkBody,
  whiteSpace: 'nowrap',
  verticalAlign: 'bottom',
};

const TD: React.CSSProperties = {
  textAlign: 'right',
  padding: '7px 12px',
  borderBottom: `1px solid ${BIGBOARD.line}`,
  fontFamily: BIGBOARD.fontMono,
  fontSize: 14,
  color: BIGBOARD.ink,
  whiteSpace: 'nowrap',
};

function fmtVariance(n: number): string {
  return n >= 0 ? `+${n}` : String(n);
}

interface ForecastTableProps {
  data: ForecastTableData;
}

export default function ForecastTable({ data }: ForecastTableProps) {
  return (
    <BBCard title="Bookings vs Forecast by Region" noPad>
      {/* Forecast grain sub-header */}
      <div
        style={{
          padding: '8px 16px 4px',
          fontFamily: BIGBOARD.fontMono,
          fontSize: 11,
          color: BIGBOARD.inkBody,
          opacity: 0.75,
          letterSpacing: '0.03em',
        }}
      >
        Forecast grain: {data.forecastGrain}
      </div>
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead>
          <tr>
            <th style={{ ...TH, textAlign: 'left' }}>Region</th>
            <th style={TH}>Actual Bookings</th>
            <th style={{ ...TH, color: BIGBOARD.inkBody, opacity: 0.8 }}>Forecast Bookings</th>
            <th style={TH}>Variance</th>
            <th style={TH}>Var %</th>
            <th style={{ ...TH, width: 110 }}></th>
          </tr>
        </thead>
        <tbody>
          {data.rows.map((row) => {
            const isPositive = row.varianceCount >= 0;
            const varColor = isPositive ? BIGBOARD.good : BIGBOARD.bad;
            return (
              <tr key={row.region}>
                <td style={{ ...TD, textAlign: 'left', fontFamily: BIGBOARD.fontSans, color: BIGBOARD.ink, fontWeight: 500 }}>
                  {row.region}
                </td>
                <td style={{ ...TD, fontWeight: 600 }}>
                  {row.actualBookings}
                </td>
                <td style={{ ...TD, color: BIGBOARD.inkBody }}>
                  {row.forecastBookings}
                </td>
                <td style={{ ...TD, color: varColor, fontWeight: 700 }}>
                  {fmtVariance(row.varianceCount)}
                </td>
                <td style={{ ...TD, fontWeight: 700 }}>
                  <BBDeltaBadge value={row.variancePct} positive={isPositive} />
                </td>
                <td style={{ ...TD, paddingRight: 16 }}>
                  <BBBulletBar actual={row.actualBookings} forecast={row.forecastBookings} />
                </td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr style={{ background: BIGBOARD.surfaceSub }}>
            <td style={{ ...TD, textAlign: 'left', fontFamily: BIGBOARD.fontSans, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none', color: BIGBOARD.ink }}>
              Total
            </td>
            <td style={{ ...TD, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none' }}>
              {data.totals.actualBookings}
            </td>
            <td style={{ ...TD, color: BIGBOARD.inkBody, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none' }}>
              {data.totals.forecastBookings}
            </td>
            <td style={{ ...TD, color: data.totals.varianceCount >= 0 ? BIGBOARD.good : BIGBOARD.bad, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none' }}>
              {fmtVariance(data.totals.varianceCount)}
            </td>
            <td style={{ ...TD, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none' }}>
              <BBDeltaBadge value={data.totals.variancePct} positive={data.totals.variancePct >= 0} />
            </td>
            <td style={{ ...TD, paddingRight: 16, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none' }}>
              <BBBulletBar actual={data.totals.actualBookings} forecast={data.totals.forecastBookings} />
            </td>
          </tr>
        </tfoot>
      </table>
    </BBCard>
  );
}
