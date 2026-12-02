// Booking aggregate helpers for the Big Board surface.
// Pure functions: no I/O, no side effects.
// Feed the three sections: Booking Report, Sales vs Forecast, Blitzes.

import type {
  BookingEntry,
  BookingLane,
  RegionForecast,
  BlitzEntry,
} from './types';
import {
  MOCK_BOOKINGS,
  MOCK_REGION_FORECASTS,
  BOOKING_QUARTERS,
  BOOKING_REGIONS,
} from './fake-bookings-data';

// ---------------------------------------------------------------------------
// Quarter helpers
// ---------------------------------------------------------------------------

export function quarterOf(date: string): string {
  const [year, month] = date.split('-').map(Number);
  return `${year}-Q${Math.ceil(month / 3)}`;
}

function isInQuarter(date: string, quarter: string): boolean {
  return quarterOf(date) === quarter;
}

// ---------------------------------------------------------------------------
// Section A: Booking Report aggregates
// ---------------------------------------------------------------------------

export interface BookingReportSummary {
  quarter: string;
  totalBookings: number;
  totalContractValue: number;
  byLane: Array<{ lane: BookingLane; count: number; value: number; pct: number }>;
  byRegion: Array<{ region: string; count: number; value: number }>;
  byPartner: Array<{ partner: string; count: number; value: number }>;
  byProductMix: Array<{ mix: string; count: number; value: number }>;
  byFinancier: Array<{ financier: string; count: number; value: number }>;
  byState: Array<{ state: string; count: number }>;
  weeklyTrend: Array<{ week: string; direct: number; thirdParty: number; hvac: number; total: number }>;
}

function isoWeek(date: string): string {
  const d = new Date(date + 'T00:00:00');
  // Get Monday of the week
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  const mon = new Date(d);
  mon.setDate(diff);
  return mon.toISOString().slice(0, 10);
}

function fmt$M(val: number): number {
  return Math.round(val / 1000) * 1000;
}

export function buildBookingReport(quarter: string = '2026-Q4'): BookingReportSummary {
  const entries = MOCK_BOOKINGS.filter(b => b.quarter === quarter);
  const totalBookings = entries.length;
  const totalContractValue = entries.reduce((s, b) => s + b.contractValueUsd, 0);

  // By lane
  const laneMap = new Map<BookingLane, { count: number; value: number }>();
  for (const e of entries) {
    const cur = laneMap.get(e.lane) ?? { count: 0, value: 0 };
    laneMap.set(e.lane, { count: cur.count + 1, value: cur.value + e.contractValueUsd });
  }
  const byLane = (['Direct', '3rd Party', 'HVAC'] as BookingLane[]).map(lane => {
    const d = laneMap.get(lane) ?? { count: 0, value: 0 };
    return { lane, count: d.count, value: d.value, pct: totalBookings ? Math.round(d.count / totalBookings * 100) : 0 };
  });

  // By region
  const regionMap = new Map<string, { count: number; value: number }>();
  for (const e of entries) {
    const cur = regionMap.get(e.region) ?? { count: 0, value: 0 };
    regionMap.set(e.region, { count: cur.count + 1, value: cur.value + e.contractValueUsd });
  }
  const byRegion = [...regionMap.entries()]
    .map(([region, d]) => ({ region, count: d.count, value: d.value }))
    .sort((a, b) => b.count - a.count);

  // By 3rd party partner
  const partnerMap = new Map<string, { count: number; value: number }>();
  for (const e of entries) {
    if (e.lane === '3rd Party' && e.thirdPartyPartner) {
      const cur = partnerMap.get(e.thirdPartyPartner) ?? { count: 0, value: 0 };
      partnerMap.set(e.thirdPartyPartner, { count: cur.count + 1, value: cur.value + e.contractValueUsd });
    }
  }
  const byPartner = [...partnerMap.entries()]
    .map(([partner, d]) => ({ partner, count: d.count, value: d.value }))
    .sort((a, b) => b.count - a.count);

  // By product mix
  const mixMap = new Map<string, { count: number; value: number }>();
  for (const e of entries) {
    const cur = mixMap.get(e.productMix) ?? { count: 0, value: 0 };
    mixMap.set(e.productMix, { count: cur.count + 1, value: cur.value + e.contractValueUsd });
  }
  const byProductMix = [...mixMap.entries()]
    .map(([mix, d]) => ({ mix, count: d.count, value: d.value }))
    .sort((a, b) => b.count - a.count);

  // By financier
  const finMap = new Map<string, { count: number; value: number }>();
  for (const e of entries) {
    const cur = finMap.get(e.financier) ?? { count: 0, value: 0 };
    finMap.set(e.financier, { count: cur.count + 1, value: cur.value + e.contractValueUsd });
  }
  const byFinancier = [...finMap.entries()]
    .map(([financier, d]) => ({ financier, count: d.count, value: d.value }))
    .sort((a, b) => b.count - a.count);

  // By state
  const stateMap = new Map<string, number>();
  for (const e of entries) {
    stateMap.set(e.state, (stateMap.get(e.state) ?? 0) + 1);
  }
  const byState = [...stateMap.entries()]
    .map(([state, count]) => ({ state, count }))
    .sort((a, b) => b.count - a.count);

  // Weekly trend (last 8 weeks of data for the quarter)
  const weekMap = new Map<string, { direct: number; thirdParty: number; hvac: number }>();
  for (const e of entries) {
    const w = isoWeek(e.date);
    const cur = weekMap.get(w) ?? { direct: 0, thirdParty: 0, hvac: 0 };
    if (e.lane === 'Direct') cur.direct++;
    else if (e.lane === '3rd Party') cur.thirdParty++;
    else cur.hvac++;
    weekMap.set(w, cur);
  }
  const weeklyTrend = [...weekMap.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-8)
    .map(([week, d]) => ({
      week,
      direct: d.direct,
      thirdParty: d.thirdParty,
      hvac: d.hvac,
      total: d.direct + d.thirdParty + d.hvac,
    }));

  return {
    quarter,
    totalBookings,
    totalContractValue,
    byLane,
    byRegion,
    byPartner,
    byProductMix,
    byFinancier,
    byState,
    weeklyTrend,
  };
}

