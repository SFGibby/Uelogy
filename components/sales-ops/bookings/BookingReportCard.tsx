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
import React, { useState, type ReactNode } from 'react';

type DrillFilter =
  | { kind: 'financier'; value: string }
  | { kind: 'region';    value: string }
  | { kind: 'state';     value: string }
  | { kind: 'lane';      value: string }
  | { kind: 'epc';       value: string }
  | { kind: 'segment';   start: string; end: string; lane: string };

// Reverse lane key (combo chart uses direct/thirdParty/hvac/batteryOnly/solrite)
// → human-readable label for drilldown title + the dealer_channel / flag to filter on.
const SEG_TO_LABEL: Record<string, string> = {
  direct:      'Direct',
  thirdParty:  '3rd Party',
  hvac:        'HVAC',
  batteryOnly: 'Battery Only',
  solrite:     'Solrite',
};

// Display-only label scrubber for financier names. Keeps raw name for drilldown.
// "LightReach Finance" -> "LightReach"; "Sungage Finance" -> "Sungage";
// "EnFin Finance (TPO)" -> "EnFin (TPO)"; any "Concert *" -> "Propel".
function cleanFinancier(name: string): string {
  if (name.startsWith('Concert')) return 'Propel';
  return name.replace(/ Finance\b/g, '');
}

// Financier table label. Rep-sold Solrite (has a region) is always its own
// "Solrite Direct" row. Standalone Solrite (no region) shows as a separate
// "Solrite" row only when Include Solrite is on. Sam 2026-12-09: keep the two apart.
const STANDALONE_SOLRITE = 'Solrite (standalone)';
function financierLabel(financier: string): string {
  if (financier === STANDALONE_SOLRITE) return 'Solrite';
  if (financier === 'Solrite') return 'Solrite Direct';
  return cleanFinancier(financier);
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

interface BookingReportCardProps {
  data: BookingReportSummary;
  comboChart: ReactNode;
  windowLabel?: string;
  windowStart?: string; // YYYY-MM-DD; used to scope drilldown to the window
  windowEnd?: string;
}

// Pill-style on/off toggle used for Include Solrite, Include HVAC, etc.
// Matches the original inline styling so visuals are unchanged.
function IncludeToggle({
  label,
  checked,
  onChange,
  title,
}: {
  label: string;
  checked: boolean;
  onChange: () => void;
  title?: string;
}) {
  return (
    <span
      onClick={onChange}
      title={title}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        cursor: 'pointer',
        userSelect: 'none',
        fontFamily: BIGBOARD.fontSans,
        fontSize: 12,
        color: BIGBOARD.inkBody,
      }}
    >
      <span style={{
        display: 'inline-flex',
        alignItems: 'center',
        width: 30,
        height: 16,
        borderRadius: 8,
        background: checked ? BIGBOARD.accent : BIGBOARD.line,
        padding: '0 2px',
        transition: 'background 0.15s',
        flexShrink: 0,
      }}>
        <span style={{
          width: 12,
          height: 12,
          borderRadius: '50%',
          background: '#fff',
          transform: checked ? 'translateX(14px)' : 'translateX(0px)',
          transition: 'transform 0.15s',
          boxShadow: '0 1px 2px rgba(0,0,0,0.18)',
        }} />
      </span>
      {label}
    </span>
  );
}

// Compact breakdown: label + clickable count. Count is the drilldown trigger.
// Collapses to COLLAPSED_LIMIT rows. Expand state is lifted to the parent so
// all four breakdown cards expand/collapse together via a single shared toggle.
const COLLAPSED_LIMIT = 6;

