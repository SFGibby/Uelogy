'use client';

// Section A: Booking Report
// Mirrors the structural intent of "booking report V2.html":
//   - KPI summary row (total bookings, total contract value, direct share, 3rd party share)
//   - Direct by State table
//   - 3rd Party by Partner table
//   - Direct vs 3rd Party mix table
//   - Sales Region breakdown table
//   - Last 6-8 weeks trend chart (SVG, legend toggles)
// Restyled to Uelogy dark navy + yellow design tokens. No real names.

import type { BookingReportSummary } from '../../../lib/sales-ops/booking-aggregates';

// Design tokens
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

// Lane colors
const LANE_COLORS = {
  Direct:       '#4A90D9',
  '3rd Party':  '#5EE493',
  HVAC:         '#FAD646',
};

function fmt$(n: number): string {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `$${Math.round(n / 1_000)}K`;
  return `$${n}`;
}

function fmtFull$(n: number): string {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(n);
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function SectionCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div
      style={{
        background: SURFACE,
        border: `1px solid ${LINE_HI}`,
        borderRadius: 8,
        padding: '20px 24px',
        display: 'flex',
        flexDirection: 'column',
        gap: 16,
      }}
    >
      <div
        style={{
          fontFamily: DISPLAY,
          fontSize: 13,
          letterSpacing: '0.08em',
          textTransform: 'uppercase',
          color: SUN,
        }}
      >
        {title}
      </div>
      {children}
    </div>
  );
}

function DataTable({
  headers,
  rows,
  totalsRow,
  highlight,
}: {
  headers: string[];
  rows: (string | number | React.ReactNode)[][];
  totalsRow?: (string | number | React.ReactNode)[];
  highlight?: number; // column index to highlight
}) {
  return (
    <table style={{ width: '100%', borderCollapse: 'collapse', fontFamily: MONO, fontSize: 12 }}>
      <thead>
        <tr>
          {headers.map((h, i) => (
            <th
              key={i}
              style={{
                textAlign: i === 0 ? 'left' : 'right',
                padding: '6px 10px',
                borderBottom: `1px solid ${LINE_HI}`,
                color: MUTED,
                fontSize: 10,
                letterSpacing: '0.12em',
                textTransform: 'uppercase',
                fontWeight: 400,
                background: i === highlight ? SURFACE_HI : 'transparent',
              }}
            >
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, ri) => (
          <tr key={ri}>
            {row.map((cell, ci) => (
              <td
                key={ci}
                style={{
                  textAlign: ci === 0 ? 'left' : 'right',
                  padding: '5px 10px',
                  borderBottom: `1px solid ${LINE}`,
                  color: ci === 0 ? SUBTLE : TEXT,
                  background: ci === highlight ? SURFACE_HI : 'transparent',
                  fontWeight: ci === 0 ? 400 : 500,
                }}
              >
                {cell}
              </td>
            ))}
          </tr>
        ))}
        {totalsRow && (
          <tr>
            {totalsRow.map((cell, ci) => (
              <td
                key={ci}
                style={{
                  textAlign: ci === 0 ? 'left' : 'right',
                  padding: '6px 10px',
                  borderTop: `1px solid ${LINE_HI}`,
                  color: SUN,
                  fontWeight: 700,
                  fontFamily: MONO,
                  fontSize: 12,
                  background: ci === highlight ? SURFACE_HI : SURFACE_HI,
                }}
              >
                {cell}
              </td>
            ))}
          </tr>
        )}
      </tbody>
    </table>
  );
}

function KpiTile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 4,
        padding: '16px 20px',
        background: SURFACE_HI,
        border: `1px solid ${LINE_HI}`,
        borderRadius: 6,
        flex: '1 1 160px',
      }}
    >
      <div style={{ fontFamily: MONO, fontSize: 10, letterSpacing: '0.16em', textTransform: 'uppercase', color: MUTED }}>
        {label}
      </div>
      <div style={{ fontFamily: DISPLAY, fontSize: 28, color: TEXT, lineHeight: 1.1 }}>
        {value}
      </div>
      {sub && (
        <div style={{ fontFamily: MONO, fontSize: 11, color: MUTED }}>
          {sub}
        </div>
      )}
    </div>
  );
}

