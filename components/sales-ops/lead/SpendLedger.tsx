'use client';

// SpendLedger -- Big Board skin
// BBTable, BBButton. Add entry = BBButton primary. Edit per row = BBButton ghost small.

import { useState, useEffect, useCallback } from 'react';
import type { LeadSpendEntry } from '../../../lib/sales-ops/types';
import { useRole } from '../../../lib/sales-ops/auth';
import SpendEntryDrawer from './SpendEntryDrawer';
import { BIGBOARD } from '../../../lib/sales-ops/reporting-design';
import { BBCard, BBButton } from '../reporting/primitives';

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
  sourceId?: string;
  initialPage?: number;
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
  const [drawerMode, setDrawerMode] = useState<'create' | 'edit' | null>(null);
  const [editEntry, setEditEntry] = useState<LeadSpendEntry | undefined>(undefined);

  const showOverviewSource = !sourceId;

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

  useEffect(() => { fetchPage(page); }, [fetchPage, page]);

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

  function openCreate() { setEditEntry(undefined); setDrawerMode('create'); }
  function openEdit(entry: LeadSpendEntry) { setEditEntry(entry); setDrawerMode('edit'); }

  const colHeaders: Array<{ key: SortKey; label: string; align: 'left' | 'right' }> = [
    { key: 'date',      label: 'Date',   align: 'left' },
    ...(showOverviewSource ? [{ key: 'source' as SortKey, label: 'Source', align: 'left' as const }] : []),
    { key: 'amountUsd', label: 'Amount', align: 'right' },
    { key: 'quantity',  label: 'Qty',    align: 'right' },
    { key: 'rep',       label: 'Rep',    align: 'left' },
    { key: 'team',      label: 'Team',   align: 'left' },
    { key: 'region',    label: 'Division', align: 'left' },
  ];

  const sortArrow = (key: SortKey) => {
    if (sortKey !== key) return <span style={{ opacity: 0.3, marginLeft: 3 }}>\u2195</span>;
    return <span style={{ color: BIGBOARD.accent, marginLeft: 3 }}>{sortDir === 'asc' ? '\u2191' : '\u2193'}</span>;
  };

  return (
    <BBCard
      title={
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap', width: '100%', justifyContent: 'space-between' }}>
          <div>
            <span style={{ fontFamily: BIGBOARD.fontSans, fontSize: 15, fontWeight: 700, color: BIGBOARD.ink }}>
              Spend Ledger
            </span>
            {!loading && (
              <span style={{ fontFamily: BIGBOARD.fontSans, fontSize: 12, color: BIGBOARD.inkBody, marginLeft: 10 }}>
                {total} {total === 1 ? 'entry' : 'entries'}
              </span>
            )}
          </div>
          {isSalesOps && (
            <BBButton variant="primary" small onClick={openCreate}>
              + Add entry
            </BBButton>
          )}
        </div>
      }
      noPad
    >
      {loading && (
        <div style={{ fontFamily: BIGBOARD.fontSans, fontSize: 13, color: BIGBOARD.inkBody, padding: '24px 16px', textAlign: 'center' }}>
          Loading...
        </div>
      )}

      {!loading && fetchError && (
        <div style={{ fontFamily: BIGBOARD.fontSans, fontSize: 13, color: BIGBOARD.bad, padding: '12px 16px', background: BIGBOARD.chipBg.bad, margin: '12px 16px', borderRadius: BIGBOARD.radius }}>
          {fetchError}
        </div>
      )}

      {!loading && !fetchError && sorted.length === 0 && (
        <div style={{ fontFamily: BIGBOARD.fontSans, fontSize: 13, color: BIGBOARD.inkBody, padding: '32px 16px', textAlign: 'center' }}>
          {isSalesOps ? 'No entries yet. Add one to get started.' : 'No entries.'}
        </div>
      )}

      {!loading && !fetchError && sorted.length > 0 && (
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
                      textAlign: col.align,
                      borderBottom: `1.5px solid ${BIGBOARD.ink}`,
                      fontFamily: BIGBOARD.fontSans,
                      fontSize: 13,
                      fontWeight: 700,
                      color: sortKey === col.key ? BIGBOARD.accent : BIGBOARD.inkBody,
                      cursor: 'pointer',
                      userSelect: 'none',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {col.label}{sortArrow(col.key)}
                  </th>
                ))}
                <th style={{ padding: '7px 12px', textAlign: 'left', borderBottom: `1.5px solid ${BIGBOARD.ink}`, fontFamily: BIGBOARD.fontSans, fontSize: 13, fontWeight: 700, color: BIGBOARD.inkBody }}>Note</th>
                <th style={{ padding: '7px 12px', textAlign: 'left', borderBottom: `1.5px solid ${BIGBOARD.ink}`, fontFamily: BIGBOARD.fontSans, fontSize: 13, fontWeight: 700, color: BIGBOARD.inkBody }}>By</th>
                {isSalesOps && <th style={{ padding: '7px 12px', borderBottom: `1.5px solid ${BIGBOARD.ink}` }} />}
              </tr>
            </thead>
            <tbody>
              {sorted.map((entry) => (
                <tr key={entry.id}>
                  <td style={{ padding: '7px 12px', borderBottom: `1px solid ${BIGBOARD.line}`, color: BIGBOARD.ink, whiteSpace: 'nowrap', fontFamily: BIGBOARD.fontMono }}>{entry.date}</td>
                  {showOverviewSource && (
                    <td style={{ padding: '7px 12px', borderBottom: `1px solid ${BIGBOARD.line}`, color: BIGBOARD.ink, whiteSpace: 'nowrap' }}>
                      {SOURCE_NAMES[entry.source] ?? entry.source}
                    </td>
                  )}
                  <td style={{ padding: '7px 12px', borderBottom: `1px solid ${BIGBOARD.line}`, textAlign: 'right', color: BIGBOARD.ink, fontFamily: BIGBOARD.fontMono, whiteSpace: 'nowrap' }}>{fmt$$(entry.amountUsd)}</td>
                  <td style={{ padding: '7px 12px', borderBottom: `1px solid ${BIGBOARD.line}`, textAlign: 'right', color: BIGBOARD.inkBody, fontFamily: BIGBOARD.fontMono }}>{entry.quantity ?? '-'}</td>
                  <td style={{ padding: '7px 12px', borderBottom: `1px solid ${BIGBOARD.line}`, color: BIGBOARD.inkBody, whiteSpace: 'nowrap' }}>{entry.rep ?? '-'}</td>
                  <td style={{ padding: '7px 12px', borderBottom: `1px solid ${BIGBOARD.line}`, color: BIGBOARD.inkBody, whiteSpace: 'nowrap' }}>{entry.team ?? '-'}</td>
                  <td style={{ padding: '7px 12px', borderBottom: `1px solid ${BIGBOARD.line}`, color: BIGBOARD.inkBody, whiteSpace: 'nowrap' }}>{entry.region ?? '-'}</td>
                  <td style={{ padding: '7px 12px', borderBottom: `1px solid ${BIGBOARD.line}`, color: BIGBOARD.inkBody, maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{entry.note || '-'}</td>
                  <td style={{ padding: '7px 12px', borderBottom: `1px solid ${BIGBOARD.line}`, color: BIGBOARD.inkBody, whiteSpace: 'nowrap' }}>{entry.enteredBy}</td>
                  {isSalesOps && (
                    <td style={{ padding: '7px 12px', borderBottom: `1px solid ${BIGBOARD.line}`, textAlign: 'right' }}>
                      <BBButton variant="ghost" small onClick={() => openEdit(entry)}>Edit</BBButton>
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
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, justifyContent: 'flex-end', padding: '12px 16px', borderTop: `1px solid ${BIGBOARD.line}` }}>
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

      {drawerMode && (
        <SpendEntryDrawer
          mode={drawerMode}
          entry={editEntry}
          defaultSource={sourceId}
          onSave={(_saved: LeadSpendEntry) => { setDrawerMode(null); setEditEntry(undefined); fetchPage(page); }}
          onDelete={(_id: string) => { setDrawerMode(null); setEditEntry(undefined); fetchPage(page); }}
          onClose={() => { setDrawerMode(null); setEditEntry(undefined); }}
        />
      )}
    </BBCard>
  );
}
