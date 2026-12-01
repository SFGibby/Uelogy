'use client';

import { useState } from 'react';
import type { LeadSourceSpend, LeadSpendEntry, QuarterCohort } from '../../../lib/sales-ops/types';

// Design tokens
const INK = '#0D1023';
const SURFACE = '#171B38';
const SURFACE_HI = '#242A58';
const LINE = 'rgba(255,255,255,0.08)';
const LINE_HI = 'rgba(255,255,255,0.15)';
const TEXT = '#FFFFFF';
const SUBTLE = '#CED3E8';
const MUTED = '#8B91B5';
const SUN = '#FAD646';
const GOOD = '#5EE493';
const WARN = '#FFD54F';
const BAD = '#FF5E7A';
const SANS = 'var(--font-gibson-sans), -apple-system, system-ui, sans-serif';
const DISPLAY = 'var(--font-gibson-display), "Archivo Black", Impact, sans-serif';
const MONO = 'var(--font-gibson-mono), ui-monospace, monospace';

// Source display name helper (passed down from page or derived)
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

function fmtMono(n: number): string {
  return n.toLocaleString();
}

// ---------------------------------------------------------------------------
// KPI Tile
// ---------------------------------------------------------------------------

function KpiTile({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div
      style={{
        background: SURFACE_HI,
        border: `1px solid ${LINE_HI}`,
        borderRadius: 10,
        padding: '18px 20px',
        display: 'flex',
        flexDirection: 'column',
        gap: 6,
        minWidth: 110,
      }}
    >
      <span
        style={{
          fontFamily: DISPLAY,
          fontSize: 28,
          letterSpacing: '-0.01em',
          color: accent ? SUN : TEXT,
          lineHeight: 1,
        }}
      >
        {value}
      </span>
      <span
        style={{
          fontFamily: MONO,
          fontSize: 10,
          letterSpacing: '0.18em',
          textTransform: 'uppercase',
          color: MUTED,
        }}
      >
        {label}
      </span>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Quarter Cohort Waterfall (same visual as overview card, scoped to source)
// ---------------------------------------------------------------------------

function CohortRow({
  label,
  value,
  accent,
  bold,
}: {
  label: string;
  value: string;
  accent: string;
  bold?: boolean;
}) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
      <span style={{ fontFamily: MONO, fontSize: 10, letterSpacing: '0.1em', textTransform: 'uppercase', color: MUTED, whiteSpace: 'nowrap' }}>
        {label}
      </span>
      <span style={{ fontFamily: MONO, fontSize: 13, color: accent, fontWeight: bold ? 700 : 400, letterSpacing: '0.04em' }}>
        {value}
      </span>
    </div>
  );
}

