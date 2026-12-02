'use client';

// BookingComboChart -- line + stacked bar combo chart (pure SVG, no library)
// X axis: days (week view) or weeks (month/quarter view)
// Stacked bars: Direct / 3rd Party / HVAC / Battery Only
// Goal line: dashed, lighter  |  Actual line: solid, BIGBOARD.accent
//
// Day view (week window):
//   Goal = weekly_forecast / 5 for Mon-Fri; 0 on Sat-Sun.
//   The goal line renders as connected flat segments on workdays only.
//   Weekend slots have goal = 0 so the line dips to baseline, making it
//   clear no daily goal applies on those days.
//
// Week view (month/quarter window):
//   Goal = sum of all-region weekly forecasts for each week bucket.
//
// Enhancement 1: Per-segment hover tooltip on stacked bars.
//   Each rect has onMouseEnter/Leave. Hovered segment opacity = 1 with white stroke.
//   Non-hovered segments dim to 0.65. Tooltip floats near cursor.
//
// Enhancement 2: Solrite toggle.
//   Off by default. When on, adds Solrite count on top of each bar (violet segment)
//   and updates the actual line and effective totals for the chart only.
//   Does not affect KPI tiles, region/financier tables, or ForecastTable.

import { useState, useRef, useCallback, useEffect } from 'react';
import type { ComboChartBucket } from '../../../lib/sales-ops/booking-aggregates';
import { BIGBOARD } from '../../../lib/sales-ops/reporting-design';
import { BBCard } from '../reporting/primitives';

// Solrite violet -- distinct from Direct (#0B2E59), 3rd Party (#00897B),
// HVAC (#6D7F99), Battery Only (#B45309). Tune here if needed.
const SOLRITE_COLOR = '#6b46c1';

const LANE_COLORS = {
  direct:      BIGBOARD.lnDirect,     // '#0B2E59'
  thirdParty:  BIGBOARD.lnSunder,     // '#00897B'
  hvac:        BIGBOARD.lnHvac,       // '#6D7F99'
  batteryOnly: BIGBOARD.lnBattery,    // '#B45309'
} as const;

type LaneKey = keyof typeof LANE_COLORS;
const LANE_LABELS: Record<LaneKey, string> = {
  direct:      'Direct',
  thirdParty:  '3rd Party',
  hvac:        'HVAC',
  batteryOnly: 'Battery Only',
};
const LANE_ORDER: LaneKey[] = ['direct', 'thirdParty', 'hvac', 'batteryOnly'];

// All segment keys including the optional Solrite segment
type SegKey = LaneKey | 'solrite';

interface HoverState {
  bucketIdx: number;
  segKey: SegKey;
  label: string;
  count: number;
  bucketLabel: string;
  x: number; // px within container
  y: number; // px within container
}

// Region chip palette: 6 distinct colors for region-filtered bars.
// Chosen to differ from lane colors and from each other.
const REGION_PALETTE = [
  '#0E5A8A', // deep blue
  '#1A7C5F', // deep teal
  '#7B3D00', // brown-orange
  '#5B2D8E', // purple
  '#8B1A1A', // deep red
  '#1B6B3A', // forest green
];

interface BookingComboChartProps {
  data: ComboChartBucket[];
  viewLabel: string; // "This Week" | "This Month" | "This Quarter"
  regionGoals: Record<string, number>;   // per-region daily (or weekly) goal
  availableRegions: string[];            // chips to render
  onSegmentClick?: (bucketStart: string, bucketEnd: string, lane: SegKey) => void;
}

// Returns true when the bucket is a weekend day (goal = 0 and label is Sat/Sun)
function isWeekendBucket(d: ComboChartBucket): boolean {
  return d.goal === 0 && (d.label === 'Sat' || d.label === 'Sun');
}

