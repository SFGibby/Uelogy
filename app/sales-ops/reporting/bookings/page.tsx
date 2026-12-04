// /sales-ops/reporting/bookings
// Three sections:
//   A. Booking Report (BookingReportCard + BookingComboChart)
//   B. Bookings vs Forecast per Region (ForecastTable -- booking counts)
//   C. Blitzes flat list (BlitzPanel)
// Window selected via ?window= param (default: week = This Week).
// Server component: data built from aggregates, passed to client components.
// BlitzPanel is fully client-side (fetches API route).

import { Suspense } from 'react';
import BookingsLayoutShell from './BookingsLayoutShell';
import BookingReportCard from '../../../../components/sales-ops/bookings/BookingReportCard';
import BookingComboChart from '../../../../components/sales-ops/bookings/BookingComboChart';
import ForecastTable from '../../../../components/sales-ops/bookings/ForecastTable';
import BlitzPanel from '../../../../components/sales-ops/bookings/BlitzPanel';
import {
  buildBookingReport,
  buildForecastTable,
  buildComboChart,
  fetchRegionGoals,
  availableRegionsForWindow,
  windowRangeLabel,
} from '../../../../lib/sales-ops/booking-aggregates';
import type { ComboWindow, CustomRange } from '../../../../lib/sales-ops/booking-aggregates';
import { fetchAllForecasts } from '../../../../lib/sales-ops/region-forecast-store';
import { BIGBOARD } from '../../../../lib/sales-ops/reporting-design';

const VALID_WINDOWS = new Set<string>(['week', 'last_week', 'month', 'quarter', 'year', 'custom']);
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const WINDOW_LABELS: Record<ComboWindow, string> = {
  week:      'This Week',
  last_week: 'Last Week',
  month:     'This Month',
  quarter:   'This Quarter',
  year:      'This Year',
  custom:    'Custom Range',
};

function SectionHeader({ label, sub }: { label: string; sub?: string }) {
  return (
    <div style={{ marginBottom: 14 }}>
      <div
        style={{
          fontFamily: BIGBOARD.fontSans,
          fontSize: 15,
          fontWeight: 700,
          letterSpacing: '0.04em',
          textTransform: 'uppercase',
          color: BIGBOARD.ink,
          lineHeight: 1.1,
        }}
      >
        {label}
      </div>
      {sub && (
        <div style={{ fontFamily: BIGBOARD.fontSans, fontSize: 12, color: BIGBOARD.inkSubtle, marginTop: 4 }}>
          {sub}
        </div>
      )}
    </div>
  );
}

function Divider() {
  return (
    <div style={{ borderTop: `1px solid ${BIGBOARD.line}`, margin: '32px 0' }} />
  );
}

interface BookingsPageProps {
  searchParams: Promise<{ window?: string; start?: string; end?: string }>;
}

export default async function BookingsPage({ searchParams }: BookingsPageProps) {
  const sp = await searchParams;
  const rawWindow = sp.window ?? 'week';
  let view: ComboWindow = VALID_WINDOWS.has(rawWindow) ? (rawWindow as ComboWindow) : 'week';

  // Custom-range plumbing. If 'custom' view has a valid start+end (and start <= end),
  // we pass CustomRange through to every aggregate builder. Bad input silently
  // falls back to 'week' so the dashboard never crashes on URL typos.
  let custom: CustomRange | undefined;
  if (view === 'custom') {
    const s = sp.start ?? '';
    const e = sp.end ?? '';
    if (ISO_DATE_RE.test(s) && ISO_DATE_RE.test(e) && s <= e) {
      custom = { start: s, end: e };
    } else {
      view = 'week';
    }
  }

  // Fetch persisted forecasts from Supabase once; pass to both buildForecastTable
  // and buildComboChart so the goal line and table row values share the same source.
  // Falls back to an empty map if Supabase is unreachable (build still succeeds).
  const TODAY = new Date();
  const forecastMap = await fetchAllForecasts();
  const comboData = buildComboChart(view, TODAY, [], forecastMap, custom);
  const regionGoals = fetchRegionGoals(view, TODAY, forecastMap);
  const availableRegions = availableRegionsForWindow(comboData, regionGoals);
  const viewLabel = WINDOW_LABELS[view];
  const bookingReport = buildBookingReport(view, TODAY, custom);
  const forecastData = buildForecastTable(view, TODAY, forecastMap, custom);
  const dateRangeLabel = windowRangeLabel(view, TODAY, custom);

  return (
    <Suspense>
      <BookingsLayoutShell>
        <div style={{ display: 'flex', flexDirection: 'column' }}>

          {/* Section A: Booking Report */}
          <div>
            <SectionHeader
              label="Booking Report"
              sub={`${viewLabel} -- ${dateRangeLabel}.`}
            />
            <BookingReportCard
              data={bookingReport}
              windowLabel={viewLabel}
              windowStart={comboData[0]?.startDate}
              windowEnd={comboData[comboData.length - 1]?.endDate}
              comboChart={
                <BookingComboChart
                  data={comboData}
                  viewLabel={viewLabel}
                  regionGoals={regionGoals}
                  availableRegions={availableRegions}
                />
              }
            />
          </div>

          <Divider />

          {/* Section B: Bookings vs Forecast per Region */}
          {/* Rollup views (quarter / year) are read-only: cells aggregate
              weekly entries and can't round-trip a single edited value. */}
          <div>
            <ForecastTable
              data={forecastData}
              readOnly={view === 'quarter' || view === 'year' || view === 'custom'}
            />
          </div>

          <Divider />

          {/* Section C: Blitzes */}
          <div>
            <SectionHeader
              label="Blitzes"
              sub="Active and upcoming blitzes sorted by start date. Past blitzes not shown. Writes are in-memory."
            />
            <BlitzPanel />
          </div>

        </div>
      </BookingsLayoutShell>
    </Suspense>
  );
}
