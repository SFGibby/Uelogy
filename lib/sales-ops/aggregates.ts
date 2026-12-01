// Pure aggregate helpers for the spend and revenue surface.
// All functions take typed inputs and return typed outputs.
// No I/O, no side effects. Safe to call from server routes or tests.

import type {
  LeadRecord,
  LeadSource,
  LeadSpendEntry,
  LeadSpendOverview,
  LeadSourceSpend,
  QuarterCohort,
} from './types';
import { buildAllQuarterCohorts } from './fake-spend-data';

// ---------------------------------------------------------------------------
// Window filtering
// ---------------------------------------------------------------------------

type Window = LeadSpendOverview['window'];

function windowBounds(window: Window, now: Date = new Date()): { start: string; end: string } {
  const today = now.toISOString().slice(0, 10);

  if (window === 'all') {
    return { start: '2000-01-01', end: today };
  }

  if (window === 'l30') {
    const d = new Date(now);
    d.setDate(d.getDate() - 30);
    return { start: d.toISOString().slice(0, 10), end: today };
  }

  if (window === 'l90') {
    const d = new Date(now);
    d.setDate(d.getDate() - 90);
    return { start: d.toISOString().slice(0, 10), end: today };
  }

  if (window === 'ytd') {
    return { start: `${now.getFullYear()}-01-01`, end: today };
  }

  if (window === 'qtd') {
    const q = Math.ceil((now.getMonth() + 1) / 3);
    const startMonth = (q - 1) * 3 + 1;
    const start = `${now.getFullYear()}-${String(startMonth).padStart(2, '0')}-01`;
    return { start, end: today };
  }

  if (window === 'last_q') {
    const q = Math.ceil((now.getMonth() + 1) / 3);
    const prevQ = q === 1 ? 4 : q - 1;
    const prevYear = q === 1 ? now.getFullYear() - 1 : now.getFullYear();
    const startMonth = (prevQ - 1) * 3 + 1;
    const endMonth = startMonth + 2;
    // Find last day of end month
    const lastDay = new Date(prevYear, endMonth, 0).getDate();
    const start = `${prevYear}-${String(startMonth).padStart(2, '0')}-01`;
    const end = `${prevYear}-${String(endMonth).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
    return { start, end };
  }

  return { start: '2000-01-01', end: today };
}

// ---------------------------------------------------------------------------
// Null-safe ratio helpers
// Denominators of zero return null per spec. UI renders null as "-".
// ---------------------------------------------------------------------------

function safeDiv(numerator: number, denominator: number): number | null {
  if (denominator === 0) return null;
  return numerator / denominator;
}

// ---------------------------------------------------------------------------
// Quarter cohort mapper: CohortResult -> QuarterCohort
// ---------------------------------------------------------------------------

function toCohortShape(c: { quarter: string; leadsCreated: number; convertsSameQ: number; landsLaterQ: number; totalRealized: number }): QuarterCohort {
  return {
    quarter: c.quarter,
    leadsCreated: c.leadsCreated,
    convertsSameQ: c.convertsSameQ,
    landsLaterQ: c.landsLaterQ,
    totalRealized: c.totalRealized,
  };
}

// ---------------------------------------------------------------------------
// buildLeadSpendOverview
// All-source aggregates for a given window.
// ---------------------------------------------------------------------------

export function buildLeadSpendOverview(
  sources: LeadSource[],
  leads: LeadRecord[],
  spend: LeadSpendEntry[],
  window: Window,
  now: Date = new Date(),
): LeadSpendOverview {
  const { start, end } = windowBounds(window, now);

  const leadsInWindow = leads.filter(l => l.created >= start && l.created <= end);
  const spendInWindow = spend.filter(e => e.date >= start && e.date <= end);

  const totalSpend = spendInWindow.reduce((s, e) => s + e.amountUsd, 0);
  const completedLeads = leadsInWindow.filter(l => l.status === 'Completed' && l.revenue != null);
  const totalRevenue = completedLeads.reduce((s, l) => s + (l.revenue ?? 0), 0);

  const bookingCount = leadsInWindow.filter(l => l.bookedAt != null).length;
  const installCount = leadsInWindow.filter(l => l.installedAt != null).length;

  const totals: LeadSpendOverview['totals'] = {
    spend: totalSpend,
    revenue: totalRevenue,
    revenuePerSpend: safeDiv(totalRevenue, totalSpend),
    revenueLessSpend: totalRevenue - totalSpend,
    costPerLead: safeDiv(totalSpend, leadsInWindow.length),
    costPerBooking: safeDiv(totalSpend, bookingCount),
    costPerInstall: safeDiv(totalSpend, installCount),
  };

  const sourceMap = new Map<string, LeadSource>(sources.map(s => [s.id, s]));

  const bySource: LeadSpendOverview['bySource'] = sources.map(src => {
    const srcLeads = leadsInWindow.filter(l => l.source === src.id);
    const srcSpend = spendInWindow.filter(e => e.source === src.id).reduce((s, e) => s + e.amountUsd, 0);
    const srcRevenue = srcLeads.filter(l => l.status === 'Completed').reduce((s, l) => s + (l.revenue ?? 0), 0);
    return {
      sourceId: src.id,
      sourceName: sourceMap.get(src.id)?.name ?? src.id,
      spend: srcSpend,
      revenue: srcRevenue,
      leadCount: srcLeads.length,
      bookingCount: srcLeads.filter(l => l.bookedAt != null).length,
      installCount: srcLeads.filter(l => l.installedAt != null).length,
    };
  });

  const quarterCohorts = buildAllQuarterCohorts(leadsInWindow).map(toCohortShape);

  return { window, totals, bySource, quarterCohorts };
}

// ---------------------------------------------------------------------------
// buildLeadSourceSpend
// One-source aggregates for a given window, with monthly series and ledger.
// ---------------------------------------------------------------------------

export function buildLeadSourceSpend(
  sourceId: string,
  sources: LeadSource[],
  leads: LeadRecord[],
  spend: LeadSpendEntry[],
  window: Window,
  now: Date = new Date(),
): LeadSourceSpend {
  const { start, end } = windowBounds(window, now);

  const srcLeads = leads.filter(l => l.source === sourceId && l.created >= start && l.created <= end);
  const srcSpend = spend.filter(e => e.source === sourceId && e.date >= start && e.date <= end);

  const totalSpend = srcSpend.reduce((s, e) => s + e.amountUsd, 0);
  const completedLeads = srcLeads.filter(l => l.status === 'Completed' && l.revenue != null);
  const totalRevenue = completedLeads.reduce((s, l) => s + (l.revenue ?? 0), 0);
  const bookingCount = srcLeads.filter(l => l.bookedAt != null).length;
  const installCount = srcLeads.filter(l => l.installedAt != null).length;

  const totals: LeadSourceSpend['totals'] = {
    spend: totalSpend,
    revenue: totalRevenue,
    revenuePerSpend: safeDiv(totalRevenue, totalSpend),
    revenueLessSpend: totalRevenue - totalSpend,
    costPerLead: safeDiv(totalSpend, srcLeads.length),
    costPerBooking: safeDiv(totalSpend, bookingCount),
    costPerInstall: safeDiv(totalSpend, installCount),
  };

  // Monthly series: collect all YYYY-MM values in [start, end]
  const monthSet = new Set<string>();
  srcLeads.forEach(l => monthSet.add(l.created.slice(0, 7)));
  srcSpend.forEach(e => monthSet.add(e.date.slice(0, 7)));

  const monthlySeries: LeadSourceSpend['monthlySeries'] = Array.from(monthSet)
    .sort()
    .map(month => {
      const mLeads = srcLeads.filter(l => l.created.startsWith(month));
      const mSpend = srcSpend.filter(e => e.date.startsWith(month)).reduce((s, e) => s + e.amountUsd, 0);
      const mRevenue = mLeads.filter(l => l.status === 'Completed').reduce((s, l) => s + (l.revenue ?? 0), 0);
      return { month, spend: mSpend, revenue: mRevenue, leadCount: mLeads.length };
    });

  const quarterCohorts = buildAllQuarterCohorts(srcLeads).map(toCohortShape);

  // Ledger entries scoped to source, returned newest first
  const ledgerEntries = spend
    .filter(e => e.source === sourceId)
    .sort((a, b) => (a.date < b.date ? 1 : -1));

  return {
    sourceId,
    window,
    totals,
    monthlySeries,
    quarterCohorts,
    ledgerEntries,
  };
}
