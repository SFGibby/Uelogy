'use client';

// BlitzPanel -- Big Board skin
// Flat list of blitzes sorted by startDate ascending.
// Active chip: good variant. Upcoming chip: mute variant.
// All fields except region are optional; missing values render as a hair space.

import { useCallback, useEffect, useMemo, useState } from 'react';
import BlitzEntryDrawer from './BlitzEntryDrawer';
import type { BlitzEntry, BlitzFocus } from '../../../lib/sales-ops/types';
import { useRole } from '../../../lib/sales-ops/auth';
import { BIGBOARD } from '../../../lib/sales-ops/reporting-design';
import { BBCard, BBChip, BBButton, BBStatTile } from '../reporting/primitives';
import type { BigBoardChipVariant } from '../../../lib/sales-ops/reporting-design';
import { MOCK_BOOKINGS } from '../../../lib/sales-ops/fake-bookings-data';

// Local-date (not UTC) YYYY-MM-DD. UTC flips ahead of local evening.
const _now = new Date();
const TODAY = `${_now.getFullYear()}-${String(_now.getMonth() + 1).padStart(2, '0')}-${String(_now.getDate()).padStart(2, '0')}`;

// v15: blitzes auto-hide 7 days after end_date; "Show past" toggle brings them back.
const _hideCut = new Date(_now);
_hideCut.setDate(_hideCut.getDate() - 7);
const HIDE_CUTOFF = `${_hideCut.getFullYear()}-${String(_hideCut.getMonth() + 1).padStart(2, '0')}-${String(_hideCut.getDate()).padStart(2, '0')}`;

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

interface BlitzBookingsSummary {
  total: number;
  direct: number;
  thirdParty: number;
  hvac: number;
  batteryOnly: number;
}

// Count bookings in a blitz's window + geography.
// Match rules: region = blitz.region. If blitz has a state, also require
// state match. If blitz has both start + end, scope by date range. Missing
// blitz dates fall back to the all-time count so the panel is still useful
// on TBD-dated blitzes.
function summarizeBlitzBookings(blitz: BlitzEntry): BlitzBookingsSummary {
  const out: BlitzBookingsSummary = { total: 0, direct: 0, thirdParty: 0, hvac: 0, batteryOnly: 0 };
  for (const b of MOCK_BOOKINGS) {
    if (b.region !== blitz.region) continue;
    if (blitz.state && b.state !== blitz.state) continue;
    if (blitz.startDate && b.date < blitz.startDate) continue;
    if (blitz.endDate   && b.date > blitz.endDate)   continue;
    out.total++;
    if (b.is_battery_only) out.batteryOnly++;
    else if (b.lane === 'Direct')     out.direct++;
    else if (b.lane === '3rd Party')  out.thirdParty++;
    else if (b.lane === 'HVAC')       out.hvac++;
  }
  return out;
}

