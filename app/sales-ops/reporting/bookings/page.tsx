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
  quarterOf,
} from '../../../../lib/sales-ops/booking-aggregates';
import type { ComboWindow } from '../../../../lib/sales-ops/booking-aggregates';

const INK = '#0D1023';
const LINE_HI = 'rgba(255,255,255,0.14)';
const TEXT = '#FFFFFF';
const SUN = '#FAD646';
const MUTED = '#8B91B5';
const DISPLAY = 'var(--font-gibson-display), "Archivo Black", Impact, sans-serif';
const MONO = 'var(--font-gibson-mono), ui-monospace, monospace';
const SANS = 'var(--font-gibson-sans), -apple-system, system-ui, sans-serif';

const VALID_WINDOWS = new Set<string>(['week', 'month', 'quarter']);

const WINDOW_LABELS: Record<ComboWindow, string> = {
  week:    'This Week',
  month:   'This Month',
  quarter: 'This Quarter',
};

function SectionHeader({ label, sub }: { label: string; sub?: string }) {
  return (
    <div style={{ marginBottom: 16 }}>
      <div
        style={{
          fontFamily: DISPLAY,
          fontSize: 18,
          letterSpacing: '0.06em',
          textTransform: 'uppercase',
          color: SUN,
          lineHeight: 1.1,
        }}
      >
        {label}
      </div>
      {sub && (
        <div style={{ fontFamily: MONO, fontSize: 11, color: MUTED, marginTop: 5, letterSpacing: '0.03em' }}>
          {sub}
        </div>
      )}
    </div>
  );
}

function Divider() {
  return (
    <div style={{ borderTop: `1px solid ${LINE_HI}`, margin: '40px 0' }} />
  );
}

interface BookingsPageProps {
  searchParams: Promise<{ window?: string }>;
}

export default async function BookingsPage({ searchParams }: BookingsPageProps) {
  const sp = await searchParams;
  const rawWindow = sp.window ?? 'week';
  const view: ComboWindow = VALID_WINDOWS.has(rawWindow) ? (rawWindow as ComboWindow) : 'week';

  // Build combo chart data (uses today = 2026-11-26 by default)
  const comboData = buildComboChart(view);
  const viewLabel = WINDOW_LABELS[view];

  // For the booking report and forecast table, derive the current quarter from today
  const TODAY = new Date('2026-11-26');
  const currentQuarter = quarterOf(TODAY.toISOString().slice(0, 10));

  const bookingReport = buildBookingReport(currentQuarter);
  const forecastData = buildForecastTable(currentQuarter);

  return (
    <Suspense>
      <BookingsLayoutShell>
        <div style={{ display: 'flex', flexDirection: 'column' }}>

          {/* Section A: Booking Report */}
          <div>
            <SectionHeader
              label="Booking Report"
              sub={`${currentQuarter.replace('-', ' ')}. All synthetic data. No real rep / customer / dealer names.`}
            />
            <BookingReportCard
              data={bookingReport}
              comboChart={
                <BookingComboChart data={comboData} viewLabel={viewLabel} />
              }
            />
          </div>

          <Divider />

          {/* Section B: Bookings vs Forecast per Region */}
          <div>
            <SectionHeader
              label="Bookings vs Forecast per Region"
              sub={`${currentQuarter.replace('-', ' ')}. Booking count. Variance = Actual minus Forecast.`}
            />
            <ForecastTable data={forecastData} />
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
