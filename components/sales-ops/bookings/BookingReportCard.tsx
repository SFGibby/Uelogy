'use client';

// BookingReportCard -- Big Board skin
// Visual language from booking report V2.html + win-sales-bookings-vs-forecast-r4.
// Light paper, hairline borders, Arial/sans headers, monospace numerics.

import type { BookingReportSummary } from '../../../lib/sales-ops/booking-aggregates';
import { BIGBOARD } from '../../../lib/sales-ops/reporting-design';
import { BBCard, BBStatTile, BBTable, BBChip } from '../reporting/primitives';
import type { BigBoardChipVariant } from '../../../lib/sales-ops/reporting-design';

function fmt$(n: number): string {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `$${Math.round(n / 1_000)}K`;
  return `$${n}`;
}

function fmtFull$(n: number): string {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(n);
}

function formatWeekLabel(isoDate: string): string {
  const d = new Date(isoDate + 'T00:00:00');
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

// Lane accent map matching WIN card chart line colors
const LANE_COLORS: Record<string, string> = {
  Direct:       BIGBOARD.lnDirect,
  '3rd Party':  BIGBOARD.lnSunder,
  HVAC:         BIGBOARD.lnHvac,
};

// Lane chip variants: direct = acc, 3rd party = good, hvac = mute
const LANE_CHIP: Record<string, BigBoardChipVariant> = {
  Direct:       'acc',
  '3rd Party':  'good',
  HVAC:         'mute',
};

function WeeklyTrendChart({ data }: { data: BookingReportSummary['weeklyTrend'] }) {
  if (!data.length) return null;

  const W = 820;
  const H = 160;
  const PAD = { top: 20, right: 110, bottom: 36, left: 44 };
  const chartW = W - PAD.left - PAD.right;
  const chartH = H - PAD.top - PAD.bottom;

  const maxVal = Math.max(...data.map(d => d.total), 1);
  const yMax = Math.ceil(maxVal / 10) * 10;
  const yTicks = [0, Math.round(yMax / 4), Math.round(yMax / 2), Math.round(yMax * 3 / 4), yMax];

  const X = (i: number) => PAD.left + (data.length > 1 ? (i / (data.length - 1)) * chartW : chartW / 2);
  const Y = (v: number) => PAD.top + chartH - (v / yMax) * chartH;

  const lines: Array<{ key: 'direct' | 'thirdParty' | 'hvac'; label: string; color: string }> = [
    { key: 'direct',     label: 'Direct',    color: BIGBOARD.lnDirect },
    { key: 'thirdParty', label: '3rd Party', color: BIGBOARD.lnSunder },
    { key: 'hvac',       label: 'HVAC',      color: BIGBOARD.lnHvac },
  ];

  return (
    <div style={{ overflowX: 'auto' }}>
      <svg width={W} height={H} style={{ display: 'block', maxWidth: '100%' }}>
        {/* Grid lines */}
        {yTicks.map(v => (
          <g key={v}>
            <line
              x1={PAD.left} x2={W - PAD.right}
              y1={Y(v)} y2={Y(v)}
              stroke={BIGBOARD.line} strokeWidth={1}
            />
            <text
              x={PAD.left - 8} y={Y(v) + 4}
              textAnchor="end"
              fill={BIGBOARD.inkBody}
              fontSize={11}
              fontFamily={BIGBOARD.fontMono}
            >
              {v}
            </text>
          </g>
        ))}

        {/* X axis labels */}
        {data.map((d, i) => (
          <text
            key={i}
            x={X(i)} y={H - 6}
            textAnchor="middle"
            fill={BIGBOARD.inkBody}
            fontSize={11}
            fontFamily={BIGBOARD.fontMono}
          >
            {formatWeekLabel(d.week)}
          </text>
        ))}

        {/* Total as a faint background bar */}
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
              fill={BIGBOARD.line}
              rx={2}
            />
          );
        })}

        {/* Lines per lane */}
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
                <circle key={i} cx={X(i)} cy={Y(d[key])} r={3.5} fill={color} />
              ))}
            </g>
          );
        })}

        {/* Total value above each bar */}
        {data.map((d, i) => (
          <text
            key={i}
            x={X(i)} y={Y(d.total) - 6}
            textAnchor="middle"
            fill={BIGBOARD.ink}
            fontSize={11}
            fontFamily={BIGBOARD.fontMono}
            fontWeight="700"
          >
            {d.total}
          </text>
        ))}

        {/* Legend — right side, same as WIN card */}
        {lines.map(({ label, color }, li) => (
          <g key={label} transform={`translate(${W - PAD.right + 12}, ${PAD.top + li * 22})`}>
            <rect width={10} height={10} fill={color} rx={2} />
            <text x={14} y={9} fill={BIGBOARD.inkBody} fontSize={12} fontFamily={BIGBOARD.fontSans}>
              {label}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}

interface BookingReportCardProps {
  data: BookingReportSummary;
}

export default function BookingReportCard({ data }: BookingReportCardProps) {
  const directLane     = data.byLane.find(l => l.lane === 'Direct');
  const thirdPartyLane = data.byLane.find(l => l.lane === '3rd Party');
  const hvacLane       = data.byLane.find(l => l.lane === 'HVAC');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>

      {/* KPI stat tile row */}
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <BBStatTile
          label="Total Bookings"
          value={String(data.totalBookings)}
          delta={<span style={{ fontFamily: BIGBOARD.fontSans, fontSize: 12, color: BIGBOARD.inkBody }}>{data.quarter.replace('-', ' ')}</span>}
          style={{ flex: '1 1 140px' }}
        />
        <BBStatTile
          label="Contract Value"
          value={fmt$(data.totalContractValue)}
          delta={<span style={{ fontFamily: BIGBOARD.fontMono, fontSize: 11, color: BIGBOARD.inkBody }}>{fmtFull$(data.totalContractValue)}</span>}
          style={{ flex: '1 1 140px' }}
        />
        <BBStatTile
          label="Direct"
          value={String(directLane?.count ?? 0)}
          delta={<BBChip variant="acc">{directLane?.pct ?? 0}% share</BBChip>}
          style={{ flex: '1 1 120px' }}
        />
        <BBStatTile
          label="3rd Party"
          value={String(thirdPartyLane?.count ?? 0)}
          delta={<BBChip variant="good">{thirdPartyLane?.pct ?? 0}% share</BBChip>}
          style={{ flex: '1 1 120px' }}
        />
        <BBStatTile
          label="HVAC"
          value={String(hvacLane?.count ?? 0)}
          delta={<BBChip variant="mute">{hvacLane?.pct ?? 0}% share</BBChip>}
          style={{ flex: '1 1 120px' }}
        />
      </div>

      {/* Top row: state table / 3rd party / lane mix */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16, flexWrap: 'wrap' }}>
        <BBCard title="Direct by State" accentTop={BIGBOARD.lnDirect}>
          <BBTable
            compact
            headers={[
              { label: 'State', align: 'left' },
              { label: 'Bookings', align: 'right', mono: true },
            ]}
            rows={[
              ...data.byState.slice(0, 10).map(s => ({
                cells: [
                  <span key="s" style={{ fontFamily: BIGBOARD.fontSans, color: BIGBOARD.ink }}>{s.state}</span>,
                  <span key="c" style={{ fontFamily: BIGBOARD.fontMono }}>{s.count}</span>,
                ],
              })),
              {
                isTotal: true,
                cells: [
                  'Total',
                  <span key="t" style={{ fontFamily: BIGBOARD.fontMono }}>{directLane?.count ?? 0}</span>,
                ],
              },
            ]}
          />
        </BBCard>

        <BBCard title="3rd Party by Partner" accentTop={BIGBOARD.lnSunder}>
          <BBTable
            compact
            headers={[
              { label: 'Partner', align: 'left' },
              { label: 'Bookings', align: 'right', mono: true },
              { label: 'Value', align: 'right', mono: true },
            ]}
            rows={[
              ...data.byPartner.map(p => ({
                cells: [
                  <span key="n" style={{ fontFamily: BIGBOARD.fontSans, color: BIGBOARD.ink }}>{p.partner}</span>,
                  <span key="c" style={{ fontFamily: BIGBOARD.fontMono }}>{p.count}</span>,
                  <span key="v" style={{ fontFamily: BIGBOARD.fontMono }}>{fmt$(p.value)}</span>,
                ],
              })),
              {
                isTotal: true,
                cells: [
                  'Total',
                  <span key="tc" style={{ fontFamily: BIGBOARD.fontMono }}>{thirdPartyLane?.count ?? 0}</span>,
                  <span key="tv" style={{ fontFamily: BIGBOARD.fontMono }}>{fmt$(thirdPartyLane?.value ?? 0)}</span>,
                ],
              },
            ]}
          />
        </BBCard>

        <BBCard title="Direct vs 3rd Party">
          <BBTable
            compact
            headers={[
              { label: 'Lane', align: 'left' },
              { label: 'Bookings', align: 'right', mono: true },
              { label: 'Share', align: 'right' },
              { label: 'Value', align: 'right', mono: true },
            ]}
            rows={[
              ...data.byLane.map(l => ({
                cells: [
                  <span key="n" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span
                      key="sw"
                      style={{
                        display: 'inline-block',
                        width: 8,
                        height: 8,
                        borderRadius: 2,
                        background: LANE_COLORS[l.lane] ?? BIGBOARD.inkBody,
                        flexShrink: 0,
                      }}
                    />
                    {l.lane}
                  </span>,
                  <span key="c" style={{ fontFamily: BIGBOARD.fontMono }}>{l.count}</span>,
                  <BBChip key="chip" variant={LANE_CHIP[l.lane] ?? 'mute'}>{l.pct}%</BBChip>,
                  <span key="v" style={{ fontFamily: BIGBOARD.fontMono }}>{fmt$(l.value)}</span>,
                ],
              })),
              {
                isTotal: true,
                cells: [
                  'Total',
                  <span key="tc" style={{ fontFamily: BIGBOARD.fontMono }}>{data.totalBookings}</span>,
                  '100%',
                  <span key="tv" style={{ fontFamily: BIGBOARD.fontMono }}>{fmt$(data.totalContractValue)}</span>,
                ],
              },
            ]}
          />
        </BBCard>
      </div>

      {/* Second row: region / product mix / financier */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16 }}>
        <BBCard title="Sales Region">
          <BBTable
            compact
            headers={[
              { label: 'Region', align: 'left' },
              { label: 'Bookings', align: 'right', mono: true },
              { label: 'Value', align: 'right', mono: true },
            ]}
            rows={[
              ...data.byRegion.map(r => ({
                cells: [
                  r.region,
                  <span key="c" style={{ fontFamily: BIGBOARD.fontMono }}>{r.count}</span>,
                  <span key="v" style={{ fontFamily: BIGBOARD.fontMono }}>{fmt$(r.value)}</span>,
                ],
              })),
              {
                isTotal: true,
                cells: [
                  'Total',
                  <span key="tc" style={{ fontFamily: BIGBOARD.fontMono }}>{data.totalBookings}</span>,
                  <span key="tv" style={{ fontFamily: BIGBOARD.fontMono }}>{fmt$(data.totalContractValue)}</span>,
                ],
              },
            ]}
          />
        </BBCard>

        <BBCard title="Product Mix">
          <BBTable
            compact
            headers={[
              { label: 'Mix', align: 'left' },
              { label: 'Count', align: 'right', mono: true },
              { label: 'Value', align: 'right', mono: true },
            ]}
            rows={[
              ...data.byProductMix.map(m => ({
                cells: [
                  m.mix,
                  <span key="c" style={{ fontFamily: BIGBOARD.fontMono }}>{m.count}</span>,
                  <span key="v" style={{ fontFamily: BIGBOARD.fontMono }}>{fmt$(m.value)}</span>,
                ],
              })),
              {
                isTotal: true,
                cells: [
                  'Total',
                  <span key="tc" style={{ fontFamily: BIGBOARD.fontMono }}>{data.totalBookings}</span>,
                  <span key="tv" style={{ fontFamily: BIGBOARD.fontMono }}>{fmt$(data.totalContractValue)}</span>,
                ],
              },
            ]}
          />
        </BBCard>

        <BBCard title="By Financier">
          <BBTable
            compact
            headers={[
              { label: 'Financier', align: 'left' },
              { label: 'Count', align: 'right', mono: true },
              { label: 'Value', align: 'right', mono: true },
            ]}
            rows={[
              ...data.byFinancier.map(f => ({
                cells: [
                  f.financier,
                  <span key="c" style={{ fontFamily: BIGBOARD.fontMono }}>{f.count}</span>,
                  <span key="v" style={{ fontFamily: BIGBOARD.fontMono }}>{fmt$(f.value)}</span>,
                ],
              })),
              {
                isTotal: true,
                cells: [
                  'Total',
                  <span key="tc" style={{ fontFamily: BIGBOARD.fontMono }}>{data.totalBookings}</span>,
                  <span key="tv" style={{ fontFamily: BIGBOARD.fontMono }}>{fmt$(data.totalContractValue)}</span>,
                ],
              },
            ]}
          />
        </BBCard>
      </div>

      {/* Full-width trend chart */}
      <BBCard
        title="Weekly Bookings by Type"
        titleRight={
          <span style={{ fontFamily: BIGBOARD.fontSans, fontSize: 12, color: BIGBOARD.inkBody }}>
            Last {data.weeklyTrend.length} weeks. Bars = total; lines = by lane.
          </span>
        }
      >
        <WeeklyTrendChart data={data.weeklyTrend} />
      </BBCard>
    </div>
  );
}
