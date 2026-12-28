'use client';

// ForecastTable -- Big Board skin
// Booking COUNT forecast vs actual (not dollars).
// Columns: Region | Actual Bookings | Forecast Bookings | Variance (count) | Variance %
// Forecast column is click-to-edit (same pattern as RevenueCell in Lead Tracker).
// Forecast is null by default -- renders as "--". Enter a number to set it.
// Variance columns show "--" when forecast is null.

import React, { useRef, useState, useEffect, useCallback } from 'react';
import type { ForecastTableData, RegionForecastRow } from '../../../lib/sales-ops/booking-aggregates';
import { BIGBOARD } from '../../../lib/sales-ops/reporting-design';
import { BBCard, BBButton } from '../reporting/primitives';

const TH: React.CSSProperties = {
  textAlign: 'right',
  padding: '6px 12px',
  borderBottom: `1.5px solid ${BIGBOARD.ink}`,
  fontFamily: BIGBOARD.fontSans,
  fontSize: 13,
  fontWeight: 700,
  color: BIGBOARD.inkBody,
  whiteSpace: 'nowrap',
  verticalAlign: 'bottom',
};

const TD: React.CSSProperties = {
  textAlign: 'right',
  padding: '7px 12px',
  borderBottom: `1px solid ${BIGBOARD.line}`,
  fontFamily: BIGBOARD.fontMono,
  fontSize: 14,
  color: BIGBOARD.ink,
  whiteSpace: 'nowrap',
};

function fmtVariance(n: number): string {
  return n >= 0 ? `+${n}` : String(n);
}

