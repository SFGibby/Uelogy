'use client';

// BlitzEntryDrawer
// Slide-in panel from the right. Modes: 'create' | 'edit'.
// Fields: Region, Start Date, End Date, Location, Forecasted Amount, Focus.
// Save: POST (create) or PATCH (edit). Delete (edit mode): ConfirmModal before DELETE.
// Same slide-in pattern as SpendEntryDrawer.

import { useEffect, useState } from 'react';
import ConfirmModal from '../ConfirmModal';
import type { BlitzEntry, BlitzFocus } from '../../../lib/sales-ops/types';
import { BOOKING_REGIONS } from '../../../lib/sales-ops/fake-bookings-data';

const INK = '#0D1023';
const SURFACE = '#171B38';
const SURFACE_HI = '#1E2347';
const LINE_HI = 'rgba(255,255,255,0.15)';
const TEXT = '#FFFFFF';
const SUBTLE = '#CED3E8';
const MUTED = '#8B91B5';
const SUN = '#FAD646';
const RED = '#FF5E7A';
const SANS = 'var(--font-gibson-sans), -apple-system, system-ui, sans-serif';
const MONO = 'var(--font-gibson-mono), ui-monospace, monospace';
const DISPLAY = 'var(--font-gibson-display), "Archivo Black", Impact, sans-serif';

const FOCUS_OPTIONS: BlitzFocus[] = ['3rd Party', 'HVAC', 'Battery Only', 'Direct'];

interface BlitzEntryDrawerProps {
  mode: 'create' | 'edit';
  initial?: BlitzEntry;
  onClose: () => void;
  onSaved: () => void;
}

function FieldLabel({ children }: { children: React.ReactNode }) {
  return (
    <label style={{ fontFamily: MONO, fontSize: 10, letterSpacing: '0.16em', textTransform: 'uppercase', color: MUTED, display: 'block', marginBottom: 6 }}>
      {children}
    </label>
  );
}

function inputStyle(error?: boolean): React.CSSProperties {
  return {
    width: '100%',
    padding: '10px 12px',
    background: SURFACE_HI,
    border: `1px solid ${error ? RED : LINE_HI}`,
    borderRadius: 6,
    color: TEXT,
    fontFamily: MONO,
    fontSize: 12,
    outline: 'none',
    boxSizing: 'border-box',
  };
}

function selectStyle(): React.CSSProperties {
  return {
    width: '100%',
    padding: '10px 12px',
    background: SURFACE_HI,
    border: `1px solid ${LINE_HI}`,
    borderRadius: 6,
    color: TEXT,
    fontFamily: MONO,
    fontSize: 12,
    outline: 'none',
    boxSizing: 'border-box',
    cursor: 'pointer',
  };
}

