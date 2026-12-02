'use client';

// BlitzPanel -- Big Board skin
// Flat list of blitzes sorted by startDate ascending.
// Active chip: good variant. Upcoming chip: mute variant.
// All fields except region are optional; missing values render as a hair space.

import { useCallback, useEffect, useState } from 'react';
import BlitzEntryDrawer from './BlitzEntryDrawer';
import type { BlitzEntry, BlitzFocus } from '../../../lib/sales-ops/types';
import { useRole } from '../../../lib/sales-ops/auth';
import { BIGBOARD } from '../../../lib/sales-ops/reporting-design';
import { BBCard, BBChip, BBButton, BBStatTile } from '../reporting/primitives';
import type { BigBoardChipVariant } from '../../../lib/sales-ops/reporting-design';

// Local-date (not UTC) YYYY-MM-DD. UTC flips ahead of local evening.
const _now = new Date();
const TODAY = `${_now.getFullYear()}-${String(_now.getMonth() + 1).padStart(2, '0')}-${String(_now.getDate()).padStart(2, '0')}`;

// Map blitz focus to chip variant
const FOCUS_CHIP: Record<BlitzFocus, BigBoardChipVariant> = {
  'Direct':       'acc',
  'Battery Only': 'mute',
  'HVAC':         'warn',
  '3rd Party':    'good',
};

type BlitzStatus = 'active' | 'upcoming' | 'past';

function blitzStatus(b: BlitzEntry): BlitzStatus {
  if (b.endDate && b.endDate < TODAY) return 'past';
  if (!b.startDate || b.startDate > TODAY) return 'upcoming';
  return 'active';
}