// Inline-editable forecast cell. Saves to /api/sales-ops/region-forecast on Enter.
// v15: accepts optional `vertical` scope. When set, the forecast persists under
// composite key `${region}|${windowKey}:${vertical}`.
export function ForecastCell({
  region,
  windowKey,
  vertical,
  scope,
  currentValue,
  canEdit,
  onSaved,
  compact,
  autoEdit,
}: {
  region: string;
  windowKey: string;
  vertical?: string | null;
  // 'recruiting' stores a weekly recruiting goal instead of a bookings forecast.
  scope?: 'recruiting';
  currentValue: number | null;
  canEdit: boolean;
  onSaved: (region: string, windowKey: string, vertical: string | null, newForecast: number | null) => void;
  compact?: boolean;
  // Opens straight into the input (used when a product row is added on the fly).
  autoEdit?: boolean;
}) {
  const [editing, setEditing] = useState(!!autoEdit && canEdit);
  const [inputVal, setInputVal] = useState('');
  const [saving, setSaving] = useState(false);
  const [cellError, setCellError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [editing]);

  function startEdit(e: React.MouseEvent) {
    if (!canEdit) return;
    e.stopPropagation();
    setInputVal(currentValue != null ? String(currentValue) : '');
    setCellError(null);
    setEditing(true);
  }

  function cancelEdit() {
    setEditing(false);
    setCellError(null);
  }

  async function commitEdit() {
    const raw = inputVal.trim();
    const newForecast = raw === '' ? null : Number(raw);
    if (raw !== '') {
      if (isNaN(newForecast!) || !Number.isInteger(newForecast!) || (newForecast as number) < 0) {
        setCellError('Must be a whole number');
        return;
      }
    }
    setSaving(true);
    try {
      const res = await fetch('/api/sales-ops/region-forecast', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ region, window: windowKey, vertical: vertical ?? undefined, scope, forecast: newForecast }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setCellError((data as { error?: string }).error ?? `Error ${res.status}`);
        return;
      }
      setEditing(false);
      setCellError(null);
      onSaved(region, windowKey, vertical ?? null, newForecast);
    } catch {
      setCellError('Network error');
    } finally {
      setSaving(false);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') commitEdit();
    if (e.key === 'Escape') cancelEdit();
  }

  if (editing) {
    return (
      <div
        style={{ display: 'inline-flex', flexDirection: 'column', gap: 2, alignItems: 'flex-end' }}
        onClick={e => e.stopPropagation()}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <input
            ref={inputRef}
            type="number"
            value={inputVal}
            onChange={e => { setInputVal(e.target.value); setCellError(null); }}
            onKeyDown={handleKeyDown}
            onBlur={cancelEdit}
            disabled={saving}
            placeholder="e.g. 40"
            min={0}
            step={1}
            style={{
              width: compact ? 56 : 72,
              padding: '4px 8px',
              background: BIGBOARD.surface,
              border: `1.5px solid ${cellError ? BIGBOARD.bad : BIGBOARD.accent}`,
              borderRadius: BIGBOARD.radius,
              color: BIGBOARD.ink,
              fontFamily: BIGBOARD.fontMono,
              fontSize: compact ? 12 : 13,
              outline: 'none',
              textAlign: 'right',
            }}
          />
          <button
            onMouseDown={e => { e.preventDefault(); commitEdit(); }}
            style={{
              background: BIGBOARD.accent,
              border: 'none',
              borderRadius: BIGBOARD.radius,
              color: '#fff',
              cursor: 'pointer',
              width: 22,
              height: 22,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 11,
              flexShrink: 0,
            }}
            title="Save"
          >
            {'\u2713'}
          </button>
        </div>
        {cellError && (
          <span style={{ fontFamily: BIGBOARD.fontSans, fontSize: 11, color: BIGBOARD.bad }}>
            {cellError}
          </span>
        )}
        {saving && (
          <span style={{ fontFamily: BIGBOARD.fontSans, fontSize: 11, color: BIGBOARD.inkBody }}>
            Saving...
          </span>
        )}
      </div>
    );
  }

  const displayVal = currentValue != null ? String(currentValue) : '--';

  return (
    <span
      onClick={canEdit ? startEdit : undefined}
      title={canEdit ? `Click to set ${scope === 'recruiting' ? 'goal' : 'forecast'}${vertical ? ' for ' + vertical : ''}` : undefined}
      style={{
        fontFamily: BIGBOARD.fontMono,
        fontSize: compact ? 13 : 14,
        color: currentValue != null ? BIGBOARD.inkBody : BIGBOARD.inkMuted,
        cursor: canEdit ? 'text' : 'default',
        padding: '2px 4px',
        borderRadius: BIGBOARD.radius,
        display: 'inline-block',
        borderBottom: canEdit ? `1px dashed ${BIGBOARD.lineHi}` : 'none',
      }}
    >
      {displayVal}
      {canEdit && currentValue == null && (
        <span style={{ fontFamily: BIGBOARD.fontSans, fontSize: 10, color: BIGBOARD.accentAlt, marginLeft: 4, opacity: 0.75 }}>
          set
        </span>
      )}
    </span>
  );
}

// Recruiting side of the table: new Enzy accounts against the weekly goal each
// Divisional sets. Goals are stored per ISO week, so they are editable only when
// the view is exactly one week (weekKey set); longer views add the weeks up.
export interface RecruitingForecast {
  weekKey: string | null;
  rows: Array<{ division: string; newRecruits: number; goal: number | null }>;
}

interface ForecastTableProps {
  data: ForecastTableData;
  recruiting?: RecruitingForecast;
  onForecastUpdate?: (region: string, windowKey: string, vertical: string | null, forecast: number | null) => void;
  // When true, the table is read-only even for salesops users. Used for
  // quarter / annual views where the stored forecast grain is still weekly
  // and a rollup cell can't round-trip safely.
  readOnly?: boolean;
}

// Local-override key: `${region}|${vertical ?? ''}`
const overrideKey = (region: string, vertical: string | null) => `${region}|${vertical ?? ''}`;

