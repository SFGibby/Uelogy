// /sales-ops/reporting/bookings
// Three sections:
//   A. Booking Report (BookingReportCard)
//   B. Sales vs Forecast per Region (ForecastTable)
//   C. Blitzes Current + Upcoming per Region (BlitzPanel)
// Quarter selected via ?quarter= param (default 2026-Q4).
// Server component: data built from aggregates, passed to client components.
// BlitzPanel is fully client-side (fetches API route).

import { Suspense } from 'react';
import BookingsLayoutShell from './BookingsLayoutShell';
import BookingReportCard from '../../../../components/sales-ops/bookings/BookingReportCard';
import ForecastTable from '../../../../components/sales-ops/bookings/ForecastTable';
import BlitzPanel from '../../../../components/sales-ops/bookings/BlitzPanel';
import { buildBookingReport, buildForecastTable } from '../../../../lib/sales-ops/booking-aggregates';

const INK = '#0D1023';
const LINE_HI = 'rgba(255,255,255,0.14)';
const TEXT = '#FFFFFF';
const SUN = '#FAD646';
const MUTED = '#8B91B5';
const DISPLAY = 'var(--font-gibson-display), "Archivo Black", Impact, sans-serif';
const MONO = 'var(--font-gibson-mono), ui-monospace, monospace';
const SANS = 'var(--font-gibson-sans), -apple-system, system-ui, sans-serif';

const VALID_QUARTERS = ['2025-Q3', '2025-Q4', '2026-Q1', '2026-Q2', '2026-Q3', '2026-Q4'];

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
  searchParams: Promise<{ quarter?: string }>;
}

export default async function BookingsPage({ searchParams }: BookingsPageProps) {
  const sp = await searchParams;
  const rawQ = sp.quarter ?? '2026-Q4';
  const quarter = VALID_QUARTERS.includes(rawQ) ? rawQ : '2026-Q4';

  const bookingReport = buildBookingReport(quarter);
  const forecastData = buildForecastTable(quarter);

  const quarterLabel = quarter.replace('-', ' ');

  return (
    <Suspense>
      <BookingsLayoutShell>
        <div style={{ display: 'flex', flexDirection: 'column' }}>

          {/* Section A: Booking Report */}
          <div>
            <SectionHeader
              label="Booking Report"
              sub={`${quarterLabel}. All synthetic data. No real rep / customer / dealer names.`}
            />
            <BookingReportCard data={bookingReport} />
          </div>

          <Divider />

          {/* Section B: Sales vs Forecast per Region */}
          <div>
            <SectionHeader
              label="Sales vs Forecast per Region"
              sub={`${quarterLabel}. Quarter grain per Ruling 8. Variance = Actual minus Forecast.`}
            />
            <ForecastTable data={forecastData} />
          </div>

          <Divider />

          {/* Section C: Blitzes */}
          <div>
            <SectionHeader
              label="Blitzes"
              sub="Current (active today) and upcoming blitzes grouped by region. Past blitzes not shown. Writes are in-memory."
            />
            <BlitzPanel />
          </div>

        </div>
      </BookingsLayoutShell>
    </Suspense>
  );
}
