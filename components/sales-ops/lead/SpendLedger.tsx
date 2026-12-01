'use client';

// SpendLedger
// Paginated, sortable table of LeadSpendEntry rows.
// Sales Ops: sees Add + Edit buttons.
// Non-salesops: display-only (empty state = "No entries.").
// Fetches from /api/sales-ops/spend/ledger with server-side pagination (?page=N).
// sourceId: when set, scopes to that source. When null/undefined, shows all sources.

import { useState, useEffect, useCallback } from 'react';
import type { LeadSpendEntry } from '../../../lib/sales-ops/types';
import { useRole } from '../../../lib/sales-ops/auth';
import SpendEntryDrawer from './SpendEntryDrawer';

const INK = '#0D1023';
const SURFACE = '#171B38';
const SURFACE_HI = '#242A58';
const LINE = 'rgba(255,255,255,0.08)';
const LINE_HI = 'rgba(255,255,255,0.15)';
const TEXT = '#FFFFFF';
const SUBTLE = '#CED3E8';
const MUTED = '#8B91B5';
const SUN = '#FAD646';
const SANS = 'var(--font-gibson-sans), -apple-system, system-ui, sans-serif';
const DISPLAY = 'var(--font-gibson-display), "Archivo Black", Impact, sans-serif';
const MONO = 'var(--font-gibson-mono), ui-monospace, monospace';

