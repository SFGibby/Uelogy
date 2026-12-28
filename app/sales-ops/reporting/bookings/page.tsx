// /sales-ops/reporting/bookings
// Three sections:
//   A. Booking Report (BookingReportCard + BookingComboChart)
//   B. Bookings vs Forecast per Region (ForecastTable -- booking counts)
//   C. Blitzes flat list (BlitzPanel)
// Window selected via ?window= (default week), shared with every Reporting tab:
// see lib/sales-ops/windows.ts (Mountain time) and the WindowBar component.
// Server component: data built from aggregates, passed to client components.
// BlitzPanel is fully client-side (fetches API route).

import { Suspense } from 'react';
import WindowBar from '../../../../components/sales-ops/reporting/WindowBar';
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
} from '../../../../lib/sales-ops/booking-aggregates';
import { parseWindowParams, windowRange, windowRangeLabel, reportingToday, WINDOW_LABELS } from '../../../../lib/sales-ops/windows';
import { fetchAllForecasts } from '../../../../lib/sales-ops/region-forecast-store';
import { buildRecruitingReport } from '../../../../lib/sales-ops/recruiting';
import { BIGBOARD } from '../../../../lib/sales-ops/reporting-design';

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
  // Bad or missing ?window falls back to week so a URL typo never breaks the page.
  const { window: view, custom } = parseWindowParams(await searchParams);

  // Fetch persisted forecasts from Supabase once; pass to both buildForecastTable
  // and buildComboChart so the goal line and table row values share the same source.
  // Falls back to an empty map if Supabase is unreachable (build still succeeds).
  const TODAY = reportingToday();
  const forecastMap = await fetchAllForecasts();
  const comboData = buildComboChart(view, TODAY, forecastMap, custom);
  const regionGoals = fetchRegionGoals(view, TODAY, forecastMap);
  const availableRegions = availableRegionsForWindow(comboData, regionGoals);
  const viewLabel = WINDOW_LABELS[view];
  const bookingReport = buildBookingReport(view, TODAY, custom);
  const forecastData = buildForecastTable(view, TODAY, forecastMap, custom);
  const dateRangeLabel = windowRangeLabel(view, TODAY, custom);
  // Recruiting columns hidden until the recruiting data is in (Sam 2026-12-28).
  const SHOW_RECRUITING = false;
  // Recruiting goals live in the same forecast table (window_key recruit:<week>).
  const recruit = buildRecruitingReport(windowRange(view, TODAY, custom), forecastMap);
  const recruiting = {
    weekKey: recruit.singleWeek,
    rows: recruit.rows.map(r => ({ division: r.division, newRecruits: r.newRecruits, goal: r.goal })),
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
      <Suspense>
        <WindowBar />
      </Suspense>
        <div style={{ display: 'flex', flexDirection: 'column' }}>

          {/* Section A: Booking Report */}
          <div>
            <SectionHeader
              label="Booking Report"
              sub={`${viewLabel}, ${dateRangeLabel}.`}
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

          {/* Section B: Forecast vs Actual per division. Every forecast is set here:
              bookings (and per product) plus the weekly recruiting goal. */}
          {/* Rollup views (quarter / year) are read-only: cells aggregate
              weekly entries and can't round-trip a single edited value. */}
          <div>
            <ForecastTable
              data={forecastData}
              recruiting={SHOW_RECRUITING ? recruiting : undefined}
              readOnly={view === 'quarter' || view === 'year' || view === 'custom'}
            />
          </div>

          <Divider />

          {/* Section C: Blitzes */}
          <div>
            <SectionHeader
              label="Blitzes"
              sub="Active and upcoming blitzes sorted by start date. Saved to the shared blitz list, so they also show on the map."
            />
            <BlitzPanel />
          </div>

        </div>
    </div>
  );
}
