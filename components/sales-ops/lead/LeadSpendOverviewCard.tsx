'use client';

// LeadSpendOverviewCard -- Big Board skin
// KPI tiles -> BBStatTile, by-source table -> BBTable, cohort cards -> BBCard.

import { useState } from 'react';
import Link from 'next/link';
import type { LeadSpendOverview, QuarterCohort } from '../../../lib/sales-ops/types';
import { BIGBOARD } from '../../../lib/sales-ops/reporting-design';
import { BBCard, BBStatTile, BBTable } from '../reporting/primitives';

function fmt$$(n: number | null): string {
  if (n === null) return '-';
  if (Math.abs(n) >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (Math.abs(n) >= 1_000) return `$${(n / 1_000).toFixed(0)}k`;
  return `$${n.toFixed(0)}`;
}

function fmtRatio(n: number | null): string {
  if (n === null) return '-';
  return `${n.toFixed(2)}x`;
}

type SortKey = 'sourceName' | 'spend' | 'revenue' | 'leadCount' | 'bookingCount' | 'installCount';

function CohortCard({ cohort, maxTotal }: { cohort: QuarterCohort; maxTotal: number }) {
  const barPct = (cohort.totalRealized / Math.max(maxTotal, 1)) * 100;
  return (
    <BBCard style={{ minWidth: 150, flex: '0 0 auto' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ fontFamily: BIGBOARD.fontSans, fontSize: 11, fontWeight: 700, color: BIGBOARD.accent, letterSpacing: '0.06em', textTransform: 'uppercase' }}>
          {cohort.quarter}
        </div>
        <div style={{ height: 4, background: BIGBOARD.line, borderRadius: 2, overflow: 'hidden' }}>
          <div style={{ height: '100%', width: `${barPct}%`, background: BIGBOARD.goodAlt, borderRadius: 2 }} />
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {[
            { label: 'Same Q',       value: fmt$$(cohort.convertsSameQ),  color: BIGBOARD.good },
            { label: 'Lands later',  value: fmt$$(cohort.landsLaterQ),    color: BIGBOARD.warn },
            { label: 'Total',        value: fmt$$(cohort.totalRealized),   color: BIGBOARD.ink, bold: true },
          ].map(r => (
            <div key={r.label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
              <span style={{ fontFamily: BIGBOARD.fontSans, fontSize: 11, color: BIGBOARD.inkBody, whiteSpace: 'nowrap' }}>{r.label}</span>
              <span style={{ fontFamily: BIGBOARD.fontMono, fontSize: 13, color: r.color, fontWeight: r.bold ? 700 : 400 }}>{r.value}</span>
            </div>
          ))}
        </div>
        <div style={{ fontFamily: BIGBOARD.fontSans, fontSize: 11, color: BIGBOARD.inkBody }}>
          {cohort.leadsCreated} leads created
        </div>
      </div>
    </BBCard>
  );
}

interface LeadSpendOverviewCardProps {
  data: LeadSpendOverview;
}

export default function LeadSpendOverviewCard({ data }: LeadSpendOverviewCardProps) {
  const { totals, bySource, quarterCohorts } = data;

  const [sortKey, setSortKey] = useState<SortKey>('spend');
  const [sortAsc, setSortAsc] = useState(false);

  function handleSort(key: SortKey) {
    if (sortKey === key) {
      setSortAsc(a => !a);
    } else {
      setSortKey(key);
      setSortAsc(false);
    }
  }

  const sortedSources = [...bySource].sort((a, b) => {
    const av = a[sortKey] as number | string;
    const bv = b[sortKey] as number | string;
    if (typeof av === 'string' && typeof bv === 'string') {
      return sortAsc ? av.localeCompare(bv) : bv.localeCompare(av);
    }
    return sortAsc ? (av as number) - (bv as number) : (bv as number) - (av as number);
  });

  const kpis: Array<{ label: string; value: string; accent?: boolean }> = [
    { label: 'Spend',         value: fmt$$(totals.spend) },
    { label: 'Revenue',       value: fmt$$(totals.revenue),          accent: true },
    { label: 'Rev / Spend',   value: fmtRatio(totals.revenuePerSpend) },
    { label: 'Rev - Spend',   value: fmt$$(totals.revenueLessSpend) },
    { label: 'Cost / Lead',   value: fmt$$(totals.costPerLead) },
    { label: 'Cost / Booking',value: fmt$$(totals.costPerBooking) },
    { label: 'Cost / Install',value: fmt$$(totals.costPerInstall) },
  ];

  const colHeaders = [
    { key: 'sourceName'   as SortKey, label: 'Source',   align: 'left'  as const },
    { key: 'spend'        as SortKey, label: 'Spend',    align: 'right' as const },
    { key: 'revenue'      as SortKey, label: 'Revenue',  align: 'right' as const },
    { key: 'leadCount'    as SortKey, label: 'Leads',    align: 'right' as const },
    { key: 'bookingCount' as SortKey, label: 'Bookings', align: 'right' as const },
    { key: 'installCount' as SortKey, label: 'Installs', align: 'right' as const },
  ];

  const display = (quarterCohorts ?? []).slice(-8);
  const maxTotal = Math.max(...display.map(c => c.totalRealized), 1);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Header -- styled like the other Big Board section labels so it
          reads as a proper page section instead of an orphan div. */}
      <div style={{ borderBottom: `1px solid ${BIGBOARD.line}`, paddingBottom: 12 }}>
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
          Lead Spend Overview
        </div>
        <div style={{ fontFamily: BIGBOARD.fontSans, fontSize: 12, color: BIGBOARD.inkSubtle, marginTop: 4 }}>
          All sources, current quarter view.
        </div>
      </div>

      {/* KPI tiles */}
      <BBCard title="Key Metrics">
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))', gap: 10 }}>
          {kpis.map(k => (
            <BBStatTile key={k.label} label={k.label} value={k.value} accent={k.accent} />
          ))}
        </div>
      </BBCard>

      {/* By-source table */}
      <BBCard title="By Source" noPad>
        <BBTable
          headers={colHeaders.map(h => ({
            label: (
              <button
                type="button"
                onClick={() => handleSort(h.key)}
                style={{
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  fontFamily: BIGBOARD.fontSans,
                  fontSize: 13,
                  fontWeight: 700,
                  color: sortKey === h.key ? BIGBOARD.accent : BIGBOARD.inkBody,
                  padding: 0,
                  textAlign: h.align,
                }}
              >
                {h.label}
                <span style={{ marginLeft: 4, opacity: 0.5 }}>
                  {sortKey === h.key ? (sortAsc ? '\u2191' : '\u2193') : '\u2195'}
                </span>
              </button>
            ),
            align: h.align,
            mono: h.align === 'right',
          }))}
          rows={sortedSources.map(s => ({
            cells: [
              <Link
                key="link"
                href={`/sales-ops/reporting/leads/${s.sourceId}`}
                style={{ color: BIGBOARD.accent, textDecoration: 'none', fontFamily: BIGBOARD.fontSans, fontSize: 14 }}
              >
                {s.sourceName}
              </Link>,
              <span key="sp" style={{ fontFamily: BIGBOARD.fontMono }}>{fmt$$(s.spend)}</span>,
              <span key="rev" style={{ fontFamily: BIGBOARD.fontMono, color: BIGBOARD.good }}>{fmt$$(s.revenue)}</span>,
              <span key="lc" style={{ fontFamily: BIGBOARD.fontMono }}>{s.leadCount}</span>,
              <span key="bc" style={{ fontFamily: BIGBOARD.fontMono }}>{s.bookingCount}</span>,
              <span key="ic" style={{ fontFamily: BIGBOARD.fontMono }}>{s.installCount}</span>,
            ],
          }))}
        />
      </BBCard>

      {/* Cohort waterfall */}
      {display.length > 0 && (
        <BBCard title="Quarter Cohorts">
          <div style={{ display: 'flex', gap: 10, overflowX: 'auto', paddingBottom: 4 }}>
            {display.map(c => (
              <CohortCard key={c.quarter} cohort={c} maxTotal={maxTotal} />
            ))}
          </div>
        </BBCard>
      )}
    </div>
  );
}