function fmt$$(n: number): string {
  if (Math.abs(n) >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (Math.abs(n) >= 1_000) return `$${(n / 1_000).toFixed(1)}k`;
  return `$${n.toFixed(0)}`;
}

type SortKey = 'date' | 'source' | 'amountUsd' | 'quantity' | 'rep' | 'team' | 'region';
type SortDir = 'asc' | 'desc';

const SOURCE_NAMES: Record<string, string> = {
  'src-a': 'Source A',
  'src-b': 'Source B',
  'src-c': 'Source C',
};

interface LedgerApiResponse {
  entries: LeadSpendEntry[];
  total: number;
  page: number;
  totalPages: number;
}

export interface SpendLedgerProps {
  sourceId?: string;      // undefined = all sources (overview mode)
  initialPage?: number;   // defaults to 1
}

export default function SpendLedger({ sourceId, initialPage = 1 }: SpendLedgerProps) {
  const role = useRole();
  const isSalesOps = role === 'salesops';

  const [page, setPage] = useState(initialPage);
  const [entries, setEntries] = useState<LeadSpendEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const [sortKey, setSortKey] = useState<SortKey>('date');
  const [sortDir, setSortDir] = useState<SortDir>('desc');

  // Drawer state
  const [drawerMode, setDrawerMode] = useState<'create' | 'edit' | null>(null);
  const [editEntry, setEditEntry] = useState<LeadSpendEntry | undefined>(undefined);

  const fetchPage = useCallback(async (p: number) => {
    setLoading(true);
    setFetchError(null);
    try {
      const qs = new URLSearchParams({ page: String(p) });
      if (sourceId) qs.set('source', sourceId);
      const res = await fetch(`/api/sales-ops/spend/ledger?${qs.toString()}`);
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setFetchError((data as { error?: string }).error ?? `Error ${res.status}`);
        return;
      }
      const data: LedgerApiResponse = await res.json();
      setEntries(data.entries);
      setTotal(data.total);
      setPage(data.page);
      setTotalPages(data.totalPages);
    } catch {
      setFetchError('Could not load ledger entries.');
    } finally {
      setLoading(false);
    }
  }, [sourceId]);

  useEffect(() => {
    fetchPage(page);
  }, [fetchPage, page]);

  // Client-side sort of the current page
  const sorted = [...entries].sort((a, b) => {
    const av = a[sortKey] ?? '';
    const bv = b[sortKey] ?? '';
    if (av < bv) return sortDir === 'asc' ? -1 : 1;
    if (av > bv) return sortDir === 'asc' ? 1 : -1;
    return 0;
  });

  function toggleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    } else {
      setSortKey(key);
      setSortDir('desc');
    }
  }

  function SortIcon({ col }: { col: SortKey }) {
    if (sortKey !== col) return <span style={{ color: LINE_HI, marginLeft: 4 }}>+</span>;
    return <span style={{ color: SUN, marginLeft: 4 }}>{sortDir === 'asc' ? '/' : '\\'}</span>;
  }

  function handleSave(saved: LeadSpendEntry) {
    setDrawerMode(null);
    setEditEntry(undefined);
    // Refresh current page so the new/updated entry appears
    fetchPage(page);
  }

  function handleDelete(_id: string) {
    setDrawerMode(null);
    setEditEntry(undefined);
    fetchPage(page);
  }

  function openCreate() {
    setEditEntry(undefined);
    setDrawerMode('create');
  }

  function openEdit(entry: LeadSpendEntry) {
    setEditEntry(entry);
    setDrawerMode('edit');
  }

  const showOverviewSource = !sourceId; // show Source column only in all-source overview

  const colHeaders: Array<{ key: SortKey; label: string; align: 'left' | 'right' }> = [
    { key: 'date', label: 'Date', align: 'left' },
    ...(showOverviewSource ? [{ key: 'source' as SortKey, label: 'Source', align: 'left' as const }] : []),
    { key: 'amountUsd', label: 'Amount', align: 'right' },
    { key: 'quantity', label: 'Qty', align: 'right' },
    { key: 'rep', label: 'Rep', align: 'left' },
    { key: 'team', label: 'Team', align: 'left' },
    { key: 'region', label: 'Region', align: 'left' },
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
      {/* Header row */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
        <div style={{ flex: 1 }}>
          <div style={{ fontFamily: MONO, fontSize: 10, letterSpacing: '0.3em', textTransform: 'uppercase', color: SUN, marginBottom: 4 }}>
            {showOverviewSource ? 'All sources' : SOURCE_NAMES[sourceId ?? ''] ?? sourceId}
          </div>
          <h3 style={{ margin: 0, fontFamily: DISPLAY, fontSize: 20, letterSpacing: '-0.01em', textTransform: 'uppercase', color: TEXT, lineHeight: 1 }}>
            Spend ledger
          </h3>
          {!loading && (
            <div style={{ fontFamily: MONO, fontSize: 10, color: MUTED, marginTop: 5, letterSpacing: '0.12em' }}>
              {total} {total === 1 ? 'entry' : 'entries'} total
            </div>
          )}
        </div>
        {isSalesOps && (
          <button
            onClick={openCreate}
            style={{
              padding: '9px 18px',
              borderRadius: 999,
              border: 'none',
              background: SUN,
              color: INK,
              fontFamily: MONO,
              fontSize: 11,
              letterSpacing: '0.18em',
              textTransform: 'uppercase',
              cursor: 'pointer',
              fontWeight: 700,
              flexShrink: 0,
            }}
          >
            + Add entry
          </button>
        )}
      </div>

      {/* Loading state */}
      {loading && (
        <div style={{ fontFamily: MONO, fontSize: 12, color: MUTED, padding: '24px 0', textAlign: 'center', letterSpacing: '0.1em' }}>
          Loading...
        </div>
      )}

      {/* Error state */}
      {!loading && fetchError && (
        <div style={{ fontFamily: MONO, fontSize: 12, color: '#FF5E7A', padding: '12px 16px', background: 'rgba(255,94,122,0.08)', borderRadius: 8, letterSpacing: '0.06em' }}>
          {fetchError}
        </div>
      )}

      {/* Empty state */}
      {!loading && !fetchError && sorted.length === 0 && (
        <div style={{ fontFamily: MONO, fontSize: 13, color: MUTED, padding: '32px 0', textAlign: 'center', letterSpacing: '0.08em' }}>
          {isSalesOps
            ? 'No entries yet. Add one to get started.'
            : 'No entries.'}
        </div>
      )}

      {/* Table */}
      {!loading && !fetchError && sorted.length > 0 && (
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
                      textAlign: col.align,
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
                {/* Note column (not sortable) */}
                <th style={{ padding: '8px 10px', textAlign: 'left', fontFamily: MONO, fontSize: 10, letterSpacing: '0.18em', textTransform: 'uppercase', color: MUTED, whiteSpace: 'nowrap' }}>
                  Note
                </th>
                {/* Entered by column */}
                <th style={{ padding: '8px 10px', textAlign: 'left', fontFamily: MONO, fontSize: 10, letterSpacing: '0.18em', textTransform: 'uppercase', color: MUTED, whiteSpace: 'nowrap' }}>
                  Entered by
                </th>
                {/* Actions column: only rendered for Sales Ops */}
                {isSalesOps && (
                  <th style={{ padding: '8px 10px', textAlign: 'right', fontFamily: MONO, fontSize: 10, letterSpacing: '0.18em', textTransform: 'uppercase', color: MUTED, whiteSpace: 'nowrap' }}>
                    Actions
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {sorted.map((entry, i) => (
                <tr
                  key={entry.id}
                  style={{
                    borderBottom: `1px solid ${LINE}`,
                    background: i % 2 === 0 ? 'transparent' : 'rgba(255,255,255,0.02)',
                  }}
                >
                  <td style={{ padding: '9px 10px', textAlign: 'left', color: SUBTLE, letterSpacing: '0.06em', whiteSpace: 'nowrap' }}>
                    {entry.date}
                  </td>
                  {showOverviewSource && (
                    <td style={{ padding: '9px 10px', textAlign: 'left', color: SUBTLE, letterSpacing: '0.06em', whiteSpace: 'nowrap' }}>
                      {SOURCE_NAMES[entry.source] ?? entry.source}
                    </td>
                  )}
                  <td style={{ padding: '9px 10px', textAlign: 'right', color: TEXT, fontFamily: MONO, letterSpacing: '0.06em', whiteSpace: 'nowrap' }}>
                    {fmt$$(entry.amountUsd)}
                  </td>
                  <td style={{ padding: '9px 10px', textAlign: 'right', color: MUTED, whiteSpace: 'nowrap' }}>
                    {entry.quantity ?? '-'}
                  </td>
                  <td style={{ padding: '9px 10px', textAlign: 'left', color: MUTED, whiteSpace: 'nowrap' }}>
                    {entry.rep ?? '-'}
                  </td>
                  <td style={{ padding: '9px 10px', textAlign: 'left', color: MUTED, whiteSpace: 'nowrap' }}>
                    {entry.team ?? '-'}
                  </td>
                  <td style={{ padding: '9px 10px', textAlign: 'left', color: MUTED, whiteSpace: 'nowrap' }}>
                    {entry.region ?? '-'}
                  </td>
                  <td style={{ padding: '9px 10px', textAlign: 'left', color: SUBTLE, maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {entry.note || '-'}
                  </td>
                  <td style={{ padding: '9px 10px', textAlign: 'left', color: MUTED, whiteSpace: 'nowrap', letterSpacing: '0.06em' }}>
                    {entry.enteredBy}
                  </td>
                  {isSalesOps && (
                    <td style={{ padding: '9px 10px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                      <button
                        onClick={() => openEdit(entry)}
                        style={{
                          padding: '5px 12px',
                          borderRadius: 999,
                          border: `1px solid ${LINE_HI}`,
                          background: 'transparent',
                          color: SUBTLE,
                          fontFamily: MONO,
                          fontSize: 10,
                          letterSpacing: '0.16em',
                          textTransform: 'uppercase',
                          cursor: 'pointer',
                        }}
                      >
                        Edit
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination */}
      {!loading && totalPages > 1 && (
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

      {/* Entry drawer */}
      {drawerMode && (
        <SpendEntryDrawer
          mode={drawerMode}
          entry={editEntry}
          defaultSource={sourceId}
          onSave={handleSave}
          onDelete={handleDelete}
          onClose={() => { setDrawerMode(null); setEditEntry(undefined); }}
        />
      )}
    </div>
  );
}