function BlitzRow({
  blitz,
  onEdit,
  canEdit,
  expanded,
  onToggleExpand,
}: {
  blitz: BlitzEntry;
  onEdit: (b: BlitzEntry) => void;
  canEdit: boolean;
  expanded: boolean;
  onToggleExpand: () => void;
}) {
  const status = blitzStatus(blitz);
  const hasDateRange = blitz.startDate && blitz.endDate;
  const dateRange = hasDateRange
    ? `${formatDate(blitz.startDate!)} \u2013 ${formatDate(blitz.endDate!)}`
    : MISSING;

  const focusChips = blitz.focus && blitz.focus.length > 0
    ? blitz.focus
    : null;

  // Compute booking summary only when the row expands -- cheap filter but
  // no need to run it for every collapsed row.
  const summary = useMemo(
    () => (expanded ? summarizeBlitzBookings(blitz) : null),
    [expanded, blitz],
  );

  const rowBorder = expanded ? 'none' : `1px solid ${BIGBOARD.line}`;
  const cellBase: React.CSSProperties = { padding: '8px 12px', borderBottom: rowBorder };

  return (
    <>
      <tr
        onClick={onToggleExpand}
        style={{ cursor: 'pointer', background: expanded ? BIGBOARD.surfaceSub : 'transparent' }}
      >
        <td style={{ ...cellBase, width: 28, textAlign: 'center' }}>
          <svg
            width={12}
            height={12}
            viewBox="0 0 16 16"
            aria-hidden
            style={{
              transform: expanded ? 'rotate(90deg)' : 'rotate(0deg)',
              transition: 'transform 160ms ease',
              color: BIGBOARD.inkBody,
              verticalAlign: 'middle',
            }}
          >
            <path d="M6 4l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </td>
        <td style={{ ...cellBase, color: BIGBOARD.ink, fontFamily: BIGBOARD.fontSans, fontSize: 14 }}>
          {blitz.region}
        </td>
        <td style={{ ...cellBase, color: BIGBOARD.ink, fontFamily: BIGBOARD.fontMono, fontSize: 13 }}>
          {blitz.state ?? MISSING}
        </td>
        <td style={{ ...cellBase, color: BIGBOARD.inkBody, fontFamily: BIGBOARD.fontMono, fontSize: 12, whiteSpace: 'nowrap' }}>
          {dateRange}
        </td>
        <td style={cellBase}>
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
        <td style={cellBase}>
          <BBChip variant={status === 'active' ? 'good' : status === 'past' ? 'mute' : 'acc'}>
            {status.toUpperCase()}
          </BBChip>
        </td>
        <td style={{ ...cellBase, textAlign: 'right', fontFamily: BIGBOARD.fontMono, fontSize: 13, color: BIGBOARD.ink }}>
          {blitz.forecastedBookings != null ? String(blitz.forecastedBookings) : MISSING}
        </td>
        <td style={{ ...cellBase, textAlign: 'right' }} onClick={e => e.stopPropagation()}>
          {canEdit && (
            <BBButton variant="ghost" small onClick={() => onEdit(blitz)}>
              Edit
            </BBButton>
          )}
        </td>
      </tr>
      {expanded && summary && (() => {
        // Apportion the blitz's forecasted bookings across lanes
        // proportional to actual mix, mirroring the ForecastTable logic.
        // When no actuals yet, split evenly across visible lanes. When the
        // blitz has no forecast at all, every forecast/variance cell reads '--'.
        const s = summary; // non-null alias for TS narrowing inside closures
        const fcst = blitz.forecastedBookings ?? null;
        const laneRowsData = [
          { label: 'Direct',       actual: s.direct,      show: true },
          { label: '3rd Party',    actual: s.thirdParty,  show: true },
          { label: 'HVAC',         actual: s.hvac,        show: true },
          { label: 'Battery Only', actual: s.batteryOnly, show: s.batteryOnly > 0 },
        ].filter(r => r.show);
        function laneForecast(actual: number): number | null {
          if (fcst == null) return null;
          if (s.total === 0) return fcst / laneRowsData.length;
          return (actual / s.total) * fcst;
        }
        const totalVar = fcst !== null ? s.total - fcst : null;
        return (
          <tr style={{ background: BIGBOARD.surfaceSub }}>
            <td colSpan={8} style={{ padding: '12px 16px 16px', borderBottom: `1px solid ${BIGBOARD.line}` }}>
              <div style={{ fontFamily: BIGBOARD.fontMono, fontSize: 10, letterSpacing: '0.14em', textTransform: 'uppercase', color: BIGBOARD.inkSubtle, marginBottom: 8 }}>
                Bookings during this blitz &middot; {blitz.region}
                {blitz.state ? ` \u00b7 ${blitz.state}` : ''}
                {hasDateRange ? ` \u00b7 ${dateRange}` : ' \u00b7 all time (no dates set)'}
              </div>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontFamily: BIGBOARD.fontMono, fontSize: 12 }}>
                <thead>
                  <tr style={{ color: BIGBOARD.inkSubtle, fontFamily: BIGBOARD.fontSans, fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.1em' }}>
                    <th style={{ textAlign: 'left',  padding: '4px 10px', borderBottom: `1px solid ${BIGBOARD.lineLight}` }}>Type</th>
                    <th style={{ textAlign: 'right', padding: '4px 10px', borderBottom: `1px solid ${BIGBOARD.lineLight}` }}>Actual</th>
                    <th style={{ textAlign: 'right', padding: '4px 10px', borderBottom: `1px solid ${BIGBOARD.lineLight}` }}>Forecast</th>
                    <th style={{ textAlign: 'right', padding: '4px 10px', borderBottom: `1px solid ${BIGBOARD.lineLight}` }}>Variance</th>
                  </tr>
                </thead>
                <tbody>
                  {laneRowsData.map(lr => {
                    const lf = laneForecast(lr.actual);
                    const v = lf !== null ? lr.actual - lf : null;
                    const vColor = v !== null ? (v >= 0 ? BIGBOARD.good : BIGBOARD.bad) : BIGBOARD.inkMuted;
                    return (
                      <tr key={lr.label}>
                        <td style={{ textAlign: 'left',  padding: '4px 10px', color: BIGBOARD.inkBody, fontFamily: BIGBOARD.fontSans, fontSize: 13 }}>{lr.label}</td>
                        <td style={{ textAlign: 'right', padding: '4px 10px', color: BIGBOARD.ink }}>{lr.actual}</td>
                        <td style={{ textAlign: 'right', padding: '4px 10px', color: BIGBOARD.inkBody }}>{lf !== null ? Math.round(lf * 10) / 10 : '--'}</td>
                        <td style={{ textAlign: 'right', padding: '4px 10px', color: vColor, fontWeight: v !== null ? 600 : 400 }}>{v !== null ? (v >= 0 ? `+${Math.round(v * 10) / 10}` : String(Math.round(v * 10) / 10)) : '--'}</td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr style={{ borderTop: `1.5px solid ${BIGBOARD.ink}` }}>
                    <td style={{ textAlign: 'left',  padding: '6px 10px', color: BIGBOARD.ink, fontFamily: BIGBOARD.fontSans, fontSize: 13, fontWeight: 700 }}>Total</td>
                    <td style={{ textAlign: 'right', padding: '6px 10px', color: BIGBOARD.ink, fontWeight: 700 }}>{s.total}</td>
                    <td style={{ textAlign: 'right', padding: '6px 10px', color: BIGBOARD.inkBody, fontWeight: 700 }}>{fcst !== null ? fcst : '--'}</td>
                    <td style={{ textAlign: 'right', padding: '6px 10px', color: totalVar !== null ? (totalVar >= 0 ? BIGBOARD.good : BIGBOARD.bad) : BIGBOARD.inkMuted, fontWeight: totalVar !== null ? 700 : 400 }}>{totalVar !== null ? (totalVar >= 0 ? `+${totalVar}` : String(totalVar)) : '--'}</td>
                  </tr>
                </tfoot>
              </table>
              {s.total === 0 && fcst == null && (
                <div style={{ marginTop: 10, fontFamily: BIGBOARD.fontSans, fontSize: 12, color: BIGBOARD.inkSubtle }}>
                  No actuals yet and no forecast set for this blitz.
                </div>
              )}
            </td>
          </tr>
        );
      })()}
    </>
  );
}

export default function BlitzPanel() {
  const role = useRole();
  const canEdit = role === 'salesops';

  const [blitzes, setBlitzes] = useState<BlitzEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState<string | null>(null);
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

  // v15: hide blitzes whose end_date is older than 7 days (per Samuel: "blitz should hide
  // itself probably a week after it was completed"). "Show past" toggle reveals them.
  const visible = showPast
    ? blitzes
    : blitzes.filter(b => !(b.endDate && b.endDate < HIDE_CUTOFF));
  const sorted = [...visible].sort((a, b) => {
    const aDate = a.startDate ?? '9999-12-31';
    const bDate = b.startDate ?? '9999-12-31';
    return aDate.localeCompare(bDate);
  });

  const activeCount = blitzes.filter(b => blitzStatus(b) === 'active').length;
  const upcomingCount = blitzes.filter(b => blitzStatus(b) === 'upcoming').length;
  // Past count = any blitz with end_date older than 7 days (hidden by default).
  const pastCount = blitzes.filter(b => b.endDate && b.endDate < HIDE_CUTOFF).length;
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
                {['', 'Division', 'State', 'Date Range', 'Focus', 'Status', 'Forecast', ''].map((h, i) => (
                  <th
                    key={i}
                    style={{
                      textAlign: i >= 6 ? 'right' : 'left',
                      padding: '7px 12px',
                      borderBottom: `1px solid ${BIGBOARD.line}`,
                      fontFamily: BIGBOARD.fontSans,
                      fontSize: 12,
                      fontWeight: 600,
                      color: BIGBOARD.inkBody,
                      textTransform: 'uppercase',
                      letterSpacing: '0.04em',
                      width: i === 0 ? 28 : undefined,
                    }}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sorted.map(b => (
                <BlitzRow
                  key={b.id}
                  blitz={b}
                  onEdit={openEdit}
                  canEdit={canEdit}
                  expanded={expandedId === b.id}
                  onToggleExpand={() => setExpandedId(expandedId === b.id ? null : b.id)}
                />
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