function CompactBreakdown({
  title,
  rows,
  totalLabel,
  expanded,
}: {
  title: string;
  rows: Array<{ label: string; count: number; sub?: string; tag?: string; onClick: () => void }>;
  totalLabel: number;
  expanded: boolean;
}) {
  const visibleRows = expanded ? rows : rows.slice(0, COLLAPSED_LIMIT);

  return (
    <div style={{
      background: BIGBOARD.surface,
      border: `1px solid ${BIGBOARD.line}`,
      borderRadius: BIGBOARD.radiusCard,
      padding: '10px 12px',
      display: 'flex',
      flexDirection: 'column',
    }}>
      <div style={{
        fontFamily: BIGBOARD.fontMono,
        fontSize: 10,
        letterSpacing: '0.14em',
        textTransform: 'uppercase',
        color: BIGBOARD.inkSubtle,
        paddingBottom: 6,
        borderBottom: `1px solid ${BIGBOARD.line}`,
        marginBottom: 4,
      }}>
        {title}
      </div>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
        <div style={{ flex: 1 }}>
          {visibleRows.map((r, i) => (
            <div
              key={`${r.label}-${i}`}
              style={{
                display: 'flex',
                alignItems: 'baseline',
                justifyContent: 'space-between',
                gap: 10,
                padding: '4px 0',
                borderBottom: i === visibleRows.length - 1 ? 'none' : `1px solid ${BIGBOARD.line}`,
              }}
            >
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{
                  fontFamily: BIGBOARD.fontSans,
                  fontSize: 12,
                  color: BIGBOARD.ink,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}>
                  {r.label}
                  {r.tag && (
                    <span style={{ marginLeft: 6, fontSize: 11, color: BIGBOARD.inkSubtle }}>{r.tag}</span>
                  )}
                </div>
                {r.sub && (
                  <div style={{
                    fontFamily: BIGBOARD.fontMono,
                    fontSize: 9,
                    color: BIGBOARD.inkSubtle,
                    marginTop: 1,
                    letterSpacing: '0.02em',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}>
                    {r.sub}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={r.onClick}
                style={{
                  background: 'transparent',
                  border: 'none',
                  padding: '2px 4px',
                  cursor: 'pointer',
                  fontFamily: BIGBOARD.fontMono,
                  fontSize: 12,
                  color: BIGBOARD.accent,
                  fontWeight: 600,
                  lineHeight: 1,
                }}
                title={`Drill into ${r.label}`}
              >
                {r.count}
              </button>
            </div>
          ))}
        </div>
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          padding: '6px 0 0',
          marginTop: 4,
          borderTop: `1px solid ${BIGBOARD.lineHi}`,
          fontFamily: BIGBOARD.fontMono,
          fontSize: 11,
          color: BIGBOARD.inkSubtle,
          letterSpacing: '0.1em',
          textTransform: 'uppercase',
        }}>
          <span>Total</span>
          <span style={{ color: BIGBOARD.ink, fontWeight: 700 }}>{totalLabel}</span>
        </div>
      </div>
    </div>
  );
}

export default function BookingReportCard({ data, comboChart, windowLabel = 'This Window', windowStart, windowEnd }: BookingReportCardProps) {
  const directLane     = data.byLane.find(l => l.lane === 'Direct');
  const thirdPartyLane = data.byLane.find(l => l.lane === '3rd Party');
  const hvacLane       = data.byLane.find(l => l.lane === 'HVAC');

  const [includeSolrite, setIncludeSolrite] = useState(false);
  const [includeHvac, setIncludeHvac] = useState(false);
  const [breakdownExpanded, setBreakdownExpanded] = useState(false);

  const solriteCount = data.solriteCount ?? 0;
  const hvacCount    = data.hvacCount ?? (hvacLane?.count ?? 0);
  // Baseline total = Direct + 3rd Party (HVAC excluded unless toggled, Solrite excluded unless toggled).
  const baseTotal = data.totalBookings - hvacCount;
  const effectiveTotal =
    baseTotal
    + (includeHvac    ? hvacCount    : 0)
    + (includeSolrite ? solriteCount : 0);
  const pct = (n: number) => effectiveTotal > 0 ? Math.round((n / effectiveTotal) * 100) : 0;
  const directPct     = pct(directLane?.count ?? 0);
  const thirdPartyPct = pct(thirdPartyLane?.count ?? 0);
  const hvacPct       = pct(hvacCount);
  const solritePct    = pct(solriteCount);

  const isEmpty = effectiveTotal === 0;

  const [drill, setDrill] = useState<DrillFilter | null>(null);

  function openDrill(f: DrillFilter) {
    setDrill(f);
  }

  // Filter drilldown bookings. Non-segment drills respect the active window
  // (windowStart / windowEnd). Segment drills carry their own bucket range.
  const drillBookings = drill
    ? MOCK_BOOKINGS.filter(b => {
        if (drill.kind === 'segment') {
          if (b.date < drill.start || b.date > drill.end) return false;
          if (drill.lane === 'solrite') return b.financier === 'Solrite';
          if (drill.lane === 'batteryOnly') return b.is_battery_only && b.region !== 'Unassigned';
          const laneLabel = SEG_TO_LABEL[drill.lane];
          return b.region !== 'Unassigned' && b.dealer_channel === laneLabel && !b.is_battery_only;
        }
        // Scope to current window
        if (windowStart && b.date < windowStart) return false;
        if (windowEnd && b.date > windowEnd) return false;
        if (drill.kind === 'financier') {
          if (b.dealer_channel !== 'Direct') return false;
          if (b.region === 'Unassigned' && !(includeSolrite && b.financier === 'Solrite')) return false;
          const key = b.region === 'Unassigned' && b.financier === 'Solrite' ? STANDALONE_SOLRITE : b.financier;
          return financierLabel(key) === drill.value;
        }
        if (drill.kind === 'region')    return b.region === drill.value;
        if (drill.kind === 'state')     return b.state === drill.value;
        if (drill.kind === 'lane')      return b.dealer_channel === drill.value;
        if (drill.kind === 'epc')       return b.dealer_channel === '3rd Party' && ((b.epc ?? 'Unknown') === drill.value);
        return false;
      })
    : [];

  const drillTitle = drill
    ? drill.kind === 'financier' ? `Financier: ${drill.value}` :
      drill.kind === 'region'    ? `Region: ${drill.value}` :
      drill.kind === 'state'     ? `State: ${drill.value}` :
      drill.kind === 'lane'      ? `Channel: ${drill.value}` :
      drill.kind === 'epc'       ? `3rd Party EPC: ${drill.value}` :
      drill.kind === 'segment'   ? `${SEG_TO_LABEL[drill.lane] ?? drill.lane} on ${drill.start}${drill.start !== drill.end ? ` — ${drill.end}` : ''}` : ''
    : '';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>

      {/* Include toggles (Solrite, HVAC) stack above the KPI row */}
      {(solriteCount > 0 || hvacCount > 0) && (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
          {solriteCount > 0 && (
            <IncludeToggle
              label="Include Solrite"
              checked={includeSolrite}
              onChange={() => setIncludeSolrite(v => !v)}
              title="Adds Solrite to Total Bookings and shows a Solrite tile with share. Does not affect breakdowns."
            />
          )}
          {hvacCount > 0 && (
            <IncludeToggle
              label="Include HVAC"
              checked={includeHvac}
              onChange={() => setIncludeHvac(v => !v)}
              title="Adds HVAC to Total Bookings and shows the HVAC tile with share. Does not affect breakdowns."
            />
          )}
        </div>
      )}

      {/* KPI stat tile row -- count only, no revenue */}
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <BBStatTile
          label="Total Bookings"
          value={String(effectiveTotal)}
          style={{ flex: '1 1 140px' }}
        />
        <BBStatTile
          label="Direct"
          value={String(directLane?.count ?? 0)}
          delta={!isEmpty ? <BBChip variant="acc">{directPct}% share</BBChip> : undefined}
          style={{ flex: '1 1 120px' }}
        />
        <BBStatTile
          label="3rd Party"
          value={String(thirdPartyLane?.count ?? 0)}
          delta={!isEmpty ? <BBChip variant="good">{thirdPartyPct}% share</BBChip> : undefined}
          style={{ flex: '1 1 120px' }}
        />
        {includeHvac && (
          <BBStatTile
            label="HVAC"
            value={String(hvacCount)}
            delta={!isEmpty ? <BBChip variant="mute">{hvacPct}% share</BBChip> : undefined}
            style={{ flex: '1 1 120px' }}
          />
        )}
        {includeSolrite && (
          <BBStatTile
            label="Solrite"
            value={String(solriteCount)}
            delta={!isEmpty ? <BBChip variant="warn">{solritePct}% share</BBChip> : undefined}
            style={{ flex: '1 1 120px' }}
          />
        )}
      </div>

      {/* Breakdown cards -- hidden when no bookings for the window */}
      {isEmpty ? (
        <div style={{
          display: 'flex',
          justifyContent: 'center',
          padding: '12px 0',
        }}>
          <div style={{
            background: BIGBOARD.surface,
            border: `1px solid ${BIGBOARD.line}`,
            borderRadius: BIGBOARD.radiusCard,
            padding: '28px 36px',
            textAlign: 'center',
            maxWidth: 480,
          }}>
            <div style={{
              fontFamily: BIGBOARD.fontSans,
              fontSize: 15,
              fontWeight: 600,
              color: BIGBOARD.inkBody,
              marginBottom: 8,
            }}>
              No bookings yet {windowLabel === 'This Week' ? 'this week' : windowLabel === 'Last Week' ? 'last week' : `for ${windowLabel.toLowerCase()}`}
            </div>
            <div style={{
              fontFamily: BIGBOARD.fontSans,
              fontSize: 13,
              color: BIGBOARD.inkSubtle,
            }}>
              Switch to Last Week to see comparison, or check back when activity lands.
            </div>
          </div>
        </div>
      ) : (() => {
        // Financier rows: by default show region-attributed Direct financiers only
        // (standalone Solrite excluded). When Include Solrite is on, add a separate
        // Solrite row for the standalone deals; rep-sold stays "Solrite Direct".
        const financierRows = [...data.byFinancier];
        if (includeSolrite && solriteCount > 0) {
          financierRows.push({
            financier: STANDALONE_SOLRITE,
            count: solriteCount,
            value: 0,
            byState: data.solriteByState ?? [],
          });
          financierRows.sort((a, b) => b.count - a.count);
        }
        const financierTotal = financierRows.reduce((s, f) => s + f.count, 0);

        // State rows: by default region-attributed only (standalone Solrite excluded).
        // When Include Solrite is on, merge solriteByState counts into byState.
        let stateRows = data.byState;
        if (includeSolrite && solriteCount > 0 && data.solriteByState) {
          const merged = new Map<string, number>();
          for (const s of data.byState) merged.set(s.state, s.count);
          for (const s of data.solriteByState) {
            merged.set(s.state, (merged.get(s.state) ?? 0) + s.count);
          }
          stateRows = [...merged.entries()]
            .map(([state, count]) => ({ state, count }))
            .sort((a, b) => b.count - a.count);
        }
        const stateTotal = stateRows.reduce((s, x) => s + x.count, 0);

        const regionRows = data.byRegion.map(r => ({ label: r.region, count: r.count, onClick: () => openDrill({ kind: 'region', value: r.region }) }));
        // Merge rows that share a display name (e.g. Concert Finance +
        // Concert Propel -> Propel; LightReach + LightReach Finance).
        const finMerged = new Map<string, number>();
        for (const f of financierRows) {
          const label = financierLabel(f.financier);
          finMerged.set(label, (finMerged.get(label) ?? 0) + f.count);
        }
        const finRowsMapped = [...finMerged.entries()]
          .sort((a, b) => b[1] - a[1])
          .map(([label, count]) => ({
            label,
            count,
            onClick: () => openDrill({ kind: 'financier', value: label }),
          }));
        const epcRows = data.byEpc.map(e => ({ label: e.epc, count: e.count, onClick: () => openDrill({ kind: 'epc', value: e.epc }) }));
        // Solrite share per state, counted the same way as the row: Direct
        // lane, rep-sold Solrite always, standalone Solrite only when the
        // toggle is on. Shown as a light tag next to the state: "Solrite" when
        // the whole row is Solrite, "N Solrite" when only part of it is.
        const solriteByStateInView = new Map<string, number>();
        for (const b of MOCK_BOOKINGS) {
          if (b.financier !== 'Solrite' || b.dealer_channel !== 'Direct') continue;
          if (windowStart && b.date < windowStart) continue;
          if (windowEnd && b.date > windowEnd) continue;
          if (b.region === 'Unassigned' && !includeSolrite) continue;
          const st = b.state || 'Unknown';
          solriteByStateInView.set(st, (solriteByStateInView.get(st) ?? 0) + 1);
        }
        const stRows = stateRows.map(s => {
          const sol = solriteByStateInView.get(s.state) ?? 0;
          const tag = sol === 0 ? undefined : sol >= s.count ? 'Solrite' : `${sol} Solrite`;
          return { label: s.state, count: s.count, tag, onClick: () => openDrill({ kind: 'state', value: s.state }) };
        });

        // Max hidden rows across all four cards -- drives the shared toggle label
        const hiddenMax = Math.max(
          Math.max(0, regionRows.length - COLLAPSED_LIMIT),
          Math.max(0, finRowsMapped.length - COLLAPSED_LIMIT),
          Math.max(0, epcRows.length - COLLAPSED_LIMIT),
          Math.max(0, stRows.length - COLLAPSED_LIMIT),
        );
        const anyCanExpand = hiddenMax > 0;

        return (
        <div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(160px, 100%), 1fr))', gap: 12, alignItems: 'stretch' }}>
            <CompactBreakdown
              title="Division"
              rows={regionRows}
              totalLabel={data.totalBookings}
              expanded={breakdownExpanded}
            />

            <CompactBreakdown
              title="Financier"
              rows={finRowsMapped}
              totalLabel={financierTotal}
              expanded={breakdownExpanded}
            />

            <CompactBreakdown
              title="3rd Party by EPC"
              rows={epcRows}
              totalLabel={data.byEpc.reduce((s, e) => s + e.count, 0)}
              expanded={breakdownExpanded}
            />

            <CompactBreakdown
              title="State"
              rows={stRows}
              totalLabel={stateTotal}
              expanded={breakdownExpanded}
            />
          </div>

          {anyCanExpand && (
            <div style={{ display: 'flex', justifyContent: 'center', marginTop: 10 }}>
              <button
                type="button"
                onClick={() => setBreakdownExpanded(v => !v)}
                style={{
                  background: 'transparent',
                  border: `1px solid ${BIGBOARD.line}`,
                  borderRadius: 999,
                  padding: '4px 14px',
                  cursor: 'pointer',
                  fontFamily: BIGBOARD.fontMono,
                  fontSize: 10,
                  letterSpacing: '0.08em',
                  textTransform: 'uppercase',
                  color: BIGBOARD.accent,
                  fontWeight: 600,
                }}
              >
                {breakdownExpanded ? 'Show less' : `Show ${hiddenMax} more`}
              </button>
            </div>
          )}
        </div>
        );
      })()}

      {/* Full-width combo chart (passed in from page). Inject onSegmentClick
          so bar clicks open the drilldown scoped to that bucket + lane,
          and pass includeSolrite + includeHvac so the top KPI-row toggles
          also drive the chart. */}
      {React.isValidElement(comboChart)
        ? React.cloneElement(comboChart as React.ReactElement<{ onSegmentClick?: (start: string, end: string, lane: string) => void; includeSolrite?: boolean; includeHvac?: boolean }>, {
            onSegmentClick: (start: string, end: string, lane: string) =>
              openDrill({ kind: 'segment', start, end, lane }),
            includeSolrite,
            includeHvac,
          })
        : comboChart}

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
