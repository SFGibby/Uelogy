'use client';

// LeadTable
// Sortable paginated table of LeadRecord[].
// Columns: Date created, Source, Status, Rep, Revenue (RevenueCell).
// Click a row (not the revenue cell) opens LeadDrilldownDrawer (read-only).
// Pagination: 25 per page, Previous / Next buttons.

import { useState, useMemo } from 'react';
import type { LeadRecord } from '../../../lib/sales-ops/types';
import RevenueCell from './RevenueCell';
import LeadDrilldownDrawer from './LeadDrilldownDrawer';

const SURFACE = '#171B38';
const LINE = 'rgba(255,255,255,0.08)';
const LINE_HI = 'rgba(255,255,255,0.15)';
const TEXT = '#FFFFFF';
const SUBTLE = '#CED3E8';
const MUTED = '#8B91B5';
const SUN = '#FAD646';
const GOOD = '#5EE493';
const WARN = '#FFD54F';
const BAD = '#FF5E7A';
const MONO = 'var(--font-gibson-mono), ui-monospace, monospace';
const SANS = 'var(--font-gibson-sans), -apple-system, system-ui, sans-serif';
const DISPLAY = 'var(--font-gibson-display), "Archivo Black", Impact, sans-serif';

const SOURCE_NAMES: Record<string, string> = {
  'src-a': 'Source A',
  'src-b': 'Source B',
  'src-c': 'Source C',
};

const STATUS_CHIP: Record<string, { color: string; bg: string }> = {
  'Completed':   { color: GOOD, bg: 'rgba(94,228,147,0.1)' },
  'In Progress': { color: WARN, bg: 'rgba(255,213,79,0.1)' },
  'Cancelled':   { color: BAD,  bg: 'rgba(255,94,122,0.1)' },
  'Unclosed':    { color: MUTED, bg: 'rgba(139,145,181,0.1)' },
};

type SortKey = 'created' | 'source' | 'status' | 'rep';
type SortDir = 'asc' | 'desc';

const PER_PAGE = 25;

export interface LeadTableProps {
  leads: LeadRecord[];
  onRevenueChange?: (leadId: string, newRevenue: number | null) => void;
}

