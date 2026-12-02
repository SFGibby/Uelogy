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

import type { ComboChartBucket } from '../../../lib/sales-ops/booking-aggregates';
import { BIGBOARD } from '../../../lib/sales-ops/reporting-design';
import { BBCard } from '../reporting/primitives';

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

interface BookingComboChartProps {
  data: ComboChartBucket[];
  viewLabel: string; // "This Week" | "This Month" | "This Quarter"
}

// Returns true when the bucket is a weekend day (goal = 0 and label is Sat/Sun)
function isWeekendBucket(d: ComboChartBucket): boolean {
  return d.goal === 0 && (d.label === 'Sat' || d.label === 'Sun');
}

export default function BookingComboChart({ data, viewLabel }: BookingComboChartProps) {
  if (!data.length) return null;

  const isDayView = data.length === 7 && data[0].label === 'Mon';

  // Determine whether there are any actuals or goals to render
  const hasAnyActual = data.some(b => b.actual > 0);
  const hasAnyGoal = data.some(b => b.goal > 0);

  const W = 860;
  const H = 220;
  const PAD = { top: 24, right: 130, bottom: 40, left: 44 };
  const chartW = W - PAD.left - PAD.right;
  const chartH = H - PAD.top - PAD.bottom;

  // For yMax, exclude weekend goal = 0 from the max check so scale is not
  // artificially squashed. We only need the highest workday goal or actual.
  const maxVal = Math.max(...data.map(d => Math.max(d.actual, d.goal)), 1);
  const yMax = Math.ceil(maxVal / 5) * 5 + 2;
  const yTickCount = 5;
  const yTicks = Array.from({ length: yTickCount + 1 }, (_, i) => Math.round((yMax / yTickCount) * i));

  const slotW = chartW / data.length;
  const barW = Math.max(4, slotW * 0.55);

  const X = (i: number) => PAD.left + i * slotW + slotW / 2;
  const Y = (v: number) => PAD.top + chartH - (v / yMax) * chartH;

  // Build stacked bar segments
  function stackedSegments(d: ComboChartBucket, i: number) {
    const segs: React.ReactNode[] = [];
    let baseY = PAD.top + chartH;
    for (const key of LANE_ORDER) {
      const count = d[key];
      if (!count) continue;
      const segH = (count / yMax) * chartH;
      segs.push(
        <rect
          key={key}
          x={X(i) - barW / 2}
          y={baseY - segH}
          width={barW}
          height={segH}
          fill={LANE_COLORS[key]}
          opacity={0.78}
        />
      );
      baseY -= segH;
    }
    return segs;
  }

  // Build goal line path segments.
  // In day view: draw connected line only across workday runs (Mon-Fri).
  // Sat and Sun have goal = 0 which creates a natural gap at the baseline.
  // This is intentional -- it signals no goal on those days.
  // In week view: single connected polyline across all buckets.
  function goalPathSegments(): React.ReactNode {
    if (!isDayView) {
      // Week view: single polyline
      const pts = data.map((d, i) => `${X(i)},${Y(d.goal)}`).join(' ');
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

    // Day view: build separate line segments for workday runs.
    // Mon-Fri form one run; break at Sat and Sun.
    // We use path "M x,y L x,y ..." per continuous run.
    const workdayIndices = data
      .map((d, i) => ({ d, i }))
      .filter(({ d }) => !isWeekendBucket(d));

    if (workdayIndices.length === 0) return null;

    // Build continuous run paths (Mon-Fri are indices 0-4, contiguous)
    let path = '';
    let inRun = false;
    for (const { d, i } of workdayIndices) {
      if (!inRun) {
        path += `M ${X(i)},${Y(d.goal)} `;
        inRun = true;
      } else {
        path += `L ${X(i)},${Y(d.goal)} `;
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

  // Goal dots: only on workdays (non-zero goal)
  function goalDots(): React.ReactNode[] {
    return data
      .map((d, i) => {
        if (isDayView && isWeekendBucket(d)) return null;
        return (
          <circle
            key={i}
            cx={X(i)}
            cy={Y(d.goal)}
            r={3}
            fill={BIGBOARD.accentAlt}
            opacity={0.75}
          />
        );
      })
      .filter(Boolean) as React.ReactNode[];
  }

  // Actual line path -- connect all buckets regardless of weekend
  const actualPts = data.map((d, i) => `${X(i)},${Y(d.actual)}`).join(' ');

  // Tooltip data: build a title string per bucket for native SVG tooltip
  function bucketTitle(d: ComboChartBucket): string {
    const goalStr = isDayView && isWeekendBucket(d)
      ? 'no goal (weekend)'
      : `Goal ${d.goal % 1 !== 0 ? d.goal.toFixed(1) : d.goal}`;
    return [
      `Actual: ${d.actual}`,
      goalStr,
      `Direct: ${d.direct}`,
      `3rd Party: ${d.thirdParty}`,
      `HVAC: ${d.hvac}`,
      `Battery Only: ${d.batteryOnly}`,
    ].join('\n');
  }

  // Tooltip text for the ? icon explaining the chart
  const chartTooltip = [
    `Bars = stacked by booking type (Direct, 3rd Party, HVAC, Battery Only).`,
    `Actual line = total bookings per ${isDayView ? 'day' : 'week'}.`,
    `Goal line = pro-rated booking target.`,
    isDayView ? 'Goal = weekly forecast / 5 workdays. No goal on weekends.' : 'Goal = sum of all-region weekly forecasts per bucket.',
  ].join(' ');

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
      <div style={{ overflowX: 'auto', position: 'relative' }}>
        <svg
          width={W}
          height={H}
          style={{ display: 'block', maxWidth: '100%' }}
          aria-label={`Bookings vs goal chart, ${viewLabel}`}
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

          {/* Weekend shading in day view */}
          {isDayView && data.map((d, i) => isWeekendBucket(d) ? (
            <rect
              key={`shade-${i}`}
              x={PAD.left + i * slotW}
              y={PAD.top}
              width={slotW}
              height={chartH}
              fill={BIGBOARD.line}
              opacity={0.25}
            />
          ) : null)}

          {/* Stacked bars -- only when there are actuals */}
          {hasAnyActual && data.map((d, i) => (
            <g key={i}>
              <title>{bucketTitle(d)}</title>
              {stackedSegments(d, i)}
            </g>
          ))}

          {/* Goal line + dots -- only when there are actuals AND goal data */}
          {hasAnyActual && hasAnyGoal && goalPathSegments()}
          {hasAnyActual && hasAnyGoal && goalDots()}

          {/* Actual line (solid) -- only when there are actuals */}
          {hasAnyActual && (
            <polyline
              points={actualPts}
              fill="none"
              stroke={BIGBOARD.accent}
              strokeWidth={2.5}
              strokeLinejoin="round"
            />
          )}
          {hasAnyActual && data.map((d, i) => (
            <circle
              key={i}
              cx={X(i)}
              cy={Y(d.actual)}
              r={3.5}
              fill={BIGBOARD.accent}
            />
          ))}

          {/* Total value above actual dot */}
          {hasAnyActual && data.map((d, i) => d.actual > 0 && (
            <text
              key={i}
              x={X(i)}
              y={Y(d.actual) - 6}
              textAnchor="middle"
              fill={BIGBOARD.ink}
              fontSize={11}
              fontFamily={BIGBOARD.fontMono}
              fontWeight="700"
            >
              {d.actual}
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
              opacity={isDayView && isWeekendBucket(d) ? 0.5 : 1}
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
          {/* Goal legend entry -- grayed out when no actuals */}
          <g transform={`translate(${W - PAD.right + 12}, ${PAD.top + 20})`}>
            <line x1={0} y1={5} x2={14} y2={5} stroke={BIGBOARD.accentAlt} strokeWidth={2} strokeDasharray="4 2" opacity={hasAnyActual && hasAnyGoal ? 0.75 : 0.25} />
            <circle cx={7} cy={5} r={2.5} fill={BIGBOARD.accentAlt} opacity={hasAnyActual && hasAnyGoal ? 0.75 : 0.25} />
            <text x={18} y={9} fill={BIGBOARD.inkBody} fontSize={12} fontFamily={BIGBOARD.fontSans} opacity={hasAnyActual && hasAnyGoal ? 1 : 0.3}>Goal</text>
          </g>
          {LANE_ORDER.map((key, li) => (
            <g key={key} transform={`translate(${W - PAD.right + 12}, ${PAD.top + 48 + li * 20})`}>
              <rect width={10} height={10} fill={LANE_COLORS[key]} opacity={hasAnyActual ? 0.78 : 0.25} rx={2} />
              <text x={14} y={9} fill={BIGBOARD.inkBody} fontSize={12} fontFamily={BIGBOARD.fontSans} opacity={hasAnyActual ? 1 : 0.3}>
                {LANE_LABELS[key]}
              </text>
            </g>
          ))}
        </svg>
      </div>
    </BBCard>
  );
}