// Local-date YYYY-MM-DD (not UTC)
function todayLocal(): string {
  const n = new Date();
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`;
}

export default function BookingComboChart({ data, viewLabel, regionGoals, availableRegions, onSegmentClick }: BookingComboChartProps) {
  const [hover, setHover] = useState<HoverState | null>(null);
  const [includeSolrite, setIncludeSolrite] = useState(false);
  // null = all regions; Set = filtered subset
  const [selectedRegions, setSelectedRegions] = useState<Set<string> | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Reset region selection when the view changes (This Week -> Last Week, etc.)
  useEffect(() => {
    setSelectedRegions(null);
  }, [viewLabel]);

  // Toggle a single region chip on/off
  function toggleRegion(region: string) {
    setSelectedRegions(prev => {
      if (prev === null) {
        // All -> pick just this one
        return new Set([region]);
      }
      const next = new Set(prev);
      if (next.has(region)) {
        next.delete(region);
        return next.size === 0 ? null : next;
      } else {
        next.add(region);
        return next;
      }
    });
  }

  if (!data.length) return null;

  const isDayView = data.length === 7 && data[0].label === 'Mon';

  // In the current-week day view, hide actual rendering for buckets after today.
  // Last-week view: all 7 days are in the past, nothing to trim.
  const today = todayLocal();
  const isCurrentWeekView = isDayView && data[0].startDate <= today && today <= data[data.length - 1].endDate;
  const isFuture = (d: ComboChartBucket) => isCurrentWeekView && d.startDate > today;

  // Raw actual per bucket before solrite: filtered by selected regions when active
  const regionActual = (b: ComboChartBucket): number => {
    if (selectedRegions === null) return b.actual;
    let sum = 0;
    for (const r of selectedRegions) {
      sum += b.byRegion[r] ?? 0;
    }
    return sum;
  };

  // Effective actual per bucket: add solrite when toggle is on (only in all-region mode)
  const effectiveActual = (b: ComboChartBucket) => {
    const base = regionActual(b);
    return (includeSolrite && selectedRegions === null) ? base + b.solrite : base;
  };

  // Goal per bucket when region filter is active: sum per-region daily goals.
  // When all regions: use the existing bucket.goal (computed server-side from forecast total).
  const effectiveGoal = (b: ComboChartBucket): number => {
    if (selectedRegions === null) return b.goal;
    // For week view (day buckets): regionGoals holds daily goal; skip weekends (goal=0 days)
    if (b.goal === 0 && isDayView) return 0; // preserve weekend zero
    let sum = 0;
    for (const r of selectedRegions) {
      sum += regionGoals[r] ?? 0;
    }
    // Week view: b.goal already represents a weekly bucket; we scale the region
    // goals proportionally. regionGoals already holds the right grain (daily or weekly)
    // from fetchRegionGoals, so just sum.
    return sum;
  };

  // Determine whether there are any actuals or goals to render
  const hasAnyActual = data.some(b => effectiveActual(b) > 0);
  const hasAnyGoal = data.some(b => effectiveGoal(b) > 0);

  const W = 860;
  const H = 220;
  const PAD = { top: 24, right: 130, bottom: 40, left: 44 };
  const chartW = W - PAD.left - PAD.right;
  const chartH = H - PAD.top - PAD.bottom;

  const maxVal = Math.max(...data.map(d => Math.max(effectiveActual(d), effectiveGoal(d))), 1);
  const yMax = Math.ceil(maxVal / 5) * 5 + 2;
  const yTickCount = 5;
  const yTicks = Array.from({ length: yTickCount + 1 }, (_, i) => Math.round((yMax / yTickCount) * i));

  const slotW = chartW / data.length;
  const barW = Math.max(4, slotW * 0.55);

  const X = (i: number) => PAD.left + i * slotW + slotW / 2;
  const Y = (v: number) => PAD.top + chartH - (v / yMax) * chartH;

  // Mouse enter handler: calculates tooltip position relative to container
  const handleSegEnter = useCallback((
    e: React.MouseEvent<SVGRectElement>,
    bucketIdx: number,
    segKey: SegKey,
    label: string,
    count: number,
    bucketLabel: string,
  ) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    setHover({
      bucketIdx,
      segKey,
      label,
      count,
      bucketLabel,
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    });
  }, []);

  const handleSegLeave = useCallback(() => {
    setHover(null);
  }, []);

  // Build stacked bar segments with hover support.
  // When region filter is active: one segment per selected region, colored by palette.
  // When all regions: original lane-split stacking.
  function stackedSegments(d: ComboChartBucket, i: number) {
    const segs: React.ReactNode[] = [];
    let baseY = PAD.top + chartH;

    if (selectedRegions !== null) {
      // Region-filter mode: one segment per selected region
      const regionList = [...selectedRegions].sort();
      for (let ri = 0; ri < regionList.length; ri++) {
        const region = regionList[ri];
        const count = d.byRegion[region] ?? 0;
        if (!count) continue;
        const segH = (count / yMax) * chartH;
        const color = REGION_PALETTE[ri % REGION_PALETTE.length];
        const segKey = `region:${region}` as SegKey;
        const isHovered = hover?.bucketIdx === i && hover?.segKey === segKey;
        const anyHovered = hover !== null;
        const opacity = anyHovered ? (isHovered ? 1 : 0.65) : 0.82;
        segs.push(
          <rect
            key={region}
            x={X(i) - barW / 2}
            y={baseY - segH}
            width={barW}
            height={segH}
            fill={color}
            opacity={opacity}
            stroke={isHovered ? '#ffffff' : 'none'}
            strokeWidth={isHovered ? 1 : 0}
            style={{ cursor: 'default' }}
            onMouseEnter={e => handleSegEnter(e, i, segKey, region, count, d.label)}
            onMouseLeave={handleSegLeave}
          />
        );
        baseY -= segH;
      }
      return segs;
    }

    // All-regions mode: original lane-split stacking
    for (const key of LANE_ORDER) {
      const count = d[key];
      if (!count) continue;
      const segH = (count / yMax) * chartH;
      const isHovered = hover?.bucketIdx === i && hover?.segKey === key;
      const anyHovered = hover !== null;
      const opacity = anyHovered ? (isHovered ? 1 : 0.65) : 0.78;
      segs.push(
        <rect
          key={key}
          x={X(i) - barW / 2}
          y={baseY - segH}
          width={barW}
          height={segH}
          fill={LANE_COLORS[key]}
          opacity={opacity}
          stroke={isHovered ? '#ffffff' : 'none'}
          strokeWidth={isHovered ? 1 : 0}
          style={{ cursor: onSegmentClick ? 'pointer' : 'default' }}
          onMouseEnter={e => handleSegEnter(e, i, key, LANE_LABELS[key], count, d.label)}
          onMouseLeave={handleSegLeave}
          onClick={() => onSegmentClick?.(d.startDate, d.endDate, key)}
        />
      );
      baseY -= segH;
    }

    // Solrite segment on top (only when toggle is on and no region filter)
    if (includeSolrite && d.solrite > 0) {
      const count = d.solrite;
      const segH = (count / yMax) * chartH;
      const isHovered = hover?.bucketIdx === i && hover?.segKey === 'solrite';
      const anyHovered = hover !== null;
      const opacity = anyHovered ? (isHovered ? 1 : 0.65) : 0.78;
      segs.push(
        <rect
          key="solrite"
          x={X(i) - barW / 2}
          y={baseY - segH}
          width={barW}
          height={segH}
          fill={SOLRITE_COLOR}
          opacity={opacity}
          stroke={isHovered ? '#ffffff' : 'none'}
          strokeWidth={isHovered ? 1 : 0}
          style={{ cursor: onSegmentClick ? 'pointer' : 'default' }}
          onMouseEnter={e => handleSegEnter(e, i, 'solrite', 'Solrite', count, d.label)}
          onMouseLeave={handleSegLeave}
          onClick={() => onSegmentClick?.(d.startDate, d.endDate, 'solrite')}
        />
      );
    }

    return segs;
  }

  // Build goal line path segments.
  function goalPathSegments(): React.ReactNode {
    if (!isDayView) {
      const pts = data.map((d, i) => `${X(i)},${Y(effectiveGoal(d))}`).join(' ');
      return (
        <polyline
          points={pts}
          fill="none"
          stroke={BIGBOARD.accentAlt}
          strokeWidth={2}
          strokeDasharray="5 3"
          strokeLinejoin="round"
          opacity={0.75}
        />
      );
    }

    const workdayIndices = data
      .map((d, i) => ({ d, i }))
      .filter(({ d }) => !isWeekendBucket(d));

    if (workdayIndices.length === 0) return null;

    let path = '';
    let inRun = false;
    for (const { d, i } of workdayIndices) {
      if (!inRun) {
        path += `M ${X(i)},${Y(effectiveGoal(d))} `;
        inRun = true;
      } else {
        path += `L ${X(i)},${Y(effectiveGoal(d))} `;
      }
    }

    return (
      <path
        d={path.trim()}
        fill="none"
        stroke={BIGBOARD.accentAlt}
        strokeWidth={2}
        strokeDasharray="5 3"
        strokeLinejoin="round"
        opacity={0.75}
      />
    );
  }

  // Goal dots: only on workdays (non-zero goal).
  // Hover a dot to see cumulative goal + cumulative actual up to that bucket.
  function goalDots(): React.ReactNode[] {
    let cumGoal = 0;
    let cumActual = 0;
    return data
      .map((d, i) => {
        if (isDayView && isWeekendBucket(d)) return null;
        cumGoal += effectiveGoal(d);
        cumActual += effectiveActual(d);
        const capturedCumGoal = cumGoal;
        const capturedCumActual = cumActual;
        return (
          <circle
            key={i}
            cx={X(i)}
            cy={Y(effectiveGoal(d))}
            r={5}
            fill={BIGBOARD.accentAlt}
            opacity={0.75}
            style={{ cursor: 'help' }}
            onMouseEnter={e => {
              const rect = containerRef.current?.getBoundingClientRect();
              if (!rect) return;
              const cumGoalRounded = Math.round(capturedCumGoal * 10) / 10;
              setHover({
                bucketIdx: i,
                segKey: 'solrite', // reused for label rendering, overridden by label/count below
                label: `Cumulative by ${d.label}`,
                count: capturedCumActual,
                bucketLabel: `Goal to date: ${cumGoalRounded} -- Actual: ${capturedCumActual}`,
                x: e.clientX - rect.left,
                y: e.clientY - rect.top,
              });
            }}
            onMouseLeave={handleSegLeave}
          />
        );
      })
      .filter(Boolean) as React.ReactNode[];
  }

  // Actual line path -- uses effectiveActual. Stops at today in current-week view.
  const actualPts = data
    .map((d, i) => (isFuture(d) ? null : `${X(i)},${Y(effectiveActual(d))}`))
    .filter(Boolean)
    .join(' ');

  // Tooltip text for the ? icon explaining the chart
  const chartTooltip = [
    `Bars = stacked by booking type (Direct, 3rd Party, HVAC, Battery Only).`,
    `Actual line = total bookings per ${isDayView ? 'day' : 'week'}.`,
    `Goal line = pro-rated booking target.`,
    isDayView ? 'Goal = weekly forecast / 5 workdays. No goal on weekends.' : 'Goal = sum of all-region weekly forecasts per bucket.',
  ].join(' ');

  // Legend rows: when region filter active, show selected regions with palette colors.
  // When all-regions, show lane split + optional solrite.
  const legendLanes = includeSolrite
    ? [...LANE_ORDER, 'solrite' as const]
    : [...LANE_ORDER];

  return (
    <BBCard
      title={
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          Bookings vs Goal
          <span
            title={chartTooltip}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: 15,
              height: 15,
              borderRadius: '50%',
              border: `1px solid ${BIGBOARD.lineHi}`,
              fontFamily: BIGBOARD.fontSans,
              fontSize: 10,
              color: BIGBOARD.inkBody,
              cursor: 'help',
              opacity: 0.7,
              marginTop: 1,
            }}
          >
            ?
          </span>
        </span>
      }
      titleRight={
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
          <span style={{ fontFamily: BIGBOARD.fontSans, fontSize: 12, color: BIGBOARD.inkBody }}>
            {viewLabel}. Bars = by type. Lines = actual vs goal.
          </span>
          {/* Solrite toggle */}
          <span
            title="Adds Solrite bookings to the bars for an at-a-glance check. Does not affect region tables or breakdowns."
            style={{ display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer', userSelect: 'none' }}
            onClick={() => setIncludeSolrite(v => !v)}
          >
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                width: 30,
                height: 16,
                borderRadius: 8,
                background: includeSolrite ? BIGBOARD.accent : BIGBOARD.line,
                padding: '0 2px',
                transition: 'background 0.15s',
                flexShrink: 0,
              }}
            >
              <span
                style={{
                  width: 12,
                  height: 12,
                  borderRadius: '50%',
                  background: '#fff',
                  transform: includeSolrite ? 'translateX(14px)' : 'translateX(0px)',
                  transition: 'transform 0.15s',
                  boxShadow: '0 1px 2px rgba(0,0,0,0.18)',
                }}
              />
            </span>
            <span style={{ fontFamily: BIGBOARD.fontSans, fontSize: 11, color: BIGBOARD.inkBody }}>
              Include Solrite
            </span>
          </span>
        </span>
      }
    >
      {/* Region filter chip row -- only shown when there are regions to filter */}
      {availableRegions.length > 0 && (
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 6,
            padding: '0 0 10px 0',
            alignItems: 'center',
          }}
        >
          {/* "All" chip */}
          <button
            onClick={() => setSelectedRegions(null)}
            style={{
              padding: '3px 10px',
              borderRadius: 12,
              border: `1px solid ${selectedRegions === null ? BIGBOARD.accent : BIGBOARD.lineHi}`,
              background: selectedRegions === null ? BIGBOARD.accent : 'transparent',
              color: selectedRegions === null ? '#fff' : BIGBOARD.inkBody,
              fontFamily: BIGBOARD.fontSans,
              fontSize: 11,
              fontWeight: selectedRegions === null ? 700 : 400,
              cursor: 'pointer',
              lineHeight: 1.4,
              transition: 'background 0.12s, border-color 0.12s, color 0.12s',
            }}
          >
            All
          </button>
          {availableRegions.map(region => {
            const isActive = selectedRegions !== null && selectedRegions.has(region);
            return (
              <button
                key={region}
                onClick={() => toggleRegion(region)}
                style={{
                  padding: '3px 10px',
                  borderRadius: 12,
                  border: `1px solid ${isActive ? BIGBOARD.accent : BIGBOARD.lineHi}`,
                  background: isActive ? BIGBOARD.accentBg : 'transparent',
                  color: isActive ? BIGBOARD.accent : BIGBOARD.inkBody,
                  fontFamily: BIGBOARD.fontSans,
                  fontSize: 11,
                  fontWeight: isActive ? 600 : 400,
                  cursor: 'pointer',
                  lineHeight: 1.4,
                  transition: 'background 0.12s, border-color 0.12s, color 0.12s',
                }}
              >
                {region}
              </button>
            );
          })}
        </div>
      )}
      <div ref={containerRef} style={{ overflowX: 'auto', position: 'relative' }}>
        <svg
          width={W}
          height={H}
          style={{ display: 'block', maxWidth: '100%' }}
          aria-label={`Bookings vs goal chart, ${viewLabel}`}
          onMouseLeave={handleSegLeave}
        >
          {/* Y grid + labels */}
          {yTicks.map(v => (
            <g key={v}>
              <line
                x1={PAD.left} x2={W - PAD.right}
                y1={Y(v)} y2={Y(v)}
                stroke={BIGBOARD.line}
                strokeWidth={1}
              />
              <text
                x={PAD.left - 8}
                y={Y(v) + 4}
                textAnchor="end"
                fill={BIGBOARD.inkBody}
                fontSize={11}
                fontFamily={BIGBOARD.fontMono}
              >
                {v}
              </text>
            </g>
          ))}

          {/* Weekend + future-day shading in day view */}
          {isDayView && data.map((d, i) => (isWeekendBucket(d) || isFuture(d)) ? (
            <rect
              key={`shade-${i}`}
              x={PAD.left + i * slotW}
              y={PAD.top}
              width={slotW}
              height={chartH}
              fill={BIGBOARD.line}
              opacity={isFuture(d) ? 0.15 : 0.25}
            />
          ) : null)}

          {/* Stacked bars -- only when there are actuals, skip future buckets */}
          {hasAnyActual && data.map((d, i) => isFuture(d) ? null : (
            <g key={i}>
              {stackedSegments(d, i)}
            </g>
          ))}

          {/* Goal line + dots -- only when there are actuals AND goal data */}
          {hasAnyActual && hasAnyGoal && goalPathSegments()}
          {hasAnyActual && hasAnyGoal && goalDots()}

          {/* Actual line (solid) -- uses effectiveActual */}
          {hasAnyActual && (
            <polyline
              points={actualPts}
              fill="none"
              stroke={BIGBOARD.accent}
              strokeWidth={2.5}
              strokeLinejoin="round"
            />
          )}
          {hasAnyActual && data.map((d, i) => isFuture(d) ? null : (
            <circle
              key={i}
              cx={X(i)}
              cy={Y(effectiveActual(d))}
              r={3.5}
              fill={BIGBOARD.accent}
            />
          ))}

          {/* Total value above actual dot */}
          {hasAnyActual && data.map((d, i) => (!isFuture(d) && effectiveActual(d) > 0) && (
            <text
              key={i}
              x={X(i)}
              y={Y(effectiveActual(d)) - 6}
              textAnchor="middle"
              fill={BIGBOARD.ink}
              fontSize={11}
              fontFamily={BIGBOARD.fontMono}
              fontWeight="700"
            >
              {effectiveActual(d)}
            </text>
          ))}

          {/* No-actuals overlay message */}
          {!hasAnyActual && (
            <text
              x={PAD.left + chartW / 2}
              y={PAD.top + chartH / 2}
              textAnchor="middle"
              dominantBaseline="middle"
              fill={BIGBOARD.inkBody}
              fontSize={13}
              fontFamily={BIGBOARD.fontSans}
              opacity={0.65}
            >
              No bookings yet in this window.
            </text>
          )}

          {/* X axis labels */}
          {data.map((d, i) => (
            <text
              key={i}
              x={X(i)}
              y={H - 6}
              textAnchor="middle"
              fill={BIGBOARD.inkBody}
              fontSize={11}
              fontFamily={BIGBOARD.fontMono}
              opacity={isDayView && (isWeekendBucket(d) || isFuture(d)) ? 0.45 : 1}
            >
              {d.label}
            </text>
          ))}

          {/* Legend -- right side */}
          <g transform={`translate(${W - PAD.right + 12}, ${PAD.top})`}>
            <line x1={0} y1={5} x2={14} y2={5} stroke={BIGBOARD.accent} strokeWidth={2.5} opacity={hasAnyActual ? 1 : 0.35} />
            <circle cx={7} cy={5} r={3} fill={BIGBOARD.accent} opacity={hasAnyActual ? 1 : 0.35} />
            <text x={18} y={9} fill={BIGBOARD.inkBody} fontSize={12} fontFamily={BIGBOARD.fontSans} opacity={hasAnyActual ? 1 : 0.35}>Actual</text>
          </g>
          <g transform={`translate(${W - PAD.right + 12}, ${PAD.top + 20})`}>
            <line x1={0} y1={5} x2={14} y2={5} stroke={BIGBOARD.accentAlt} strokeWidth={2} strokeDasharray="4 2" opacity={hasAnyActual && hasAnyGoal ? 0.75 : 0.25} />
            <circle cx={7} cy={5} r={2.5} fill={BIGBOARD.accentAlt} opacity={hasAnyActual && hasAnyGoal ? 0.75 : 0.25} />
            <text x={18} y={9} fill={BIGBOARD.inkBody} fontSize={12} fontFamily={BIGBOARD.fontSans} opacity={hasAnyActual && hasAnyGoal ? 1 : 0.3}>Goal</text>
          </g>
          {selectedRegions !== null ? (
            // Region-filter legend: selected regions with palette colors
            [...selectedRegions].sort().map((region, ri) => {
              const color = REGION_PALETTE[ri % REGION_PALETTE.length];
              return (
                <g key={region} transform={`translate(${W - PAD.right + 12}, ${PAD.top + 48 + ri * 20})`}>
                  <rect width={10} height={10} fill={color} opacity={hasAnyActual ? 0.82 : 0.25} rx={2} />
                  <text x={14} y={9} fill={BIGBOARD.inkBody} fontSize={11} fontFamily={BIGBOARD.fontSans} opacity={hasAnyActual ? 1 : 0.3}>
                    {region.length > 10 ? region.slice(0, 10) + '\u2026' : region}
                  </text>
                </g>
              );
            })
          ) : (
            legendLanes.map((key, li) => {
              const color = key === 'solrite' ? SOLRITE_COLOR : LANE_COLORS[key as LaneKey];
              const label = key === 'solrite' ? 'Solrite' : LANE_LABELS[key as LaneKey];
              return (
                <g key={key} transform={`translate(${W - PAD.right + 12}, ${PAD.top + 48 + li * 20})`}>
                  <rect width={10} height={10} fill={color} opacity={hasAnyActual ? 0.78 : 0.25} rx={2} />
                  <text x={14} y={9} fill={BIGBOARD.inkBody} fontSize={12} fontFamily={BIGBOARD.fontSans} opacity={hasAnyActual ? 1 : 0.3}>
                    {label}
                  </text>
                </g>
              );
            })
          )}
        </svg>

        {/* Floating per-segment / goal-dot tooltip */}
        {hover && (
          <div
            style={{
              position: 'absolute',
              left: hover.x,
              top: hover.y - 8,
              transform: 'translate(-50%, -100%)',
              background: BIGBOARD.ink,
              color: '#ffffff',
              fontFamily: BIGBOARD.fontSans,
              fontSize: 11,
              padding: '5px 8px',
              borderRadius: BIGBOARD.radius,
              pointerEvents: 'none',
              whiteSpace: 'nowrap',
              zIndex: 10,
            }}
          >
            <div style={{ fontWeight: 700 }}>{hover.label}</div>
            {hover.label.startsWith('Cumulative') ? (
              <div style={{ opacity: 0.85, marginTop: 1 }}>{hover.bucketLabel}</div>
            ) : (
              <>
                <div>{hover.count} {hover.count === 1 ? 'booking' : 'bookings'}</div>
                <div style={{ opacity: 0.65, marginTop: 1 }}>{hover.bucketLabel}</div>
              </>
            )}
          </div>
        )}
      </div>
    </BBCard>
  );
}