function formatDate(iso: string): string {
  const d = new Date(iso + 'T00:00:00');
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

// Placeholder for missing optional blitz fields.
const MISSING = 'TBD';

function BlitzRow({
  blitz,
  onEdit,
  canEdit,
}: {
  blitz: BlitzEntry;
  onEdit: (b: BlitzEntry) => void;
  canEdit: boolean;
}) {
  const status = blitzStatus(blitz);
  const hasDateRange = blitz.startDate && blitz.endDate;
  const dateRange = hasDateRange
    ? `${formatDate(blitz.startDate!)} \u2013 ${formatDate(blitz.endDate!)}`
    : MISSING;

  const focusChips = blitz.focus && blitz.focus.length > 0
    ? blitz.focus
    : null;

  return (
    <tr>
      <td style={{ padding: '8px 12px', borderBottom: `1px solid ${BIGBOARD.line}`, color: BIGBOARD.ink, fontFamily: BIGBOARD.fontSans, fontSize: 14 }}>
        {blitz.region}
      </td>
      <td style={{ padding: '8px 12px', borderBottom: `1px solid ${BIGBOARD.line}`, color: BIGBOARD.ink, fontFamily: BIGBOARD.fontMono, fontSize: 13 }}>
        {blitz.state ?? MISSING}
      </td>
      <td style={{ padding: '8px 12px', borderBottom: `1px solid ${BIGBOARD.line}`, color: BIGBOARD.inkBody, fontFamily: BIGBOARD.fontMono, fontSize: 12, whiteSpace: 'nowrap' }}>
        {dateRange}
      </td>
      <td style={{ padding: '8px 12px', borderBottom: `1px solid ${BIGBOARD.line}` }}>
        {focusChips
          ? (
            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
              {focusChips.map(f => (
                <BBChip key={f} variant={FOCUS_CHIP[f] ?? 'mute'}>{f}</BBChip>
              ))}
            </div>
          )
          : <span style={{ color: BIGBOARD.inkMuted, fontSize: 13 }}>{MISSING}</span>
        }
      </td>
      <td style={{ padding: '8px 12px', borderBottom: `1px solid ${BIGBOARD.line}` }}>
        <BBChip variant={status === 'active' ? 'good' : status === 'past' ? 'mute' : 'acc'}>
          {status.toUpperCase()}
        </BBChip>
      </td>
      <td style={{ padding: '8px 12px', borderBottom: `1px solid ${BIGBOARD.line}`, textAlign: 'right', fontFamily: BIGBOARD.fontMono, fontSize: 13, color: BIGBOARD.ink }}>
        {blitz.forecastedBookings != null ? String(blitz.forecastedBookings) : MISSING}
      </td>
      <td style={{ padding: '8px 12px', borderBottom: `1px solid ${BIGBOARD.line}`, textAlign: 'right' }}>
        {canEdit && (
          <BBButton variant="ghost" small onClick={() => onEdit(blitz)}>
            Edit
          </BBButton>
        )}
      </td>
    </tr>
  );
}

export default function BlitzPanel() {
  const role = useRole();
  const canEdit = role === 'salesops';

  const [blitzes, setBlitzes] = useState<BlitzEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [drawerMode, setDrawerMode] = useState<'create' | 'edit' | null>(null);
  const [editingBlitz, setEditingBlitz] = useState<BlitzEntry | undefined>(undefined);
  const [showPast, setShowPast] = useState(false);

  const fetchBlitzes = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/sales-ops/blitzes');
      if (res.ok) {
        const data = await res.json() as BlitzEntry[];
        setBlitzes(data);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchBlitzes(); }, [fetchBlitzes]);

  function openAdd() { setEditingBlitz(undefined); setDrawerMode('create'); }
  function openEdit(b: BlitzEntry) { setEditingBlitz(b); setDrawerMode('edit'); }
  function closeDrawer() { setDrawerMode(null); setEditingBlitz(undefined); }
  function onSaved() { closeDrawer(); fetchBlitzes(); }

  // Filter past out unless toggled on; then sort by startDate ascending (no date → end)
  const visible = showPast
    ? blitzes
    : blitzes.filter(b => blitzStatus(b) !== 'past');
  const sorted = [...visible].sort((a, b) => {
    const aDate = a.startDate ?? '9999-12-31';
    const bDate = b.startDate ?? '9999-12-31';
    return aDate.localeCompare(bDate);
  });

  const activeCount = blitzes.filter(b => blitzStatus(b) === 'active').length;
  const upcomingCount = blitzes.filter(b => blitzStatus(b) === 'upcoming').length;
  const pastCount = blitzes.filter(b => blitzStatus(b) === 'past').length;
  const totalForecasted = sorted.reduce((s, b) => s + (b.forecastedBookings ?? 0), 0);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Summary row + Add button */}
      {/* Stat tiles hidden when both active and upcoming are zero -- the empty-state card below says it all */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {(activeCount > 0 || upcomingCount > 0) && (
            <>
              <BBStatTile label="Active" value={String(activeCount)} style={{ minWidth: 90 }} />
              <BBStatTile label="Upcoming" value={String(upcomingCount)} style={{ minWidth: 90 }} />
            </>
          )}
          {totalForecasted > 0 && (
            <BBStatTile label="Forecast Total" value={String(totalForecasted)} style={{ minWidth: 120 }} />
          )}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {pastCount > 0 && (
            <label style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              fontFamily: BIGBOARD.fontSans,
              fontSize: 12,
              color: BIGBOARD.inkBody,
              cursor: 'pointer',
              userSelect: 'none',
            }}>
              <input
                type="checkbox"
                checked={showPast}
                onChange={e => setShowPast(e.target.checked)}
                style={{ cursor: 'pointer' }}
              />
              Show past ({pastCount})
            </label>
          )}
          {canEdit && (
            <BBButton variant="primary" onClick={openAdd}>
              + Add Blitz
            </BBButton>
          )}
        </div>
      </div>

      {loading && (
        <div style={{ fontFamily: BIGBOARD.fontSans, fontSize: 13, color: BIGBOARD.inkBody, padding: '24px 0' }}>
          Loading blitzes...
        </div>
      )}

      {!loading && sorted.length === 0 && (
        <BBCard>
          <div style={{ textAlign: 'center', padding: '32px 0' }}>
            <div style={{ fontFamily: BIGBOARD.fontSans, fontSize: 15, fontWeight: 600, color: BIGBOARD.inkBody, marginBottom: 8 }}>
              No Active or Upcoming Blitzes
            </div>
            <div style={{ fontFamily: BIGBOARD.fontSans, fontSize: 13, color: BIGBOARD.inkBody }}>
              {canEdit ? 'Use "Add Blitz" to schedule one.' : 'Check back later.'}
            </div>
          </div>
        </BBCard>
      )}

      {!loading && sorted.length > 0 && (
        <BBCard noPad>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: BIGBOARD.surfaceSub }}>
                {['Region', 'State', 'Date Range', 'Focus', 'Status', 'Forecast', ''].map((h, i) => (
                  <th
                    key={i}
                    style={{
                      textAlign: i >= 5 ? 'right' : 'left',
                      padding: '7px 12px',
                      borderBottom: `1px solid ${BIGBOARD.line}`,
                      fontFamily: BIGBOARD.fontSans,
                      fontSize: 12,
                      fontWeight: 600,
                      color: BIGBOARD.inkBody,
                      textTransform: 'uppercase',
                      letterSpacing: '0.04em',
                    }}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sorted.map(b => (
                <BlitzRow key={b.id} blitz={b} onEdit={openEdit} canEdit={canEdit} />
              ))}
            </tbody>
          </table>
        </BBCard>
      )}

      {drawerMode && (
        <BlitzEntryDrawer
          mode={drawerMode}
          initial={editingBlitz}
          onClose={closeDrawer}
          onSaved={onSaved}
        />
      )}
    </div>
  );
}
