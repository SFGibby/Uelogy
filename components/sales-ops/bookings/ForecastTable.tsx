'use client';

// Section B: Sales vs Forecast per Region
// Quarter grain (Ruling 8). Columns: Region, Actual Sales, Forecast, Variance $, Variance %.
// Modeled on win-sales-bookings-vs-forecast-r4_2026-11-20.html regional breakdown shape.

import type { ForecastTableData } from '../../../lib/sales-ops/booking-aggregates';

const INK = '#0D1023';
const SURFACE = '#171B38';
const SURFACE_HI = '#1E2347';
const LINE = 'rgba(255,255,255,0.08)';
const LINE_HI = 'rgba(255,255,255,0.14)';
const TEXT = '#FFFFFF';
const SUBTLE = '#CED3E8';
const MUTED = '#8B91B5';
const SUN = '#FAD646';
const GREEN = '#5EE493';
const RED = '#FF5E7A';

const DISPLAY = 'var(--font-gibson-display), "Archivo Black", Impact, sans-serif';
const MONO = 'var(--font-gibson-mono), ui-monospace, monospace';
const SANS = 'var(--font-gibson-sans), -apple-system, system-ui, sans-serif';

function fmt$(n: number): string {
  if (Math.abs(n) >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (Math.abs(n) >= 1_000) return `$${Math.round(Math.abs(n) / 1_000)}K${n < 0 ? '' : ''}`;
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

// Bullet bar: shows actual as a filled bar vs forecast as a marker line
function BulletBar({ actual, forecast }: { actual: number; forecast: number }) {
  const max = Math.max(actual, forecast) * 1.1;
  const actualPct = (actual / max) * 100;
  const forecastPct = (forecast / max) * 100;

  return (
    <div style={{ position: 'relative', height: 8, background: 'rgba(255,255,255,0.06)', borderRadius: 2, minWidth: 80 }}>
      {/* Actual fill */}
      <div
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          bottom: 0,
          width: `${actualPct}%`,
          background: actual >= forecast ? GREEN : RED,
          borderRadius: 2,
          opacity: 0.8,
        }}
      />
      {/* Forecast marker */}
      <div
        style={{
          position: 'absolute',
          left: `${forecastPct}%`,
          top: -3,
          bottom: -3,
          width: 2,
          background: MUTED,
          borderRadius: 1,
          transform: 'translateX(-50%)',
        }}
      />
    </div>
  );
}

interface ForecastTableProps {
  data: ForecastTableData;
}

export default function ForecastTable({ data }: ForecastTableProps) {
  return (
    <div
      style={{
        background: SURFACE,
        border: `1px solid ${LINE_HI}`,
        borderRadius: 8,
        overflow: 'hidden',
      }}
    >
      <table style={{ width: '100%', borderCollapse: 'collapse', fontFamily: MONO, fontSize: 12 }}>
        <thead>
          <tr style={{ background: SURFACE_HI }}>
            <th
              style={{
                textAlign: 'left',
                padding: '12px 16px',
                color: MUTED,
                fontSize: 10,
                letterSpacing: '0.14em',
                textTransform: 'uppercase',
                fontWeight: 400,
                borderBottom: `1px solid ${LINE_HI}`,
              }}
            >
              Region
            </th>
            <th
              style={{
                textAlign: 'right',
                padding: '12px 16px',
                color: MUTED,
                fontSize: 10,
                letterSpacing: '0.14em',
                textTransform: 'uppercase',
                fontWeight: 400,
                borderBottom: `1px solid ${LINE_HI}`,
              }}
            >
              Actual Sales
            </th>
            <th
              style={{
                textAlign: 'right',
                padding: '12px 16px',
                color: MUTED,
                fontSize: 10,
                letterSpacing: '0.14em',
                textTransform: 'uppercase',
                fontWeight: 400,
                borderBottom: `1px solid ${LINE_HI}`,
              }}
            >
              Forecast
            </th>
            <th
              style={{
                textAlign: 'right',
                padding: '12px 16px',
                color: MUTED,
                fontSize: 10,
                letterSpacing: '0.14em',
                textTransform: 'uppercase',
                fontWeight: 400,
                borderBottom: `1px solid ${LINE_HI}`,
              }}
            >
              Variance
            </th>
            <th
              style={{
                textAlign: 'right',
                padding: '12px 16px',
                color: MUTED,
                fontSize: 10,
                letterSpacing: '0.14em',
                textTransform: 'uppercase',
                fontWeight: 400,
                borderBottom: `1px solid ${LINE_HI}`,
              }}
            >
              Var %
            </th>
            <th
              style={{
                padding: '12px 16px',
                borderBottom: `1px solid ${LINE_HI}`,
                width: 120,
              }}
            />
          </tr>
        </thead>
        <tbody>
          {data.rows.map((row, i) => {
            const isPositive = row.varianceDollar >= 0;
            return (
              <tr
                key={row.region}
                style={{ borderBottom: i < data.rows.length - 1 ? `1px solid ${LINE}` : 'none' }}
              >
                <td style={{ padding: '12px 16px', color: SUBTLE, fontWeight: 500 }}>
                  {row.region}
                </td>
                <td style={{ padding: '12px 16px', textAlign: 'right', color: TEXT, fontFamily: MONO }}>
                  {fmt$(row.actualSales)}
                </td>
                <td style={{ padding: '12px 16px', textAlign: 'right', color: MUTED, fontFamily: MONO }}>
                  {fmt$(row.forecast)}
                </td>
                <td
                  style={{
                    padding: '12px 16px',
                    textAlign: 'right',
                    color: isPositive ? GREEN : RED,
                    fontFamily: MONO,
                    fontWeight: 600,
                  }}
                >
                  {fmtVariance$(row.varianceDollar)}
                </td>
                <td
                  style={{
                    padding: '12px 16px',
                    textAlign: 'right',
                    color: isPositive ? GREEN : RED,
                    fontFamily: MONO,
                    fontWeight: 600,
                  }}
                >
                  {isPositive ? '+' : ''}{row.variancePct}%
                </td>
                <td style={{ padding: '12px 16px' }}>
                  <BulletBar actual={row.actualSales} forecast={row.forecast} />
                </td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr style={{ background: SURFACE_HI, borderTop: `1px solid ${LINE_HI}` }}>
            <td style={{ padding: '12px 16px', color: SUN, fontFamily: DISPLAY, fontSize: 13, letterSpacing: '0.04em' }}>
              Total
            </td>
            <td style={{ padding: '12px 16px', textAlign: 'right', color: SUN, fontFamily: MONO, fontWeight: 700 }}>
              {fmt$(data.totals.actualSales)}
            </td>
            <td style={{ padding: '12px 16px', textAlign: 'right', color: MUTED, fontFamily: MONO, fontWeight: 700 }}>
              {fmt$(data.totals.forecast)}
            </td>
            <td
              style={{
                padding: '12px 16px',
                textAlign: 'right',
                color: data.totals.varianceDollar >= 0 ? GREEN : RED,
                fontFamily: MONO,
                fontWeight: 700,
              }}
            >
              {fmtVariance$(data.totals.varianceDollar)}
            </td>
            <td
              style={{
                padding: '12px 16px',
                textAlign: 'right',
                color: data.totals.variancePct >= 0 ? GREEN : RED,
                fontFamily: MONO,
                fontWeight: 700,
              }}
            >
              {data.totals.variancePct >= 0 ? '+' : ''}{data.totals.variancePct}%
            </td>
            <td style={{ padding: '12px 16px' }}>
              <BulletBar actual={data.totals.actualSales} forecast={data.totals.forecast} />
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
