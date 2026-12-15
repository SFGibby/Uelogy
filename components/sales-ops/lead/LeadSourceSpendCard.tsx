'use client';

// LeadSourceSpendCard -- Big Board skin
// Source-level KPI tiles, cohort waterfall, dimension rail (rep/team/region).
// All dark navy tokens replaced with BIGBOARD light system.

import { useState } from 'react';
import type { LeadSourceSpend, LeadSpendEntry, QuarterCohort } from '../../../lib/sales-ops/types';
import { BIGBOARD } from '../../../lib/sales-ops/reporting-design';
import { BBCard, BBStatTile, BBTabStrip } from '../reporting/primitives';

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

// ---------------------------------------------------------------------------
// Cohort waterfall
// ---------------------------------------------------------------------------

function CohortWaterfall({ cohorts }: { cohorts: QuarterCohort[] }) {
  const display = cohorts.slice(-8);
  if (display.length === 0) {
    return <div style={{ fontFamily: BIGBOARD.fontSans, fontSize: 13, color: BIGBOARD.inkBody, padding: '12px 0' }}>No cohort data for this window.</div>;
  }
  const maxTotal = Math.max(...display.map(c => c.totalRealized), 1);

  return (
    <div style={{ display: 'flex', gap: 10, overflowX: 'auto', paddingBottom: 4 }}>
      {display.map((cohort) => {
        const barPct = (cohort.totalRealized / maxTotal) * 100;
        return (
          <BBCard key={cohort.quarter} style={{ minWidth: 148, flex: '0 0 auto' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ fontFamily: BIGBOARD.fontSans, fontSize: 11, fontWeight: 700, color: BIGBOARD.accent, letterSpacing: '0.06em', textTransform: 'uppercase' }}>
                {cohort.quarter}
              </div>
              <div style={{ height: 4, background: BIGBOARD.line, borderRadius: 2, overflow: 'hidden' }}>
                <div style={{ height: '100%', width: `${barPct}%`, background: BIGBOARD.goodAlt, borderRadius: 2 }} />
              </div>
              {[
                { label: 'Same Q',      value: fmt$$(cohort.convertsSameQ),  color: BIGBOARD.good },
                { label: 'Lands later', value: fmt$$(cohort.landsLaterQ),    color: BIGBOARD.warn },
                { label: 'Total',       value: fmt$$(cohort.totalRealized),   color: BIGBOARD.ink, bold: true },
              ].map(r => (
                <div key={r.label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
                  <span style={{ fontFamily: BIGBOARD.fontSans, fontSize: 11, color: BIGBOARD.inkBody }}>{r.label}</span>
                  <span style={{ fontFamily: BIGBOARD.fontMono, fontSize: 13, color: r.color, fontWeight: r.bold ? 700 : 400 }}>{r.value}</span>
                </div>
              ))}
              <div style={{ fontFamily: BIGBOARD.fontSans, fontSize: 11, color: BIGBOARD.inkBody }}>
                {cohort.leadsCreated} leads
              </div>
            </div>
          </BBCard>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Dimension breakdown (rep / team / region)
// ---------------------------------------------------------------------------

type DimKey = 'region' | 'team' | 'rep';

function buildDimBreakdown(ledger: LeadSpendEntry[], dim: DimKey) {
  const map = new Map<string, { spend: number; count: number }>();
  for (const e of ledger) {
    const key = e[dim] ?? '(none)';
    const existing = map.get(key) ?? { spend: 0, count: 0 };
    map.set(key, { spend: existing.spend + e.amountUsd, count: existing.count + 1 });
  }
  return Array.from(map.entries())
    .map(([label, v]) => ({ label, ...v }))
    .sort((a, b) => b.spend - a.spend);
}

function DimBreakdown({ ledger }: { ledger: LeadSpendEntry[] }) {
  const [dim, setDim] = useState<DimKey>('region');
  const rows = buildDimBreakdown(ledger, dim);
  const maxSpend = Math.max(...rows.map(r => r.spend), 1);

  return (
    <BBCard
      title={
        <BBTabStrip
          tabs={[
            { id: 'region', label: 'Division' },
            { id: 'team',   label: 'Team' },
            { id: 'rep',    label: 'Rep' },
          ]}
          activeId={dim}
          onSelect={(id) => setDim(id as DimKey)}
        />
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {rows.length === 0 && (
          <div style={{ fontFamily: BIGBOARD.fontSans, fontSize: 13, color: BIGBOARD.inkBody }}>No data.</div>
        )}
        {rows.map(row => {
          const barPct = (row.spend / maxSpend) * 100;
          return (
            <div key={row.label}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 3 }}>
                <span style={{ fontFamily: BIGBOARD.fontSans, fontSize: 13, color: BIGBOARD.ink }}>{row.label}</span>
                <span style={{ fontFamily: BIGBOARD.fontMono, fontSize: 13, color: BIGBOARD.ink }}>{fmt$$(row.spend)}</span>
              </div>
              <div style={{ height: 4, background: BIGBOARD.line, borderRadius: 2, overflow: 'hidden', marginBottom: 2 }}>
                <div style={{ height: '100%', width: `${barPct}%`, background: BIGBOARD.accentAlt, borderRadius: 2 }} />
              </div>
              <div style={{ fontFamily: BIGBOARD.fontSans, fontSize: 11, color: BIGBOARD.inkBody }}>
                {row.count} {row.count === 1 ? 'entry' : 'entries'}
              </div>
            </div>
          );
        })}
      </div>
    </BBCard>
  );
}

// ---------------------------------------------------------------------------
// LeadSourceSpendCard
// ---------------------------------------------------------------------------

interface LeadSourceSpendCardProps {
  data: LeadSourceSpend;
  sourceName: string;
}

export default function LeadSourceSpendCard({ data, sourceName }: LeadSourceSpendCardProps) {
  const { totals, quarterCohorts, ledgerEntries } = data;

  const kpis: Array<{ label: string; value: string; accent?: boolean }> = [
    { label: 'Spend',         value: fmt$$(totals.spend) },
    { label: 'Revenue',       value: fmt$$(totals.revenue),          accent: true },
    { label: 'Rev / Spend',   value: fmtRatio(totals.revenuePerSpend) },
    { label: 'Rev - Spend',   value: fmt$$(totals.revenueLessSpend) },
    { label: 'Cost / Lead',   value: fmt$$(totals.costPerLead) },
    { label: 'Cost / Booking',value: fmt$$(totals.costPerBooking) },
    { label: 'Cost / Install',value: fmt$$(totals.costPerInstall) },
  ];

  const previewEntries = ledgerEntries.slice(0, 3);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Header */}
      <div>
        <div style={{ fontFamily: BIGBOARD.fontSans, fontSize: 11, fontWeight: 600, color: BIGBOARD.inkBody, letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 2 }}>
          Lead Source
        </div>
        <div style={{ fontFamily: BIGBOARD.fontSans, fontSize: 22, fontWeight: 700, color: BIGBOARD.ink }}>
          {sourceName}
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

      {/* Cohort + dimension */}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(220px,300px)', gap: 16, alignItems: 'start' }}>
        <BBCard title="Quarter Cohort Waterfall">
          <CohortWaterfall cohorts={quarterCohorts} />
        </BBCard>
        <DimBreakdown ledger={ledgerEntries} />
      </div>

      {/* Ledger mini-preview */}
      {previewEntries.length > 0 && (
        <BBCard
          title={`Recent Ledger Entries (${previewEntries.length} of ${ledgerEntries.length} shown)`}
          noPad
        >
          <table style={{ width: '100%', borderCollapse: 'collapse', fontFamily: BIGBOARD.fontMono, fontSize: 13 }}>
            <thead>
              <tr>
                {['Date', 'Amount', 'Qty', 'Note', 'Rep', 'Division'].map(h => (
                  <th
                    key={h}
                    style={{
                      padding: '7px 12px',
                      textAlign: h === 'Amount' || h === 'Qty' ? 'right' : 'left',
                      borderBottom: `1.5px solid ${BIGBOARD.ink}`,
                      fontFamily: BIGBOARD.fontSans,
                      fontSize: 12,
                      fontWeight: 700,
                      color: BIGBOARD.inkBody,
                    }}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {previewEntries.map(e => (
                <tr key={e.id}>
                  <td style={{ padding: '6px 12px', borderBottom: `1px solid ${BIGBOARD.line}`, color: BIGBOARD.ink }}>{e.date}</td>
                  <td style={{ padding: '6px 12px', borderBottom: `1px solid ${BIGBOARD.line}`, textAlign: 'right', color: BIGBOARD.ink }}>{fmt$$(e.amountUsd)}</td>
                  <td style={{ padding: '6px 12px', borderBottom: `1px solid ${BIGBOARD.line}`, textAlign: 'right', color: BIGBOARD.inkBody }}>{e.quantity ?? '-'}</td>
                  <td style={{ padding: '6px 12px', borderBottom: `1px solid ${BIGBOARD.line}`, color: BIGBOARD.inkBody, maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{e.note ?? '-'}</td>
                  <td style={{ padding: '6px 12px', borderBottom: `1px solid ${BIGBOARD.line}`, color: BIGBOARD.inkBody }}>{e.rep ?? '-'}</td>
                  <td style={{ padding: '6px 12px', borderBottom: `1px solid ${BIGBOARD.line}`, color: BIGBOARD.inkBody }}>{e.region ?? '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </BBCard>
      )}
    </div>
  );
}
