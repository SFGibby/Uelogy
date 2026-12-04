'use client';

// ForecastTable -- Big Board skin
// Booking COUNT forecast vs actual (not dollars).
// Columns: Region | Actual Bookings | Forecast Bookings | Variance (count) | Variance %
// Forecast column is click-to-edit (same pattern as RevenueCell in Lead Tracker).
// Forecast is null by default -- renders as "--". Enter a number to set it.
// Variance columns show "--" when forecast is null.

import React, { useRef, useState, useEffect, useCallback } from 'react';
import type { ForecastTableData, RegionForecastRow } from '../../../lib/sales-ops/booking-aggregates';
import { useRole } from '../../../lib/sales-ops/auth';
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
function ForecastCell({
  row,
  canEdit,
  onSaved,
}: {
  row: RegionForecastRow;
  canEdit: boolean;
  onSaved: (region: string, windowKey: string, newForecast: number | null) => void;
}) {
  const [editing, setEditing] = useState(false);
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
    setInputVal(row.forecastBookings != null ? String(row.forecastBookings) : '');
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
        body: JSON.stringify({ region: row.region, window: row.windowKey, forecast: newForecast }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setCellError((data as { error?: string }).error ?? `Error ${res.status}`);
        return;
      }
      setEditing(false);
      setCellError(null);
      onSaved(row.region, row.windowKey, newForecast);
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
              width: 72,
              padding: '4px 8px',
              background: BIGBOARD.surface,
              border: `1.5px solid ${cellError ? BIGBOARD.bad : BIGBOARD.accent}`,
              borderRadius: BIGBOARD.radius,
              color: BIGBOARD.ink,
              fontFamily: BIGBOARD.fontMono,
              fontSize: 13,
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

  const displayVal = row.forecastBookings != null ? String(row.forecastBookings) : '--';

  return (
    <span
      onClick={canEdit ? startEdit : undefined}
      title={canEdit ? 'Click to set forecast' : undefined}
      style={{
        fontFamily: BIGBOARD.fontMono,
        fontSize: 14,
        color: row.forecastBookings != null ? BIGBOARD.inkBody : BIGBOARD.inkMuted,
        cursor: canEdit ? 'text' : 'default',
        padding: '2px 4px',
        borderRadius: BIGBOARD.radius,
        display: 'inline-block',
        borderBottom: canEdit ? `1px dashed ${BIGBOARD.lineHi}` : 'none',
      }}
    >
      {displayVal}
      {canEdit && row.forecastBookings == null && (
        <span style={{ fontFamily: BIGBOARD.fontSans, fontSize: 10, color: BIGBOARD.accentAlt, marginLeft: 4, opacity: 0.75 }}>
          set
        </span>
      )}
    </span>
  );
}

interface ForecastTableProps {
  data: ForecastTableData;
  onForecastUpdate?: (region: string, windowKey: string, forecast: number | null) => void;
  // When true, the table is read-only even for salesops users. Used for
  // quarter / annual views where the stored forecast grain is still weekly
  // and a rollup cell can't round-trip safely.
  readOnly?: boolean;
}

