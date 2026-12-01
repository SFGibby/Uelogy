'use client';

import { useState } from 'react';
import Link from 'next/link';
import type { LeadSpendOverview, QuarterCohort } from '../../../lib/sales-ops/types';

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

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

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

function fmtMono(n: number | null): string {
  if (n === null) return '-';
  return n.toLocaleString();
}

type SortKey = 'sourceName' | 'spend' | 'revenue' | 'leadCount' | 'bookingCount' | 'installCount';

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
// Quarter Cohort Waterfall
// ---------------------------------------------------------------------------

function CohortWaterfall({ cohorts }: { cohorts: QuarterCohort[] }) {
  // Show up to last 8 quarters, chronological left-to-right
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
    <div
      style={{
        display: 'flex',
        gap: 10,
        overflowX: 'auto',
        paddingBottom: 8,
      }}
    >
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
            {/* Quarter label */}
            <div
              style={{
                fontFamily: MONO,
                fontSize: 11,
                letterSpacing: '0.2em',
                textTransform: 'uppercase',
                color: SUN,
              }}
            >
              {cohort.quarter}
            </div>

            {/* Progress bar representing totalRealized vs max */}
            <div
              style={{
                height: 4,
                background: LINE_HI,
                borderRadius: 2,
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  height: '100%',
                  width: `${barPct}%`,
                  background: GOOD,
                  borderRadius: 2,
                  transition: 'width 0.3s',
                }}
              />
            </div>

            {/* Three columns per Ruling 8 */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <CohortRow label="Same Q" value={fmt$$(cohort.convertsSameQ)} accent={GOOD} />
              <CohortRow label="Lands later" value={fmt$$(cohort.landsLaterQ)} accent={WARN} />
              <CohortRow label="Total realized" value={fmt$$(cohort.totalRealized)} accent={TEXT} bold />
            </div>

            {/* Leads created footnote */}
            <div
              style={{
                fontFamily: MONO,
                fontSize: 10,
                letterSpacing: '0.12em',
                color: MUTED,
              }}
            >
              {cohort.leadsCreated} leads created
            </div>
          </div>
        );
      })}
    </div>
  );
}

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
      <span
        style={{
          fontFamily: MONO,
          fontSize: 10,
          letterSpacing: '0.1em',
          textTransform: 'uppercase',
          color: MUTED,
          whiteSpace: 'nowrap',
        }}
      >
        {label}
      </span>
      <span
        style={{
          fontFamily: MONO,
          fontSize: 13,
          color: accent,
          fontWeight: bold ? 700 : 400,
          letterSpacing: '0.04em',
        }}
      >
        {value}
      </span>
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
// LeadSpendOverviewCard
// ---------------------------------------------------------------------------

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
    const an = av as number;
    const bn = bv as number;
    return sortAsc ? an - bn : bn - an;
  });

  const kpis: Array<{ label: string; value: string; accent?: boolean }> = [
    { label: 'Spend', value: fmt$$(totals.spend) },
    { label: 'Revenue', value: fmt$$(totals.revenue), accent: true },
    { label: 'Rev / Spend', value: fmtRatio(totals.revenuePerSpend) },
    { label: 'Rev Less Spend', value: fmt$$(totals.revenueLessSpend) },
    { label: 'Cost / Lead', value: fmt$$(totals.costPerLead) },
    { label: 'Cost / Booking', value: fmt$$(totals.costPerBooking) },
    { label: 'Cost / Install', value: fmt$$(totals.costPerInstall) },
  ];

  const colHeaders: Array<{ key: SortKey; label: string }> = [
    { key: 'sourceName', label: 'Source' },
    { key: 'spend', label: 'Spend' },
    { key: 'revenue', label: 'Revenue' },
    { key: 'leadCount', label: 'Leads' },
    { key: 'bookingCount', label: 'Bookings' },
    { key: 'installCount', label: 'Installs' },
  ];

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
          Lead Spend Overview
        </div>
        <h2 style={{ margin: 0, fontFamily: DISPLAY, fontSize: 32, letterSpacing: '-0.01em', textTransform: 'uppercase', lineHeight: 1 }}>
          All Sources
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

      {/* By-source table */}
      <div>
        <SectionLabel>By source</SectionLabel>
        <div style={{ overflowX: 'auto' }}>
          <table
            style={{
              width: '100%',
              borderCollapse: 'collapse',
              fontFamily: MONO,
              fontSize: 13,
            }}
          >
            <thead>
              <tr style={{ borderBottom: `1px solid ${LINE_HI}` }}>
                {colHeaders.map(col => (
                  <th
                    key={col.key}
                    onClick={() => handleSort(col.key)}
                    style={{
                      padding: '8px 12px',
                      textAlign: col.key === 'sourceName' ? 'left' : 'right',
                      cursor: 'pointer',
                      fontFamily: MONO,
                      fontSize: 10,
                      letterSpacing: '0.2em',
                      textTransform: 'uppercase',
                      color: sortKey === col.key ? SUN : MUTED,
                      userSelect: 'none',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {col.label}
                    {sortKey === col.key && (
                      <span style={{ marginLeft: 4 }}>{sortAsc ? '\u2191' : '\u2193'}</span>
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sortedSources.map((row, i) => (
                <tr
                  key={row.sourceId}
                  style={{
                    borderBottom: `1px solid ${LINE}`,
                    background: i % 2 === 0 ? 'transparent' : 'rgba(255,255,255,0.02)',
                    transition: 'background 0.1s',
                  }}
                >
                  <td style={{ padding: '10px 12px', textAlign: 'left' }}>
                    <Link
                      href={`/sales-ops/leads/${row.sourceId}`}
                      style={{
                        color: SUN,
                        textDecoration: 'none',
                        fontFamily: MONO,
                        fontSize: 13,
                        letterSpacing: '0.08em',
                      }}
                    >
                      {row.sourceName}
                    </Link>
                  </td>
                  <td style={{ padding: '10px 12px', textAlign: 'right', color: SUBTLE }}>{fmt$$(row.spend)}</td>
                  <td style={{ padding: '10px 12px', textAlign: 'right', color: GOOD }}>{fmt$$(row.revenue)}</td>
                  <td style={{ padding: '10px 12px', textAlign: 'right', color: SUBTLE }}>{fmtMono(row.leadCount)}</td>
                  <td style={{ padding: '10px 12px', textAlign: 'right', color: SUBTLE }}>{fmtMono(row.bookingCount)}</td>
                  <td style={{ padding: '10px 12px', textAlign: 'right', color: SUBTLE }}>{fmtMono(row.installCount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Quarter cohort waterfall */}
      <div>
        <SectionLabel>Quarter cohort waterfall</SectionLabel>
        <div
          style={{
            fontFamily: MONO,
            fontSize: 10,
            letterSpacing: '0.12em',
            color: MUTED,
            marginBottom: 14,
          }}
        >
          Leads created per Q. Converts same Q = booked within that quarter. Lands later = installs in Q+1 or beyond.
        </div>
        <CohortWaterfall cohorts={quarterCohorts} />
      </div>
    </div>
  );
}