function CohortWaterfall({ cohorts }: { cohorts: QuarterCohort[] }) {
  const display = cohorts.slice(-8);

  if (display.length === 0) {
    return (
      <div style={{ color: MUTED, fontFamily: MONO, fontSize: 12, padding: '16px 0' }}>
        No cohort data for this window.
      </div>
    );
  }

  const maxTotal = Math.max(...display.map(c => c.totalRealized), 1);

  return (
    <div style={{ display: 'flex', gap: 10, overflowX: 'auto', paddingBottom: 8 }}>
      {display.map((cohort) => {
        const barPct = (cohort.totalRealized / maxTotal) * 100;
        return (
          <div
            key={cohort.quarter}
            style={{
              background: SURFACE_HI,
              border: `1px solid ${LINE_HI}`,
              borderRadius: 10,
              padding: '14px 16px',
              minWidth: 150,
              flex: '0 0 auto',
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            <div style={{ fontFamily: MONO, fontSize: 11, letterSpacing: '0.2em', textTransform: 'uppercase', color: SUN }}>
              {cohort.quarter}
            </div>
            <div style={{ height: 4, background: LINE_HI, borderRadius: 2, overflow: 'hidden' }}>
              <div style={{ height: '100%', width: `${barPct}%`, background: GOOD, borderRadius: 2, transition: 'width 0.3s' }} />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <CohortRow label="Same Q" value={fmt$$(cohort.convertsSameQ)} accent={GOOD} />
              <CohortRow label="Lands later" value={fmt$$(cohort.landsLaterQ)} accent={WARN} />
              <CohortRow label="Total realized" value={fmt$$(cohort.totalRealized)} accent={TEXT} bold />
            </div>
            <div style={{ fontFamily: MONO, fontSize: 10, letterSpacing: '0.12em', color: MUTED }}>
              {cohort.leadsCreated} leads created
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Dimension subtab (rep / team / region breakdown per Ruling 11)
// ---------------------------------------------------------------------------

type DimKey = 'region' | 'team' | 'rep';

function buildDimBreakdown(
  ledger: LeadSpendEntry[],
  dim: DimKey,
): Array<{ label: string; spend: number; count: number }> {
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

  const dimTabs: Array<{ key: DimKey; label: string }> = [
    { key: 'region', label: 'Region' },
    { key: 'team', label: 'Team' },
    { key: 'rep', label: 'Rep' },
  ];

  return (
    <div
      style={{
        background: SURFACE_HI,
        border: `1px solid ${LINE_HI}`,
        borderRadius: 12,
        padding: '18px 20px',
        display: 'flex',
        flexDirection: 'column',
        gap: 14,
      }}
    >
      {/* Sub-tab switcher */}
      <div style={{ display: 'flex', gap: 6 }}>
        {dimTabs.map(t => {
          const active = t.key === dim;
          return (
            <button
              key={t.key}
              onClick={() => setDim(t.key)}
              style={{
                padding: '5px 12px',
                borderRadius: 999,
                border: active ? 'none' : `1px solid ${LINE_HI}`,
                background: active ? SUN : 'transparent',
                color: active ? INK : MUTED,
                fontFamily: MONO,
                fontSize: 10,
                letterSpacing: '0.16em',
                textTransform: 'uppercase',
                cursor: 'pointer',
              }}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Breakdown rows */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {rows.length === 0 && (
          <div style={{ color: MUTED, fontFamily: MONO, fontSize: 12 }}>No data.</div>
        )}
        {rows.map(row => {
          const barPct = (row.spend / maxSpend) * 100;
          return (
            <div key={row.label} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                <span style={{ fontFamily: MONO, fontSize: 11, color: SUBTLE, letterSpacing: '0.08em' }}>
                  {row.label}
                </span>
                <span style={{ fontFamily: MONO, fontSize: 12, color: TEXT, letterSpacing: '0.04em' }}>
                  {fmt$$(row.spend)}
                </span>
              </div>
              <div style={{ height: 3, background: LINE_HI, borderRadius: 2, overflow: 'hidden' }}>
                <div style={{ height: '100%', width: `${barPct}%`, background: SUN, borderRadius: 2 }} />
              </div>
              <div style={{ fontFamily: MONO, fontSize: 9, color: MUTED, letterSpacing: '0.1em' }}>
                {row.count} {row.count === 1 ? 'entry' : 'entries'}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Section heading
// ---------------------------------------------------------------------------

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        fontFamily: MONO,
        fontSize: 10,
        letterSpacing: '0.28em',
        textTransform: 'uppercase',
        color: MUTED,
        marginBottom: 12,
      }}
    >
      {children}
    </div>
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
    { label: 'Spend', value: fmt$$(totals.spend) },
    { label: 'Revenue', value: fmt$$(totals.revenue), accent: true },
    { label: 'Rev / Spend', value: fmtRatio(totals.revenuePerSpend) },
    { label: 'Rev Less Spend', value: fmt$$(totals.revenueLessSpend) },
    { label: 'Cost / Lead', value: fmt$$(totals.costPerLead) },
    { label: 'Cost / Booking', value: fmt$$(totals.costPerBooking) },
    { label: 'Cost / Install', value: fmt$$(totals.costPerInstall) },
  ];

  // Phase 3: SpendLedger component is mounted below this card in the page.
  // We keep a minimal preview here for quick reference (3 rows max).
  const previewEntries = ledgerEntries.slice(0, 3);

  return (
    <div
      style={{
        background: SURFACE,
        border: `1px solid ${LINE_HI}`,
        borderRadius: 16,
        padding: '28px 28px 32px',
        fontFamily: SANS,
        color: TEXT,
        display: 'flex',
        flexDirection: 'column',
        gap: 32,
      }}
    >
      {/* Header */}
      <div>
        <div style={{ fontFamily: MONO, fontSize: 10, letterSpacing: '0.3em', textTransform: 'uppercase', color: SUN, marginBottom: 6 }}>
          Lead Source
        </div>
        <h2 style={{ margin: 0, fontFamily: DISPLAY, fontSize: 32, letterSpacing: '-0.01em', textTransform: 'uppercase', lineHeight: 1 }}>
          {sourceName}
        </h2>
      </div>

      {/* KPI tiles */}
      <div>
        <SectionLabel>Key metrics</SectionLabel>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))',
            gap: 10,
          }}
        >
          {kpis.map(k => (
            <KpiTile key={k.label} label={k.label} value={k.value} accent={k.accent} />
          ))}
        </div>
      </div>

      {/* Main content: cohort waterfall + dimension breakdown side-by-side on wide, stacked on narrow */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0,1fr) minmax(220px,320px)',
          gap: 24,
          alignItems: 'start',
        }}
      >
        {/* Quarter cohort waterfall */}
        <div>
          <SectionLabel>Quarter cohort waterfall</SectionLabel>
          <div style={{ fontFamily: MONO, fontSize: 10, letterSpacing: '0.12em', color: MUTED, marginBottom: 14 }}>
            Leads created per Q. Same Q = booked within that quarter. Lands later = installs Q+1+.
          </div>
          <CohortWaterfall cohorts={quarterCohorts} />
        </div>

        {/* Dimension side rail per Ruling 11 */}
        <div>
          <SectionLabel>By rep / team / region</SectionLabel>
          <DimBreakdown ledger={ledgerEntries} />
        </div>
      </div>

      {/* Ledger entries mini-preview (top 3). Full ledger is below this card via SpendLedger. */}
      <div>
        <SectionLabel>
          Recent ledger entries ({previewEntries.length} of {ledgerEntries.length} shown here)
        </SectionLabel>
        {previewEntries.length === 0 ? (
          <div style={{ color: MUTED, fontFamily: MONO, fontSize: 12 }}>No ledger entries.</div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table
              style={{
                width: '100%',
                borderCollapse: 'collapse',
                fontFamily: MONO,
                fontSize: 12,
              }}
            >
              <thead>
                <tr style={{ borderBottom: `1px solid ${LINE_HI}` }}>
                  {['Date', 'Amount', 'Qty', 'Note', 'Rep', 'Region'].map(h => (
                    <th
                      key={h}
                      style={{
                        padding: '7px 10px',
                        textAlign: h === 'Date' || h === 'Note' ? 'left' : 'right',
                        fontFamily: MONO,
                        fontSize: 10,
                        letterSpacing: '0.18em',
                        textTransform: 'uppercase',
                        color: MUTED,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {previewEntries.map((entry, i) => (
                  <tr
                    key={entry.id}
                    style={{
                      borderBottom: `1px solid ${LINE}`,
                      background: i % 2 === 0 ? 'transparent' : 'rgba(255,255,255,0.02)',
                    }}
                  >
                    <td style={{ padding: '8px 10px', textAlign: 'left', color: SUBTLE, letterSpacing: '0.06em' }}>{entry.date}</td>
                    <td style={{ padding: '8px 10px', textAlign: 'right', color: TEXT }}>{fmt$$(entry.amountUsd)}</td>
                    <td style={{ padding: '8px 10px', textAlign: 'right', color: MUTED }}>{entry.quantity ?? '-'}</td>
                    <td style={{ padding: '8px 10px', textAlign: 'left', color: SUBTLE, maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{entry.note}</td>
                    <td style={{ padding: '8px 10px', textAlign: 'right', color: MUTED }}>{entry.rep ?? '-'}</td>
                    <td style={{ padding: '8px 10px', textAlign: 'right', color: MUTED }}>{entry.region ?? '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