export default function ForecastTable({ data, onForecastUpdate, readOnly = false }: ForecastTableProps) {
  const role = useRole();
  const canEdit = role === 'salesops' && !readOnly;

  const [editMode, setEditMode] = useState(false);
  const [expandedRegion, setExpandedRegion] = useState<string | null>(null);

  // Local optimistic state: overlay of manual forecast values by region
  const [localForecasts, setLocalForecasts] = useState<Map<string, number | null>>(new Map());

  // Reset local overrides when base data changes (e.g. window switch)
  useEffect(() => {
    setLocalForecasts(new Map());
  }, [data.windowKey]);

  const handleForecastSaved = useCallback((region: string, wKey: string, newForecast: number | null) => {
    setLocalForecasts(prev => {
      const next = new Map(prev);
      next.set(region, newForecast);
      return next;
    });
    onForecastUpdate?.(region, wKey, newForecast);
  }, [onForecastUpdate]);

  // Merge local optimistic overrides into rows
  const mergedRows = data.rows.map(row => {
    if (!localForecasts.has(row.region)) return row;
    const forecastBookings = localForecasts.get(row.region) ?? null;
    const varianceCount = forecastBookings !== null ? row.actualBookings - forecastBookings : null;
    const variancePct = (forecastBookings !== null && forecastBookings > 0)
      ? Math.round((row.actualBookings - forecastBookings) / forecastBookings * 1000) / 10
      : null;
    return { ...row, forecastBookings, varianceCount, variancePct };
  });

  // Display mode: show only regions with a forecast OR actual bookings.
  // Edit mode: show all regions so Samuel can fill them in.
  const rows = editMode
    ? mergedRows
    : mergedRows.filter(r => r.forecastBookings !== null || r.actualBookings > 0);

  // Recompute totals from merged rows
  const totalActual = rows.reduce((s, r) => s + r.actualBookings, 0);
  const rowsWithForecast = rows.filter(r => r.forecastBookings !== null);
  const totalForecast = rowsWithForecast.length > 0
    ? rowsWithForecast.reduce((s, r) => s + (r.forecastBookings as number), 0)
    : null;
  const totalVarianceCount = totalForecast !== null ? totalActual - totalForecast : null;
  const totalVariancePct = (totalForecast !== null && totalForecast > 0)
    ? Math.round((totalActual - totalForecast) / totalForecast * 1000) / 10
    : null;

  return (
    <BBCard title="Bookings and Forecast by Region" noPad>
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
          Booking count. Variance = Actual minus Forecast.
          {editMode && (
            <span style={{ marginLeft: 8, fontFamily: BIGBOARD.fontSans, fontSize: 11, color: BIGBOARD.accentAlt }}>
              Editing: all regions visible. Fill in forecasts and press Save.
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
          <tr>
            <th style={{ ...TH, width: 28 }} aria-hidden />
            <th style={{ ...TH, textAlign: 'left' }}>Region</th>
            <th style={TH}>Bookings</th>
            <th style={{ ...TH, color: BIGBOARD.inkBody, opacity: 0.8 }}>Forecast</th>
            <th style={TH}>Variance</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const isPositive = (row.varianceCount ?? 0) >= 0;
            const varColor = isPositive ? BIGBOARD.good : BIGBOARD.bad;
            const expanded = expandedRegion === row.region;
            const lanes = row.laneCounts ?? { direct: 0, thirdParty: 0, hvac: 0, batteryOnly: 0 };
            // Allocate the forecast across lanes proportionally to the actual
            // mix, so each lane row has a Forecast number to compare against.
            // When actualBookings is 0, split evenly; when forecast is null,
            // the lane forecast + variance also read '--'.
            function laneForecast(laneActual: number): number | null {
              if (row.forecastBookings === null) return null;
              if (row.actualBookings === 0) return row.forecastBookings / 4;
              return (laneActual / row.actualBookings) * row.forecastBookings;
            }
            const laneRowsData = [
              { label: 'Direct',       actual: lanes.direct,      show: true },
              { label: '3rd Party',    actual: lanes.thirdParty,  show: true },
              { label: 'HVAC',         actual: lanes.hvac,        show: true },
              { label: 'Battery Only', actual: lanes.batteryOnly, show: lanes.batteryOnly > 0 },
            ].filter(r => r.show);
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
                  </td>
                  <td style={{ ...TD, fontWeight: 600 }}>
                    {row.actualBookings}
                  </td>
                  <td style={{ ...TD, color: BIGBOARD.inkBody }} onClick={e => e.stopPropagation()}>
                    <ForecastCell row={row} canEdit={canEdit} onSaved={handleForecastSaved} />
                  </td>
                  <td style={{ ...TD, color: row.varianceCount !== null ? varColor : BIGBOARD.inkMuted, fontWeight: row.varianceCount !== null ? 700 : 400 }}>
                    {row.varianceCount !== null ? fmtVariance(row.varianceCount) : '--'}
                  </td>
                </tr>
                {expanded && laneRowsData.map((lr) => {
                  const fcst = laneForecast(lr.actual);
                  const varCount = fcst !== null ? lr.actual - fcst : null;
                  const varColorLane = varCount !== null ? (varCount >= 0 ? BIGBOARD.good : BIGBOARD.bad) : BIGBOARD.inkMuted;
                  return (
                    <tr key={`${row.region}-${lr.label}`} style={{ background: BIGBOARD.surfaceSub }}>
                      <td style={{ ...TD, width: 28 }} />
                      <td style={{ ...TD, textAlign: 'left', paddingLeft: 32, fontFamily: BIGBOARD.fontSans, fontSize: 13, color: BIGBOARD.inkBody }}>
                        {lr.label}
                      </td>
                      <td style={{ ...TD, fontFamily: BIGBOARD.fontMono, fontSize: 13, color: BIGBOARD.ink }}>
                        {lr.actual}
                      </td>
                      <td style={{ ...TD, fontFamily: BIGBOARD.fontMono, fontSize: 13, color: BIGBOARD.inkBody }}>
                        {fcst !== null ? Math.round(fcst * 10) / 10 : '--'}
                      </td>
                      <td style={{ ...TD, fontFamily: BIGBOARD.fontMono, fontSize: 13, color: varColorLane, fontWeight: varCount !== null ? 600 : 400 }}>
                        {varCount !== null ? fmtVariance(Math.round(varCount * 10) / 10) : '--'}
                      </td>
                    </tr>
                  );
                })}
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
          </tr>
        </tfoot>
      </table>
    </BBCard>
  );
}