export default function ForecastTable({ data, recruiting, onForecastUpdate, readOnly = false }: ForecastTableProps) {
  const canEdit = !readOnly;
  const [recruitGoals, setRecruitGoals] = useState<Map<string, number | null>>(new Map());
  useEffect(() => { setRecruitGoals(new Map()); }, [recruiting?.weekKey, data.windowKey]);
  const recruitRow = (division: string) => {
    const r = recruiting?.rows.find(x => x.division === division);
    const newRecruits = r?.newRecruits ?? 0;
    const goal = recruitGoals.has(division) ? recruitGoals.get(division) ?? null : r?.goal ?? null;
    return { newRecruits, goal, variance: goal === null ? null : newRecruits - goal };
  };
  const recruitCols = recruiting ? 3 : 0;

  const [editMode, setEditMode] = useState(false);
  const [expandedRegion, setExpandedRegion] = useState<string | null>(null);

  // v15: Local optimistic state keyed by (region, vertical). vertical='' means region-level.
  const [localForecasts, setLocalForecasts] = useState<Map<string, number | null>>(new Map());
  // Product rows added on the fly (region|vertical), so a forecast can be set
  // for a product that has no bookings yet without entering edit mode.
  const [addedVerticals, setAddedVerticals] = useState<Set<string>>(new Set());
  const [justAdded, setJustAdded] = useState<string | null>(null);

  // Reset local overrides when base data changes (e.g. window switch)
  useEffect(() => {
    setLocalForecasts(new Map());
    setAddedVerticals(new Set());
    setJustAdded(null);
  }, [data.windowKey]);

  const handleForecastSaved = useCallback((region: string, wKey: string, vertical: string | null, newForecast: number | null) => {
    setLocalForecasts(prev => {
      const next = new Map(prev);
      if (vertical === null) {
        // Region-level edit replaces product forecasts (server deletes them too).
        const vr = data.rows.find(r => r.region === region)?.verticalRows ?? [];
        for (const v of vr) next.set(overrideKey(region, v.vertical), null);
      }
      next.set(overrideKey(region, vertical), newForecast);
      return next;
    });
    onForecastUpdate?.(region, wKey, vertical, newForecast);
  }, [onForecastUpdate, data.rows]);

  // Merge local optimistic overrides into rows. Overrides apply at either the
  // region level (vertical='') or per-vertical. Region-level forecast is the
  // SUM of per-vertical overrides when any are set.
  const mergedRows = data.rows.map(row => {
    const vRows = (row.verticalRows ?? []).map(vr => {
      const key = overrideKey(row.region, vr.vertical);
      if (!localForecasts.has(key)) return vr;
      return { ...vr, forecastBookings: localForecasts.get(key) ?? null };
    });
    const regionLevelOverride = localForecasts.get(overrideKey(row.region, null));
    const anyVerticalForecast = vRows.some(v => v.forecastBookings !== null);
    const forecastBookings = anyVerticalForecast
      ? vRows.reduce((s, v) => s + (v.forecastBookings ?? 0), 0)
      : (regionLevelOverride !== undefined ? regionLevelOverride : row.forecastBookings);
    const varianceCount = forecastBookings !== null ? Math.round((row.actualBookings - forecastBookings) * 10) / 10 : null;
    const variancePct = (forecastBookings !== null && forecastBookings > 0)
      ? Math.round((row.actualBookings - forecastBookings) / forecastBookings * 1000) / 10
      : null;
    return { ...row, verticalRows: vRows, forecastBookings, varianceCount, variancePct };
  });

  // v15: Show all regions always — even ones with zero goal and zero actuals.
  // Samuel wants the full roster visible so he can see which regions haven't
  // moved yet. Previously we filtered out zero/zero rows in display mode.
  const rows = mergedRows;

  // Recompute totals from merged rows
  const totalActual = rows.reduce((s, r) => s + r.actualBookings, 0);
  const rowsWithForecast = rows.filter(r => r.forecastBookings !== null);
  const totalForecast = rowsWithForecast.length > 0
    ? Math.round(rowsWithForecast.reduce((s, r) => s + (r.forecastBookings as number), 0) * 10) / 10
    : null;
  const totalVarianceCount = totalForecast !== null ? Math.round((totalActual - totalForecast) * 10) / 10 : null;
  const totalVariancePct = (totalForecast !== null && totalForecast > 0)
    ? Math.round((totalActual - totalForecast) / totalForecast * 1000) / 10
    : null;

  const recruitTotals = (() => {
    if (!recruiting) return null;
    const rs = rows.map(r => recruitRow(r.region));
    const newRecruits = rs.reduce((s, r) => s + r.newRecruits, 0);
    const g = rs.filter(r => r.goal !== null);
    const goal = g.length ? g.reduce((s, r) => s + (r.goal as number), 0) : null;
    return { newRecruits, goal, variance: goal === null ? null : newRecruits - goal };
  })();
  const varCell = (v: number | null, extra?: React.CSSProperties) => (
    <td style={{ ...TD, ...extra, color: v !== null ? (v >= 0 ? BIGBOARD.good : BIGBOARD.bad) : BIGBOARD.inkMuted, fontWeight: v !== null ? 700 : 400 }}>
      {v !== null ? fmtVariance(v) : '--'}
    </td>
  );
  const SPLIT: React.CSSProperties = { borderLeft: `1px solid ${BIGBOARD.lineHi}` };

  return (
    <BBCard title="Forecast vs Actual by Division" noPad>
      {/* Header strip: grain + edit toggle */}
      <div
        style={{
          padding: '8px 16px 6px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          borderBottom: `1px solid ${BIGBOARD.line}`,
        }}
      >
        <div
          style={{
            fontFamily: BIGBOARD.fontMono,
            fontSize: 11,
            color: BIGBOARD.inkBody,
            opacity: 0.75,
            letterSpacing: '0.03em',
          }}
        >
          <span style={{ marginRight: 8, fontWeight: 600, opacity: 1 }}>{data.windowLabel}</span>
          {recruiting ? 'Bookings and new recruits' : 'Bookings'} against the forecast. Variance = Actual minus Forecast.
          {recruiting && !recruiting.weekKey && ' Recruit goals add up the weekly goals; pick a single week to edit them.'}
          {editMode && (
            <span style={{ marginLeft: 8, fontFamily: BIGBOARD.fontSans, fontSize: 11, color: BIGBOARD.accentAlt }}>
              Editing: all divisions visible. Fill in forecasts and press Save.
            </span>
          )}
        </div>
        {canEdit && (
          <BBButton
            variant={editMode ? 'primary' : 'ghost'}
            onClick={() => setEditMode(m => !m)}
          >
            {editMode ? 'Save' : 'Edit'}
          </BBButton>
        )}
      </div>
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead>
          {recruiting && (
            <tr>
              <th style={{ ...TH, borderBottom: 'none' }} colSpan={2} aria-hidden />
              <th style={{ ...TH, borderBottom: `1px solid ${BIGBOARD.line}`, textAlign: 'center', fontSize: 11, letterSpacing: '0.08em', textTransform: 'uppercase', color: BIGBOARD.inkSubtle }} colSpan={3}>Bookings</th>
              <th style={{ ...TH, ...SPLIT, borderBottom: `1px solid ${BIGBOARD.line}`, textAlign: 'center', fontSize: 11, letterSpacing: '0.08em', textTransform: 'uppercase', color: BIGBOARD.inkSubtle }} colSpan={3}>Recruiting</th>
            </tr>
          )}
          <tr>
            <th style={{ ...TH, width: 28 }} aria-hidden />
            <th style={{ ...TH, textAlign: 'left' }}>Division</th>
            <th style={TH}>Bookings</th>
            <th style={{ ...TH, color: BIGBOARD.inkBody, opacity: 0.8 }}>Forecast</th>
            <th style={TH}>Variance</th>
            {recruiting && (
              <>
                <th style={{ ...TH, ...SPLIT }}>New recruits</th>
                <th style={{ ...TH, color: BIGBOARD.inkBody, opacity: 0.8 }}>Goal</th>
                <th style={TH}>Variance</th>
              </>
            )}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const isPositive = (row.varianceCount ?? 0) >= 0;
            const varColor = isPositive ? BIGBOARD.good : BIGBOARD.bad;
            const expanded = expandedRegion === row.region;
            // v15: row-level canEdit is gated on isReadonly (Company baseline is request-only).
            const rowCanEdit = canEdit && !row.isReadonly;
            // Verticals to render in the expand row. Hide zero-both rows unless editing.
            // v15: 'Hollows' is hidden outside edit mode entirely (no filter chip, no display
            // row, no chart series — only a cell to enter the recruitment forecast against).
            const vRowsAll = row.verticalRows ?? [];
            const vRows = editMode
              ? vRowsAll
              : vRowsAll.filter(v =>
                  addedVerticals.has(overrideKey(row.region, v.vertical)) ||
                  (v.vertical !== 'Hollows' && (v.actualBookings > 0 || v.forecastBookings !== null)));
            // Products not shown yet that a forecast can still be set for.
            const addable = rowCanEdit && !editMode
              ? vRowsAll.filter(v => v.vertical !== 'Hollows' && !vRows.includes(v)).map(v => v.vertical)
              : [];
            return (
              <React.Fragment key={row.region}>
                <tr
                  onClick={() => setExpandedRegion(expanded ? null : row.region)}
                  style={{ cursor: 'pointer', background: expanded ? BIGBOARD.surfaceSub : 'transparent' }}
                >
                  <td style={{ ...TD, width: 28, textAlign: 'center' }}>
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
                  <td style={{ ...TD, textAlign: 'left', fontFamily: BIGBOARD.fontSans, color: BIGBOARD.ink, fontWeight: 500 }}>
                    {row.region}
                    {row.isReadonly && (
                      <span style={{ marginLeft: 6, fontSize: 10, color: BIGBOARD.inkSubtle, fontFamily: BIGBOARD.fontMono, letterSpacing: '0.08em' }}>
                        LOCKED
                      </span>
                    )}
                  </td>
                  <td style={{ ...TD, fontWeight: 600 }}>
                    {row.actualBookings}
                  </td>
                  <td style={{ ...TD, color: BIGBOARD.inkBody }} onClick={e => e.stopPropagation()}>
                    <ForecastCell
                      region={row.region}
                      windowKey={row.windowKey}
                      currentValue={row.forecastBookings}
                      canEdit={rowCanEdit}
                      onSaved={handleForecastSaved}
                    />
                  </td>
                  <td style={{ ...TD, color: row.varianceCount !== null ? varColor : BIGBOARD.inkMuted, fontWeight: row.varianceCount !== null ? 700 : 400 }}>
                    {row.varianceCount !== null ? fmtVariance(row.varianceCount) : '--'}
                  </td>
                  {recruiting && (() => {
                    const rr = recruitRow(row.region);
                    return (
                      <>
                        <td style={{ ...TD, ...SPLIT, fontWeight: 600 }}>{rr.newRecruits}</td>
                        <td style={{ ...TD, color: BIGBOARD.inkBody }} onClick={e => e.stopPropagation()}>
                          {recruiting.weekKey ? (
                            <ForecastCell
                              scope="recruiting"
                              region={row.region}
                              windowKey={recruiting.weekKey}
                              currentValue={rr.goal}
                              canEdit={canEdit}
                              onSaved={(division, _w, _v, value) => setRecruitGoals(prev => new Map(prev).set(division, value))}
                            />
                          ) : (rr.goal ?? '--')}
                        </td>
                        {varCell(rr.variance)}
                      </>
                    );
                  })()}
                </tr>
                {expanded && vRows.map(vr => {
                  const fcst = vr.forecastBookings;
                  const varCount = fcst !== null ? Math.round((vr.actualBookings - fcst) * 10) / 10 : null;
                  const varColorLane = varCount !== null ? (varCount >= 0 ? BIGBOARD.good : BIGBOARD.bad) : BIGBOARD.inkMuted;
                  return (
                    <tr key={`${row.region}-${vr.vertical}`} style={{ background: BIGBOARD.surfaceSub }}>
                      <td style={{ ...TD, width: 28 }} />
                      <td style={{ ...TD, textAlign: 'left', paddingLeft: 32, fontFamily: BIGBOARD.fontSans, fontSize: 13, color: BIGBOARD.inkBody }}>
                        {vr.vertical}
                      </td>
                      <td style={{ ...TD, fontFamily: BIGBOARD.fontMono, fontSize: 13, color: BIGBOARD.ink }}>
                        {vr.actualBookings}
                      </td>
                      <td style={{ ...TD, fontFamily: BIGBOARD.fontMono, fontSize: 13, color: BIGBOARD.inkBody }} onClick={e => e.stopPropagation()}>
                        <ForecastCell
                          region={row.region}
                          windowKey={row.windowKey}
                          vertical={vr.vertical}
                          currentValue={fcst}
                          canEdit={rowCanEdit}
                          onSaved={handleForecastSaved}
                          compact
                          autoEdit={justAdded === overrideKey(row.region, vr.vertical)}
                        />
                      </td>
                      <td style={{ ...TD, fontFamily: BIGBOARD.fontMono, fontSize: 13, color: varColorLane, fontWeight: varCount !== null ? 600 : 400 }}>
                        {varCount !== null ? fmtVariance(varCount) : '--'}
                      </td>
                      {recruiting && <td colSpan={3} style={{ ...TD, ...SPLIT }} />}
                    </tr>
                  );
                })}
                {expanded && addable.length > 0 && (
                  <tr style={{ background: BIGBOARD.surfaceSub }}>
                    <td style={{ ...TD, width: 28 }} />
                    <td colSpan={4 + recruitCols} style={{ ...TD, textAlign: 'left', paddingLeft: 32, fontFamily: BIGBOARD.fontSans, fontSize: 12, color: BIGBOARD.inkSubtle, whiteSpace: 'normal' }}>
                      <span style={{ marginRight: 8 }}>Add a product forecast:</span>
                      {addable.map(v => (
                        <button
                          key={v}
                          type="button"
                          onClick={e => {
                            e.stopPropagation();
                            const k = overrideKey(row.region, v);
                            setAddedVerticals(prev => new Set(prev).add(k));
                            setJustAdded(k);
                          }}
                          style={{
                            marginRight: 6, marginTop: 2, marginBottom: 2, padding: '2px 9px',
                            border: `1px solid ${BIGBOARD.lineHi}`, borderRadius: 999,
                            background: BIGBOARD.surface, color: BIGBOARD.inkBody,
                            fontFamily: BIGBOARD.fontSans, fontSize: 12, cursor: 'pointer',
                          }}
                        >
                          + {v}
                        </button>
                      ))}
                    </td>
                  </tr>
                )}
              </React.Fragment>
            );
          })}
        </tbody>
        <tfoot>
          <tr style={{ background: BIGBOARD.surfaceSub }}>
            <td style={{ ...TD, width: 28, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none' }} />
            <td style={{ ...TD, textAlign: 'left', fontFamily: BIGBOARD.fontSans, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none', color: BIGBOARD.ink }}>
              Total
            </td>
            <td style={{ ...TD, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none' }}>
              {totalActual}
            </td>
            <td style={{ ...TD, color: BIGBOARD.inkBody, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none' }}>
              {totalForecast !== null ? totalForecast : '--'}
            </td>
            <td style={{ ...TD, color: totalVarianceCount !== null ? (totalVarianceCount >= 0 ? BIGBOARD.good : BIGBOARD.bad) : BIGBOARD.inkMuted, fontWeight: totalVarianceCount !== null ? 700 : 400, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none' }}>
              {totalVarianceCount !== null ? fmtVariance(totalVarianceCount) : '--'}
            </td>
            {recruitTotals && (
              <>
                <td style={{ ...TD, ...SPLIT, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none' }}>{recruitTotals.newRecruits}</td>
                <td style={{ ...TD, color: BIGBOARD.inkBody, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none' }}>{recruitTotals.goal ?? '--'}</td>
                {varCell(recruitTotals.variance, { borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none' })}
              </>
            )}
          </tr>
        </tfoot>
      </table>
    </BBCard>
  );
}
