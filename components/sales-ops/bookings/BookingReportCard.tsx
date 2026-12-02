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
import { MOCK_BOOKINGS } from '../../../lib/sales-ops/fake-bookings-data';
import BookingsDrilldownDrawer from './BookingsDrilldownDrawer';
import { useState, type ReactNode } from 'react';

type DrillFilter =
  | { kind: 'financier'; value: string }
  | { kind: 'region';    value: string }
  | { kind: 'state';     value: string }
  | { kind: 'lane';      value: string };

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

  const [drill, setDrill] = useState<DrillFilter | null>(null);

  function openDrill(f: DrillFilter) {
    setDrill(f);
  }

  const drillBookings = drill
    ? MOCK_BOOKINGS.filter(b => {
        if (drill.kind === 'financier') return b.financier === drill.value;
        if (drill.kind === 'region')    return b.region === drill.value;
        if (drill.kind === 'state')     return b.state === drill.value;
        if (drill.kind === 'lane')      return b.dealer_channel === drill.value;
        return false;
      })
    : [];

  const drillTitle = drill
    ? drill.kind === 'financier' ? `Financier: ${drill.value}` :
      drill.kind === 'region'    ? `Region: ${drill.value}` :
      drill.kind === 'state'     ? `State: ${drill.value}` :
      drill.kind === 'lane'      ? `Channel: ${drill.value}` : ''
    : '';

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
                  <button
                    key="s"
                    type="button"
                    onClick={() => openDrill({ kind: 'state', value: s.state })}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      padding: 0,
                      textAlign: 'left',
                      cursor: 'pointer',
                      font: 'inherit',
                      color: BIGBOARD.accent,
                      textDecoration: 'underline',
                      textDecorationStyle: 'dotted',
                      fontFamily: BIGBOARD.fontSans,
                    }}
                  >
                    {s.state}
                  </button>,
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
                  <button
                    key="n"
                    type="button"
                    onClick={() => openDrill({ kind: 'lane', value: l.lane })}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      padding: 0,
                      textAlign: 'left',
                      cursor: 'pointer',
                      font: 'inherit',
                      color: BIGBOARD.accent,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      textDecoration: 'underline',
                      textDecorationStyle: 'dotted',
                    }}
                  >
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
                  </button>,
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
                  <button
                    key="r"
                    type="button"
                    onClick={() => openDrill({ kind: 'region', value: r.region })}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      padding: 0,
                      textAlign: 'left',
                      cursor: 'pointer',
                      color: BIGBOARD.accent,
                      textDecoration: 'underline',
                      textDecorationStyle: 'dotted',
                      font: 'inherit',
                    }}
                  >
                    {r.region}
                  </button>,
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
                    <button
                      key="f"
                      type="button"
                      onClick={() => openDrill({ kind: 'financier', value: f.financier })}
                      style={{
                        background: 'transparent',
                        border: 'none',
                        padding: 0,
                        textAlign: 'left',
                        cursor: 'pointer',
                        color: 'inherit',
                        font: 'inherit',
                        width: '100%',
                      }}
                    >
                      <div style={{ color: BIGBOARD.accent, textDecoration: 'underline', textDecorationStyle: 'dotted' }}>
                        {f.financier}
                      </div>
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
                    </button>,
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

      {/* Drilldown drawer */}
      <BookingsDrilldownDrawer
        open={drill !== null}
        onClose={() => setDrill(null)}
        title={drillTitle}
        subtitle={`${data.quarter.replace('-', ' ')} bookings`}
        bookings={drillBookings}
      />
    </div>
  );
}
