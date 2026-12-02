'use client';

// ForecastTable -- Big Board skin
// Quarter-grain regional forecast vs actual.
// Variance columns use good/bad color and inline delta badge.
// Bullet bar: actual vs forecast sparkbar per row.

import type { ForecastTableData } from '../../../lib/sales-ops/booking-aggregates';
import { BIGBOARD } from '../../../lib/sales-ops/reporting-design';
import { BBCard, BBBulletBar, BBDeltaBadge } from '../reporting/primitives';

function fmt$(n: number): string {
  if (Math.abs(n) >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (Math.abs(n) >= 1_000) return `$${Math.round(Math.abs(n) / 1_000)}K`;
  return `$${Math.abs(n)}`;
}

function fmtVariance$(n: number): string {
  const abs = Math.abs(n);
  const formatted = abs >= 1_000_000
    ? `$${(abs / 1_000_000).toFixed(1)}M`
    : abs >= 1_000
    ? `$${Math.round(abs / 1_000)}K`
    : `$${abs}`;
  return n >= 0 ? `+${formatted}` : `-${formatted}`;
}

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

interface ForecastTableProps {
  data: ForecastTableData;
}

export default function ForecastTable({ data }: ForecastTableProps) {
  return (
    <BBCard title="Sales vs Forecast by Region" noPad>
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead>
          <tr>
            <th style={{ ...TH, textAlign: 'left' }}>Region</th>
            <th style={TH}>Actual Sales</th>
            <th style={{ ...TH, color: BIGBOARD.inkBody, opacity: 0.8 }}>Forecast</th>
            <th style={TH}>Variance</th>
            <th style={TH}>Var %</th>
            <th style={{ ...TH, width: 110 }}></th>
          </tr>
        </thead>
        <tbody>
          {data.rows.map((row) => {
            const isPositive = row.varianceDollar >= 0;
            const varColor = isPositive ? BIGBOARD.good : BIGBOARD.bad;
            return (
              <tr key={row.region}>
                <td style={{ ...TD, textAlign: 'left', fontFamily: BIGBOARD.fontSans, color: BIGBOARD.ink, fontWeight: 500 }}>
                  {row.region}
                </td>
                <td style={{ ...TD, fontWeight: 600 }}>
                  {fmt$(row.actualSales)}
                </td>
                <td style={{ ...TD, color: BIGBOARD.inkBody }}>
                  {fmt$(row.forecast)}
                </td>
                <td style={{ ...TD, color: varColor, fontWeight: 700 }}>
                  {fmtVariance$(row.varianceDollar)}
                </td>
                <td style={{ ...TD, fontWeight: 700 }}>
                  <BBDeltaBadge value={row.variancePct} positive={isPositive} />
                </td>
                <td style={{ ...TD, paddingRight: 16 }}>
                  <BBBulletBar actual={row.actualSales} forecast={row.forecast} />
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
              {fmt$(data.totals.actualSales)}
            </td>
            <td style={{ ...TD, color: BIGBOARD.inkBody, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none' }}>
              {fmt$(data.totals.forecast)}
            </td>
            <td style={{ ...TD, color: data.totals.varianceDollar >= 0 ? BIGBOARD.good : BIGBOARD.bad, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none' }}>
              {fmtVariance$(data.totals.varianceDollar)}
            </td>
            <td style={{ ...TD, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none' }}>
              <BBDeltaBadge value={data.totals.variancePct} positive={data.totals.variancePct >= 0} />
            </td>
            <td style={{ ...TD, paddingRight: 16, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none' }}>
              <BBBulletBar actual={data.totals.actualSales} forecast={data.totals.forecast} />
            </td>
          </tr>
        </tfoot>
      </table>
    </BBCard>
  );
}
