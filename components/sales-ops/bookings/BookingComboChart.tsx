'use client';

// BookingComboChart -- line + stacked bar combo chart (pure SVG, no library)
// X axis: days (week view) or weeks (month/quarter view)
// Stacked bars: Direct / 3rd Party / HVAC / Battery Only
// Goal line: dashed, lighter  |  Actual line: solid, BIGBOARD.accent
//
// Day view (week window):
//   Goal = weekly_forecast / 6 for Mon-Sat; 0 on Sun.
//   The goal line renders as connected flat segments on workdays only.
//   Sunday slot has goal = 0 so the line dips to baseline, making it
//   clear no daily goal applies that day.
//
// Week view (month/quarter window):
//   Goal = sum of all-region weekly forecasts for each week bucket.
//
// Enhancement 1: Per-segment hover tooltip on stacked bars.
//   Each rect has onMouseEnter/Leave. Hovered segment opacity = 1 with white stroke.
//   Non-hovered segments dim to 0.65. Tooltip floats near cursor.
//
import { useState, useRef, useCallback, useEffect } from 'react';
import type { ComboChartBucket } from '../../../lib/sales-ops/booking-aggregates';
import { BIGBOARD } from '../../../lib/sales-ops/reporting-design';
import { BBCard } from '../reporting/primitives';

// Solrite gold -- matches BIGBOARD.warn (#E8A317) used on the KPI Solrite chip.
const SOLRITE_COLOR = '#E8A317';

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
  // Parent-driven KPI-row Include Solrite toggle. When true (and no region
  // filter), adds the gold Solrite segment to each bar + line totals.
  includeSolrite?: boolean;
  // Parent-driven KPI-row Include HVAC toggle. When false (default), HVAC is
  // excluded from the stacked bars, legend, and actual line totals.
  includeHvac?: boolean;
}

// Returns true when the bucket is the Sunday no-goal day.
// Mon-Sat count as workdays; only Sunday is treated as off.
function isWeekendBucket(d: ComboChartBucket): boolean {
  return d.goal === 0 && d.label === 'Sun';
}