export default function BlitzEntryDrawer({ mode, initial, onClose, onSaved }: BlitzEntryDrawerProps) {
  const [region, setRegion] = useState(initial?.region ?? BOOKING_REGIONS[0]);
  const [startDate, setStartDate] = useState(initial?.startDate ?? '');
  const [endDate, setEndDate] = useState(initial?.endDate ?? '');
  const [location, setLocation] = useState(initial?.location ?? '');
  const [forecastedAmount, setForecastedAmount] = useState(initial ? String(initial.forecastedAmount) : '');
  const [focus, setFocus] = useState<BlitzFocus>(initial?.focus ?? 'Direct');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showConfirm, setShowConfirm] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    // Trigger slide-in transition
    const t = setTimeout(() => setMounted(true), 10);
    return () => clearTimeout(t);
  }, []);

  // Esc to close
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape' && !showConfirm) onClose();
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose, showConfirm]);

  async function handleSave() {
    setError(null);
    if (!startDate || !endDate || !location || !forecastedAmount) {
      setError('All fields are required.');
      return;
    }
    if (startDate > endDate) {
      setError('Start date must be on or before end date.');
      return;
    }
    const amount = Number(forecastedAmount);
    if (isNaN(amount) || amount <= 0) {
      setError('Forecasted amount must be a positive number.');
      return;
    }

    setSaving(true);
    try {
      const url = mode === 'create'
        ? '/api/sales-ops/blitzes'
        : `/api/sales-ops/blitzes/${initial!.id}`;
      const method = mode === 'create' ? 'POST' : 'PATCH';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ region, startDate, endDate, location, forecastedAmount: amount, focus }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError((data as { error?: string }).error ?? 'Save failed.');
        setSaving(false);
        return;
      }
      onSaved();
    } catch {
      setError('Network error. Please try again.');
      setSaving(false);
    }
  }

  async function handleDelete() {
    setSaving(true);
    try {
      const res = await fetch(`/api/sales-ops/blitzes/${initial!.id}`, { method: 'DELETE' });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError((data as { error?: string }).error ?? 'Delete failed.');
        setSaving(false);
        setShowConfirm(false);
        return;
      }
      onSaved();
    } catch {
      setError('Network error. Please try again.');
      setSaving(false);
      setShowConfirm(false);
    }
  }

  return (
    <>
      {/* Scrim */}
      <div
        onClick={onClose}
        style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(5,7,20,0.72)',
          zIndex: 90,
          transition: 'opacity 0.2s',
          opacity: mounted ? 1 : 0,
        }}
      />

      {/* Drawer */}
      <div
        style={{
          position: 'fixed',
          top: 0,
          right: 0,
          bottom: 0,
          width: 420,
          maxWidth: '100vw',
          background: SURFACE,
          borderLeft: `1px solid ${LINE_HI}`,
          zIndex: 91,
          display: 'flex',
          flexDirection: 'column',
          fontFamily: SANS,
          transform: mounted ? 'translateX(0)' : 'translateX(100%)',
          transition: 'transform 0.22s cubic-bezier(0.4,0,0.2,1)',
          overflowY: 'auto',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '24px 24px 16px',
            borderBottom: `1px solid ${LINE_HI}`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <span style={{ fontFamily: DISPLAY, fontSize: 16, letterSpacing: '0.06em', textTransform: 'uppercase', color: SUN }}>
            {mode === 'create' ? 'Add Blitz' : 'Edit Blitz'}
          </span>
          <button
            onClick={onClose}
            aria-label="Close"
            style={{
              background: 'transparent',
              border: 'none',
              color: MUTED,
              cursor: 'pointer',
              fontSize: 20,
              lineHeight: 1,
              padding: '4px 8px',
            }}
          >
            &times;
          </button>
        </div>

        {/* Form body */}
        <div style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: 20, flex: 1 }}>
          {/* Region */}
          <div>
            <FieldLabel>Region</FieldLabel>
            <select value={region} onChange={e => setRegion(e.target.value)} style={selectStyle()} disabled={mode === 'edit'}>
              {BOOKING_REGIONS.map(r => <option key={r} value={r}>{r}</option>)}
            </select>
            {mode === 'edit' && (
              <div style={{ fontFamily: MONO, fontSize: 10, color: MUTED, marginTop: 4 }}>Region cannot be changed in edit mode.</div>
            )}
          </div>

          {/* Focus */}
          <div>
            <FieldLabel>Focus</FieldLabel>
            <select value={focus} onChange={e => setFocus(e.target.value as BlitzFocus)} style={selectStyle()}>
              {FOCUS_OPTIONS.map(f => <option key={f} value={f}>{f}</option>)}
            </select>
          </div>

          {/* Date range */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <FieldLabel>Start Date</FieldLabel>
              <input
                type="date"
                value={startDate}
                onChange={e => setStartDate(e.target.value)}
                style={inputStyle(!startDate)}
              />
            </div>
            <div>
              <FieldLabel>End Date</FieldLabel>
              <input
                type="date"
                value={endDate}
                onChange={e => setEndDate(e.target.value)}
                style={inputStyle(!endDate)}
              />
            </div>
          </div>

          {/* Location */}
          <div>
            <FieldLabel>Location</FieldLabel>
            <input
              type="text"
              value={location}
              onChange={e => setLocation(e.target.value)}
              placeholder="e.g. Metro A-West"
              style={inputStyle(!location)}
            />
          </div>

          {/* Forecasted amount */}
          <div>
            <FieldLabel>Forecasted Amount (USD)</FieldLabel>
            <input
              type="number"
              value={forecastedAmount}
              onChange={e => setForecastedAmount(e.target.value)}
              placeholder="e.g. 500000"
              min={0}
              style={inputStyle(!!forecastedAmount && isNaN(Number(forecastedAmount)))}
            />
          </div>

          {/* Error */}
          {error && (
            <div style={{ fontFamily: MONO, fontSize: 11, color: RED, letterSpacing: '0.03em' }}>
              {error}
            </div>
          )}
        </div>

        {/* Footer actions */}
        <div
          style={{
            padding: '16px 24px',
            borderTop: `1px solid ${LINE_HI}`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          {/* Delete (edit mode only) */}
          {mode === 'edit' && (
            <button
              onClick={() => setShowConfirm(true)}
              disabled={saving}
              style={{
                padding: '9px 18px',
                borderRadius: 999,
                border: `1px solid ${RED}`,
                background: 'transparent',
                color: RED,
                fontFamily: MONO,
                fontSize: 11,
                letterSpacing: '0.16em',
                textTransform: 'uppercase',
                cursor: 'pointer',
              }}
            >
              Delete
            </button>
          )}

          <div style={{ display: 'flex', gap: 10, marginLeft: 'auto' }}>
            <button
              onClick={onClose}
              style={{
                padding: '9px 20px',
                borderRadius: 999,
                border: `1px solid rgba(255,255,255,0.14)`,
                background: 'transparent',
                color: MUTED,
                fontFamily: MONO,
                fontSize: 11,
                letterSpacing: '0.16em',
                textTransform: 'uppercase',
                cursor: 'pointer',
              }}
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              disabled={saving}
              style={{
                padding: '9px 20px',
                borderRadius: 999,
                border: 'none',
                background: SUN,
                color: INK,
                fontFamily: MONO,
                fontSize: 11,
                letterSpacing: '0.16em',
                textTransform: 'uppercase',
                cursor: saving ? 'not-allowed' : 'pointer',
                fontWeight: 700,
                opacity: saving ? 0.6 : 1,
              }}
            >
              {saving ? 'Saving...' : 'Save'}
            </button>
          </div>
        </div>
      </div>

      {/* Delete confirm modal */}
      {showConfirm && (
        <ConfirmModal
          title="Delete Blitz"
          body="This will remove the blitz entry. This action cannot be undone."
          confirmLabel="Delete"
          cancelLabel="Cancel"
          variant="destructive"
          onConfirm={handleDelete}
          onCancel={() => setShowConfirm(false)}
        />
      )}
    </>
  );
}