// ---------------------------------------------------------------------------
// Section B: Sales vs Forecast per Region
// ---------------------------------------------------------------------------

export interface RegionForecastRow {
  region: string;
  quarter: string;
  actualSales: number;
  forecast: number;
  varianceDollar: number;
  variancePct: number;
}

export interface ForecastTableData {
  quarter: string;
  rows: RegionForecastRow[];
  totals: {
    actualSales: number;
    forecast: number;
    varianceDollar: number;
    variancePct: number;
  };
}

export function buildForecastTable(quarter: string = '2026-Q4'): ForecastTableData {
  // Compute actual sales from MOCK_BOOKINGS for this quarter
  const actualByRegion = new Map<string, number>();
  for (const b of MOCK_BOOKINGS) {
    if (b.quarter === quarter) {
      actualByRegion.set(b.region, (actualByRegion.get(b.region) ?? 0) + b.contractValueUsd);
    }
  }

  const rows: RegionForecastRow[] = BOOKING_REGIONS.map(region => {
    const forecastRow = MOCK_REGION_FORECASTS.find(f => f.region === region && f.quarter === quarter);
    const forecast = forecastRow?.forecast ?? 0;
    const actualSales = actualByRegion.get(region) ?? 0;
    const varianceDollar = actualSales - forecast;
    const variancePct = forecast > 0 ? Math.round(varianceDollar / forecast * 1000) / 10 : 0;
    return { region, quarter, actualSales, forecast, varianceDollar, variancePct };
  }).sort((a, b) => b.actualSales - a.actualSales);

  const totalActual = rows.reduce((s, r) => s + r.actualSales, 0);
  const totalForecast = rows.reduce((s, r) => s + r.forecast, 0);
  const totalVarianceDollar = totalActual - totalForecast;
  const totalVariancePct = totalForecast > 0 ? Math.round(totalVarianceDollar / totalForecast * 1000) / 10 : 0;

  return {
    quarter,
    rows,
    totals: {
      actualSales: totalActual,
      forecast: totalForecast,
      varianceDollar: totalVarianceDollar,
      variancePct: totalVariancePct,
    },
  };
}

// All quarters forecast comparison (for multi-quarter chart)
export function buildAllQuartersForecast(): ForecastTableData[] {
  return BOOKING_QUARTERS.map(q => buildForecastTable(q));
}

// ---------------------------------------------------------------------------
// Section C: Blitz grouping helpers
// ---------------------------------------------------------------------------

export type BlitzStatus = 'current' | 'upcoming';

export interface BlitzGroup {
  region: string;
  current: BlitzEntry[];
  upcoming: BlitzEntry[];
}

export function groupBlitzesByRegion(blitzes: BlitzEntry[], today: string = '2026-11-26'): BlitzGroup[] {
  return BOOKING_REGIONS.map(region => {
    const regionBlitzes = blitzes.filter(b => b.region === region);
    const current = regionBlitzes.filter(b => b.startDate <= today && b.endDate >= today);
    const upcoming = regionBlitzes.filter(b => b.startDate > today);
    return { region, current, upcoming };
  }).filter(g => g.current.length > 0 || g.upcoming.length > 0);
}

// ---------------------------------------------------------------------------
// Quarter selector helpers
// ---------------------------------------------------------------------------

export function availableQuarters(): string[] {
  return [...BOOKING_QUARTERS].reverse(); // newest first
}