// SVG weekly trend chart (no external library)
function WeeklyTrendChart({ data }: { data: BookingReportSummary['weeklyTrend'] }) {
  if (!data.length) return null;

  const W = 820;
  const H = 160;
  const PAD = { top: 20, right: 100, bottom: 36, left: 44 };
  const chartW = W - PAD.left - PAD.right;
  const chartH = H - PAD.top - PAD.bottom;

  const maxVal = Math.max(...data.map(d => d.total), 1);
  // Round up to nearest 10
  const yMax = Math.ceil(maxVal / 10) * 10;
  const yTicks = [0, Math.round(yMax / 4), Math.round(yMax / 2), Math.round(yMax * 3 / 4), yMax];

  const X = (i: number) => PAD.left + (i / (data.length - 1)) * chartW;
  const Y = (v: number) => PAD.top + chartH - (v / yMax) * chartH;

  const lines: Array<{ key: 'direct' | 'thirdParty' | 'hvac'; label: string; color: string }> = [
    { key: 'direct',    label: 'Direct',    color: LANE_COLORS.Direct },
    { key: 'thirdParty', label: '3rd Party', color: LANE_COLORS['3rd Party'] },
    { key: 'hvac',      label: 'HVAC',      color: LANE_COLORS.HVAC },
  ];

  function formatWeekLabel(isoDate: string): string {
    const d = new Date(isoDate + 'T00:00:00');
    return `${d.getMonth() + 1}/${d.getDate()}`;
  }

  return (
    <div style={{ overflowX: 'auto' }}>
      <svg width={W} height={H} style={{ display: 'block', maxWidth: '100%' }}>
        {/* Grid lines */}
        {yTicks.map(v => (
          <g key={v}>
            <line
              x1={PAD.left}
              x2={W - PAD.right}
              y1={Y(v)}
              y2={Y(v)}
              stroke={LINE_HI}
              strokeWidth={1}
            />
            <text
              x={PAD.left - 8}
              y={Y(v) + 4}
              textAnchor="end"
              fill={MUTED}
              fontSize={9}
              fontFamily={MONO}
            >
              {v}
            </text>
          </g>
        ))}

        {/* X axis labels */}
        {data.map((d, i) => (
          <text
            key={i}
            x={X(i)}
            y={H - 6}
            textAnchor="middle"
            fill={MUTED}
            fontSize={9}
            fontFamily={MONO}
          >
            {formatWeekLabel(d.week)}
          </text>
        ))}

        {/* Total as faint bar behind lines */}
        {data.map((d, i) => {
          const barW = Math.max(2, chartW / data.length - 8);
          const barH = (d.total / yMax) * chartH;
          return (
            <rect
              key={i}
              x={X(i) - barW / 2}
              y={Y(d.total)}
              width={barW}
              height={barH}
              fill={LINE}
              rx={2}
            />
          );
        })}

        {/* Lines */}
        {lines.map(({ key, color }) => {
          const pts = data.map((d, i) => `${X(i)},${Y(d[key])}`).join(' ');
          return (
            <g key={key}>
              <polyline
                points={pts}
                fill="none"
                stroke={color}
                strokeWidth={2.5}
                strokeLinejoin="round"
              />
              {data.map((d, i) => (
                <circle key={i} cx={X(i)} cy={Y(d[key])} r={3} fill={color} />
              ))}
            </g>
          );
        })}

        {/* Total labels above bars */}
        {data.map((d, i) => (
          <text
            key={i}
            x={X(i)}
            y={Y(d.total) - 6}
            textAnchor="middle"
            fill={SUBTLE}
            fontSize={10}
            fontFamily={MONO}
            fontWeight="600"
          >
            {d.total}
          </text>
        ))}

        {/* Legend (right side) */}
        {lines.map(({ label, color }, li) => (
          <g key={label} transform={`translate(${W - PAD.right + 10}, ${PAD.top + li * 22})`}>
            <rect width={10} height={10} fill={color} rx={2} />
            <text x={14} y={9} fill={SUBTLE} fontSize={10} fontFamily={MONO}>{label}</text>
          </g>
        ))}
      </svg>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

interface BookingReportCardProps {
  data: BookingReportSummary;
}

export default function BookingReportCard({ data }: BookingReportCardProps) {
  const directLane = data.byLane.find(l => l.lane === 'Direct');
  const thirdPartyLane = data.byLane.find(l => l.lane === '3rd Party');
  const hvacLane = data.byLane.find(l => l.lane === 'HVAC');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* KPI row */}
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        <KpiTile
          label="Total Bookings"
          value={String(data.totalBookings)}
          sub={data.quarter.replace('-', ' ')}
        />
        <KpiTile
          label="Contract Value"
          value={fmt$(data.totalContractValue)}
          sub={fmtFull$(data.totalContractValue)}
        />
        <KpiTile
          label="Direct"
          value={`${directLane?.count ?? 0}`}
          sub={`${directLane?.pct ?? 0}% share`}
        />
        <KpiTile
          label="3rd Party"
          value={`${thirdPartyLane?.count ?? 0}`}
          sub={`${thirdPartyLane?.pct ?? 0}% share`}
        />
        <KpiTile
          label="HVAC"
          value={`${hvacLane?.count ?? 0}`}
          sub={`${hvacLane?.pct ?? 0}% share`}
        />
      </div>

      {/* Top row: state table + 3rd party + mix */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 16 }}>
        <SectionCard title="Direct by State">
          <DataTable
            headers={['State', 'Bookings']}
            rows={data.byState.slice(0, 10).map(s => [s.state, s.count])}
            totalsRow={['Total', data.byLane.find(l => l.lane === 'Direct')?.count ?? 0]}
          />
        </SectionCard>

        <SectionCard title="3rd Party by Partner">
          <DataTable
            headers={['Partner', 'Bookings', 'Value']}
            rows={data.byPartner.map(p => [p.partner, p.count, fmt$(p.value)])}
            totalsRow={[
              'Total',
              thirdPartyLane?.count ?? 0,
              fmt$(thirdPartyLane?.value ?? 0),
            ]}
          />
        </SectionCard>

        <SectionCard title="Direct vs 3rd Party">
          <DataTable
            headers={['Lane', 'Bookings', 'Share', 'Value']}
            rows={data.byLane.map(l => [
              l.lane,
              l.count,
              `${l.pct}%`,
              fmt$(l.value),
            ])}
            totalsRow={[
              'Total',
              data.totalBookings,
              '100%',
              fmt$(data.totalContractValue),
            ]}
          />
        </SectionCard>
      </div>

      {/* Second row: region breakdown + product mix + financier */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 16 }}>
        <SectionCard title="Sales Region">
          <DataTable
            headers={['Region', 'Bookings', 'Value']}
            rows={data.byRegion.map(r => [r.region, r.count, fmt$(r.value)])}
            totalsRow={['Total', data.totalBookings, fmt$(data.totalContractValue)]}
          />
        </SectionCard>

        <SectionCard title="Product Mix">
          <DataTable
            headers={['Mix', 'Count', 'Value']}
            rows={data.byProductMix.map(m => [m.mix, m.count, fmt$(m.value)])}
            totalsRow={['Total', data.totalBookings, fmt$(data.totalContractValue)]}
          />
        </SectionCard>

        <SectionCard title="By Financier">
          <DataTable
            headers={['Financier', 'Count', 'Value']}
            rows={data.byFinancier.map(f => [f.financier, f.count, fmt$(f.value)])}
            totalsRow={['Total', data.totalBookings, fmt$(data.totalContractValue)]}
          />
        </SectionCard>
      </div>

      {/* Trend chart full width */}
      <SectionCard title="Weekly Bookings by Type">
        <div style={{ fontFamily: MONO, fontSize: 11, color: MUTED, marginBottom: 4 }}>
          Last {data.weeklyTrend.length} weeks of the quarter. Bars = total. Lines = by type.
        </div>
        <WeeklyTrendChart data={data.weeklyTrend} />
      </SectionCard>
    </div>
  );
}
