'use client';

// BookingReportCard -- Big Board skin
// Visual language from booking report V2.html + win-sales-bookings-vs-forecast-r4.
// Light paper, hairline borders, Arial/sans headers, monospace numerics.
//
// What was removed:
//   - Revenue / Contract Value tiles and columns (change A1)
//   - Product Mix section/chart (change A3)
//   - "Weekly Bookings by Type" chart (change A4) -- replaced by BookingComboChart
//
// combo chart is passed in as a prop and rendered as the final section.

import type { BookingReportSummary } from '../../../lib/sales-ops/booking-aggregates';
import { BIGBOARD } from '../../../lib/sales-ops/reporting-design';
import { BBCard, BBStatTile, BBTable, BBChip } from '../reporting/primitives';
import type { BigBoardChipVariant } from '../../../lib/sales-ops/reporting-design';
import type { ReactNode } from 'react';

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

interface BookingReportCardProps {
  data: BookingReportSummary;
  comboChart: ReactNode;
}

export default function BookingReportCard({ data, comboChart }: BookingReportCardProps) {
  const directLane     = data.byLane.find(l => l.lane === 'Direct');
  const thirdPartyLane = data.byLane.find(l => l.lane === '3rd Party');
  const hvacLane       = data.byLane.find(l => l.lane === 'HVAC');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>

      {/* KPI stat tile row -- count only, no revenue */}
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <BBStatTile
          label="Total Bookings"
          value={String(data.totalBookings)}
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
            ]}
            rows={[
              ...data.byPartner.map(p => ({
                cells: [
                  <span key="n" style={{ fontFamily: BIGBOARD.fontSans, color: BIGBOARD.ink }}>{p.partner}</span>,
                  <span key="c" style={{ fontFamily: BIGBOARD.fontMono }}>{p.count}</span>,
                ],
              })),
              {
                isTotal: true,
                cells: [
                  'Total',
                  <span key="tc" style={{ fontFamily: BIGBOARD.fontMono }}>{thirdPartyLane?.count ?? 0}</span>,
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
                ],
              })),
              {
                isTotal: true,
                cells: [
                  'Total',
                  <span key="tc" style={{ fontFamily: BIGBOARD.fontMono }}>{data.totalBookings}</span>,
                  '100%',
                ],
              },
            ]}
          />
        </BBCard>
      </div>

      {/* Second row: region / financier (Product Mix removed) */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
        <BBCard title="Sales Region">
          <BBTable
            compact
            headers={[
              { label: 'Region', align: 'left' },
              { label: 'Bookings', align: 'right', mono: true },
            ]}
            rows={[
              ...data.byRegion.map(r => ({
                cells: [
                  r.region,
                  <span key="c" style={{ fontFamily: BIGBOARD.fontMono }}>{r.count}</span>,
                ],
              })),
              {
                isTotal: true,
                cells: [
                  'Total',
                  <span key="tc" style={{ fontFamily: BIGBOARD.fontMono }}>{data.totalBookings}</span>,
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
            ]}
            rows={[
              ...data.byFinancier.map(f => {
                const stateStr = f.byState
                  .map(s => `${s.state} ${s.count}`)
                  .join(' · ');
                return {
                  cells: [
                    <div key="f">
                      <div>{f.financier}</div>
                      {stateStr && (
                        <div style={{
                          fontFamily: BIGBOARD.fontMono,
                          fontSize: 10,
                          color: BIGBOARD.inkSubtle,
                          marginTop: 2,
                          letterSpacing: '0.02em',
                        }}>
                          {stateStr}
                        </div>
                      )}
                    </div>,
                    <span key="c" style={{ fontFamily: BIGBOARD.fontMono }}>{f.count}</span>,
                  ],
                };
              }),
              {
                isTotal: true,
                cells: [
                  'Total',
                  <span key="tc" style={{ fontFamily: BIGBOARD.fontMono }}>
                    {data.byFinancier.reduce((s, f) => s + f.count, 0)}
                  </span>,
                ],
              },
            ]}
          />
        </BBCard>
      </div>

      {/* Full-width combo chart (passed in from page) */}
      {comboChart}
    </div>
  );
}
