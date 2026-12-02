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

import { BIGBOARD } from '../../../lib/sales-ops/reporting-design';
import { BBButton, BBChip } from '../reporting/primitives';
const SURFACE = BIGBOARD.surface;
const LINE = BIGBOARD.line;
const LINE_HI = BIGBOARD.lineHi;
const TEXT = BIGBOARD.ink;
const SUBTLE = BIGBOARD.ink;
const MUTED = BIGBOARD.inkBody;
const SUN = BIGBOARD.accent;
const GOOD = BIGBOARD.good;
const WARN = BIGBOARD.warn;
const BAD = BIGBOARD.bad;
const MONO = BIGBOARD.fontMono;
const SANS = BIGBOARD.fontSans;
const DISPLAY = BIGBOARD.fontSans;

const SOURCE_NAMES: Record<string, string> = {
  'src-a': 'Source A',
  'src-b': 'Source B',
  'src-c': 'Source C',
};

// Map lead status to BBChip variant
const STATUS_VARIANT: Record<string, 'good' | 'warn' | 'bad' | 'mute'> = {
  'Completed':   'good',
  'In Progress': 'warn',
  'Cancelled':   'bad',
  'Unclosed':    'mute',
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
        background: BIGBOARD.surface,
        border: `1px solid ${BIGBOARD.lineHi}`,
        borderRadius: BIGBOARD.radiusCard,
        boxShadow: BIGBOARD.shadowCard,
        fontFamily: BIGBOARD.fontSans,
        color: BIGBOARD.ink,
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
      }}
    >
      {/* Header */}
      <div style={{ padding: '12px 16px', borderBottom: `1px solid ${BIGBOARD.line}`, display: 'flex', alignItems: 'center', gap: 10 }}>
        <div style={{ fontFamily: BIGBOARD.fontSans, fontSize: 15, fontWeight: 700, color: BIGBOARD.ink }}>
          Lead Table
        </div>
        <div style={{ fontFamily: BIGBOARD.fontSans, fontSize: 13, color: BIGBOARD.inkBody, marginLeft: 4 }}>
          {leads.length} {leads.length === 1 ? 'lead' : 'leads'}. Click a row to view detail.
        </div>
      </div>

      {leads.length === 0 ? (
        <div style={{ fontFamily: BIGBOARD.fontSans, fontSize: 13, color: BIGBOARD.inkBody, padding: '32px 16px', textAlign: 'center' }}>
          No leads for this source and window.
        </div>
      ) : (
        <>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontFamily: BIGBOARD.fontSans, fontSize: 14 }}>
              <thead>
                <tr>
                  {colHeaders.map(col => (
                    <th
                      key={col.key}
                      onClick={() => toggleSort(col.key)}
                      style={{
                        padding: '7px 12px',
                        textAlign: 'left',
                        fontFamily: BIGBOARD.fontSans,
                        fontSize: 13,
                        fontWeight: 700,
                        borderBottom: `1.5px solid ${BIGBOARD.ink}`,
                        color: sortKey === col.key ? BIGBOARD.accent : BIGBOARD.inkBody,
                        cursor: 'pointer',
                        userSelect: 'none',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {col.label}
                      <span style={{ marginLeft: 3, opacity: sortKey === col.key ? 1 : 0.3 }}>
                        {sortKey === col.key ? (sortDir === 'asc' ? '\u2191' : '\u2193') : '\u2195'}
                      </span>
                    </th>
                  ))}
                  <th style={{ padding: '7px 12px', textAlign: 'right', fontFamily: BIGBOARD.fontSans, fontSize: 13, fontWeight: 700, borderBottom: `1.5px solid ${BIGBOARD.ink}`, color: BIGBOARD.inkBody }}>
                    Revenue
                  </th>
                </tr>
              </thead>
              <tbody>
                {pageLeads.map((lead, i) => {
                  const chipVariant = STATUS_VARIANT[lead.status] ?? 'mute';
                  return (
                    <tr
                      key={lead.id}
                      onClick={() => setOpenLead(lead)}
                      style={{
                        borderBottom: `1px solid ${BIGBOARD.line}`,
                        cursor: 'pointer',
                      }}
                    >
                      <td style={{ padding: '8px 12px', color: BIGBOARD.ink, whiteSpace: 'nowrap', fontFamily: BIGBOARD.fontMono, fontSize: 13 }}>
                        {lead.created}
                      </td>
                      <td style={{ padding: '8px 12px', color: BIGBOARD.ink, whiteSpace: 'nowrap', fontSize: 14 }}>
                        {SOURCE_NAMES[lead.source] ?? lead.source}
                      </td>
                      <td style={{ padding: '8px 12px', whiteSpace: 'nowrap' }}>
                        <BBChip variant={chipVariant}>{lead.status}</BBChip>
                      </td>
                      <td style={{ padding: '8px 12px', color: BIGBOARD.inkBody, whiteSpace: 'nowrap', fontSize: 14 }}>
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
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, justifyContent: 'flex-end', padding: '10px 16px', borderTop: `1px solid ${BIGBOARD.line}` }}>
              <span style={{ fontFamily: BIGBOARD.fontSans, fontSize: 13, color: BIGBOARD.inkBody }}>
                Page {page} of {totalPages}
              </span>
              <BBButton variant="ghost" small onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page <= 1}>
                Previous
              </BBButton>
              <BBButton variant="ghost" small onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page >= totalPages}>
                Next
              </BBButton>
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