// Local-date YYYY-MM-DD (not UTC)
function todayLocal(): string {
  const n = new Date();
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`;
}

export default function BookingComboChart({ data, viewLabel, regionGoals, availableRegions, onSegmentClick, includeSolrite = false, includeHvac = false }: BookingComboChartProps) {
  const [hover, setHover] = useState<HoverState | null>(null);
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

  // Raw actual per bucket: filtered by selected regions when active.
  // When no region filter: b.actual includes HVAC; subtract it when includeHvac is off.
  const regionActual = (b: ComboChartBucket): number => {
    if (selectedRegions === null) {
      return includeHvac ? b.actual : b.actual - b.hvac;
    }
    let sum = 0;
    for (const r of selectedRegions) {
      sum += b.byRegion[r] ?? 0;
    }
    return sum;
  };

  // Effective actual per bucket: add solrite when includeSolrite is on (only in all-region mode)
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
  const hasAnyCompany = data.some(b => (b.companyForecast ?? 0) > 0);

  const W = 860;
  const H = 220;
  const PAD = { top: 24, right: 130, bottom: 40, left: 44 };
  const chartW = W - PAD.left - PAD.right;
  const chartH = H - PAD.top - PAD.bottom;

  const maxVal = Math.max(...data.map(d => Math.max(effectiveActual(d), effectiveGoal(d), d.companyForecast ?? 0)), 1);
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

    // All-regions mode: original lane-split stacking.
    // HVAC lane is skipped unless includeHvac is on.
    for (const key of LANE_ORDER) {
      if (key === 'hvac' && !includeHvac) continue;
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
                segKey: 'direct', // placeholder; tooltip uses label/bucketLabel directly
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

  // Actual line path -- uses effectiveActual. Future buckets are already
  // skipped. Also trim the tail: don't plot a zero on today or any run of
  // zeros at the end (prevents the line from nose-diving to today before
  // bookings land). Earlier zeros stay rendered -- an empty workday mid-week
  // is real data, not missing data.
  const lastNonZeroIdx = (() => {
    for (let i = data.length - 1; i >= 0; i--) {
      if (isFuture(data[i])) continue;
      if (effectiveActual(data[i]) > 0) return i;
    }
    return -1;
  })();
  const actualPts = data
    .map((d, i) => {
      if (isFuture(d)) return null;
      if (i > lastNonZeroIdx) return null;
      return `${X(i)},${Y(effectiveActual(d))}`;
    })
    .filter(Boolean)
    .join(' ');

  // Tooltip text for the ? icon explaining the chart
  const chartTooltip = [
    `Bars = stacked by booking type (Direct, 3rd Party, HVAC, Battery Only).`,
    `Actual line = total bookings per ${isDayView ? 'day' : 'week'}.`,
    `Goal line = pro-rated booking target.`,
    isDayView ? 'Goal = weekly forecast / 6 workdays (Mon-Sat). No goal on Sunday.' : 'Goal = sum of all-region weekly forecasts per bucket.',
  ].join(' ');

  // Legend rows: when region filter active, show selected regions with palette colors.
  // When all-regions, show lane split (HVAC gated by includeHvac) + optional solrite row.
  const activeLanes = includeHvac ? LANE_ORDER : LANE_ORDER.filter(k => k !== 'hvac');
  const legendLanes: SegKey[] = includeSolrite
    ? [...activeLanes, 'solrite']
    : [...activeLanes];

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
        <span style={{ fontFamily: BIGBOARD.fontSans, fontSize: 12, color: BIGBOARD.inkBody }}>
          {viewLabel}. Bars = by type. Lines = actual vs goal.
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
          {hasAnyActual && data.map((d, i) => {
            if (isFuture(d)) return null;
            if (i > lastNonZeroIdx) return null;
            return (
              <circle
                key={i}
                cx={X(i)}
                cy={Y(effectiveActual(d))}
                r={3.5}
                fill={BIGBOARD.accent}
              />
            );
          })}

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

          {/* Company sales forecast line (memo Exhibit A). Dotted violet.
              On day view we connect only Mon-Sat so the line doesn't dive
              to zero on Sunday -- same rhythm as the Goal line. */}
          {hasAnyCompany && (() => {
            const COMPANY_COLOR = '#7B3D8E';
            const workdayIdx = data
              .map((d, i) => ({ d, i }))
              .filter(({ d }) => !(isDayView && isWeekendBucket(d)));
            const pts = workdayIdx.map(({ d, i }) => `${X(i)},${Y(d.companyForecast ?? 0)}`).join(' ');
            return (
              <g>
                <polyline
                  points={pts}
                  fill="none"
                  stroke={COMPANY_COLOR}
                  strokeWidth={2}
                  strokeDasharray="2 3"
                  strokeLinejoin="round"
                  opacity={0.75}
                />
                {workdayIdx.map(({ d, i }) => (
                  <circle
                    key={i}
                    cx={X(i)}
                    cy={Y(d.companyForecast ?? 0)}
                    r={2.5}
                    fill={COMPANY_COLOR}
                    opacity={0.75}
                  />
                ))}
              </g>
            );
          })()}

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
          {hasAnyCompany && (
            <g transform={`translate(${W - PAD.right + 12}, ${PAD.top + 40})`}>
              <line x1={0} y1={5} x2={14} y2={5} stroke="#7B3D8E" strokeWidth={2} strokeDasharray="2 3" opacity={0.75} />
              <circle cx={7} cy={5} r={2.5} fill="#7B3D8E" opacity={0.75} />
              <text x={18} y={9} fill={BIGBOARD.inkBody} fontSize={12} fontFamily={BIGBOARD.fontSans}>Company</text>
            </g>
          )}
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
              const color = key === 'solrite' ? SOLRITE_COLOR : LANE_COLORS[key];
              const label = key === 'solrite' ? 'Solrite' : LANE_LABELS[key];
              return (
                <g key={key} transform={`translate(${W - PAD.right + 12}, ${PAD.top + (hasAnyCompany ? 68 : 48) + li * 20})`}>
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