export default function LeadTable({ leads, onRevenueChange }: LeadTableProps) {
  const [sortKey, setSortKey] = useState<SortKey>('created');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [page, setPage] = useState(1);
  const [openLead, setOpenLead] = useState<LeadRecord | null>(null);

  // Client-side sort + page of the passed leads array
  const sorted = useMemo(() => {
    return [...leads].sort((a, b) => {
      const av = a[sortKey] ?? '';
      const bv = b[sortKey] ?? '';
      if (av < bv) return sortDir === 'asc' ? -1 : 1;
      if (av > bv) return sortDir === 'asc' ? 1 : -1;
      return 0;
    });
  }, [leads, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / PER_PAGE));
  const pageLeads = sorted.slice((page - 1) * PER_PAGE, page * PER_PAGE);

  function toggleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    } else {
      setSortKey(key);
      setSortDir('desc');
      setPage(1);
    }
  }

  function SortIcon({ col }: { col: SortKey }) {
    if (sortKey !== col) return <span style={{ color: LINE_HI, marginLeft: 4 }}>+</span>;
    return <span style={{ color: SUN, marginLeft: 4 }}>{sortDir === 'asc' ? '/' : '\\'}</span>;
  }

  const colHeaders: Array<{ key: SortKey; label: string }> = [
    { key: 'created', label: 'Created' },
    { key: 'source', label: 'Source' },
    { key: 'status', label: 'Status' },
    { key: 'rep', label: 'Rep' },
  ];

  return (
    <div
      style={{
        background: SURFACE,
        border: `1px solid ${LINE_HI}`,
        borderRadius: 16,
        padding: '24px 24px 28px',
        fontFamily: SANS,
        color: TEXT,
        display: 'flex',
        flexDirection: 'column',
        gap: 20,
      }}
    >
      {/* Header */}
      <div>
        <div style={{ fontFamily: MONO, fontSize: 10, letterSpacing: '0.3em', textTransform: 'uppercase', color: SUN, marginBottom: 4 }}>
          Leads
        </div>
        <h3 style={{ margin: 0, fontFamily: DISPLAY, fontSize: 20, letterSpacing: '-0.01em', textTransform: 'uppercase', color: TEXT, lineHeight: 1 }}>
          Lead table
        </h3>
        <div style={{ fontFamily: MONO, fontSize: 10, color: MUTED, marginTop: 5, letterSpacing: '0.12em' }}>
          {leads.length} {leads.length === 1 ? 'lead' : 'leads'} total. Click a row to view detail.
        </div>
      </div>

      {leads.length === 0 ? (
        <div style={{ fontFamily: MONO, fontSize: 13, color: MUTED, padding: '32px 0', textAlign: 'center', letterSpacing: '0.08em' }}>
          No leads for this source and window.
        </div>
      ) : (
        <>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontFamily: MONO, fontSize: 12 }}>
              <thead>
                <tr style={{ borderBottom: `1px solid ${LINE_HI}` }}>
                  {colHeaders.map(col => (
                    <th
                      key={col.key}
                      onClick={() => toggleSort(col.key)}
                      style={{
                        padding: '8px 10px',
                        textAlign: 'left',
                        fontFamily: MONO,
                        fontSize: 10,
                        letterSpacing: '0.18em',
                        textTransform: 'uppercase',
                        color: sortKey === col.key ? SUN : MUTED,
                        cursor: 'pointer',
                        userSelect: 'none',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {col.label}<SortIcon col={col.key} />
                    </th>
                  ))}
                  <th style={{ padding: '8px 10px', textAlign: 'right', fontFamily: MONO, fontSize: 10, letterSpacing: '0.18em', textTransform: 'uppercase', color: MUTED, whiteSpace: 'nowrap' }}>
                    Revenue
                  </th>
                </tr>
              </thead>
              <tbody>
                {pageLeads.map((lead, i) => {
                  const chip = STATUS_CHIP[lead.status] ?? STATUS_CHIP['Unclosed'];
                  return (
                    <tr
                      key={lead.id}
                      onClick={() => setOpenLead(lead)}
                      style={{
                        borderBottom: `1px solid ${LINE}`,
                        background: i % 2 === 0 ? 'transparent' : 'rgba(255,255,255,0.02)',
                        cursor: 'pointer',
                      }}
                    >
                      <td style={{ padding: '10px 10px', color: SUBTLE, whiteSpace: 'nowrap', letterSpacing: '0.06em' }}>
                        {lead.created}
                      </td>
                      <td style={{ padding: '10px 10px', color: SUBTLE, whiteSpace: 'nowrap' }}>
                        {SOURCE_NAMES[lead.source] ?? lead.source}
                      </td>
                      <td style={{ padding: '10px 10px', whiteSpace: 'nowrap' }}>
                        <span
                          style={{
                            fontFamily: MONO,
                            fontSize: 10,
                            letterSpacing: '0.14em',
                            textTransform: 'uppercase',
                            color: chip.color,
                            background: chip.bg,
                            padding: '3px 9px',
                            borderRadius: 999,
                            border: `1px solid ${chip.color}33`,
                          }}
                        >
                          {lead.status}
                        </span>
                      </td>
                      <td style={{ padding: '10px 10px', color: MUTED, whiteSpace: 'nowrap' }}>
                        {lead.rep ?? '-'}
                      </td>
                      <td
                        style={{ padding: '10px 10px', textAlign: 'right', whiteSpace: 'nowrap' }}
                        onClick={(e) => e.stopPropagation()} // let RevenueCell handle its own click
                      >
                        <RevenueCell
                          lead={lead}
                          onRevenueChange={onRevenueChange}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 14,
                justifyContent: 'flex-end',
              }}
            >
              <span style={{ fontFamily: MONO, fontSize: 11, color: MUTED, letterSpacing: '0.1em' }}>
                Page {page} of {totalPages}
              </span>
              <button
                onClick={() => setPage(p => Math.max(1, p - 1))}
                disabled={page <= 1}
                style={{
                  padding: '7px 16px',
                  borderRadius: 999,
                  border: `1px solid ${LINE_HI}`,
                  background: 'transparent',
                  color: page <= 1 ? MUTED : SUBTLE,
                  fontFamily: MONO,
                  fontSize: 10,
                  letterSpacing: '0.16em',
                  textTransform: 'uppercase',
                  cursor: page <= 1 ? 'not-allowed' : 'pointer',
                  opacity: page <= 1 ? 0.4 : 1,
                }}
              >
                Previous
              </button>
              <button
                onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
                style={{
                  padding: '7px 16px',
                  borderRadius: 999,
                  border: `1px solid ${LINE_HI}`,
                  background: 'transparent',
                  color: page >= totalPages ? MUTED : SUBTLE,
                  fontFamily: MONO,
                  fontSize: 10,
                  letterSpacing: '0.16em',
                  textTransform: 'uppercase',
                  cursor: page >= totalPages ? 'not-allowed' : 'pointer',
                  opacity: page >= totalPages ? 0.4 : 1,
                }}
              >
                Next
              </button>
            </div>
          )}
        </>
      )}

      {/* Lead drilldown drawer */}
      {openLead && (
        <LeadDrilldownDrawer
          lead={openLead}
          onClose={() => setOpenLead(null)}
        />
      )}
    </div>
  );
}
