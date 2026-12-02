'use client';

// BlitzEntryDrawer -- Big Board skin
// White surface, light paper scrim, blue primary button, ghost cancel.
// Drawer chrome matches Big Board (not dark navy).
// Only region is required. All other fields are optional.

import { useEffect, useState } from 'react';
import ConfirmModal from '../ConfirmModal';
import type { BlitzEntry, BlitzFocus } from '../../../lib/sales-ops/types';
import { BOOKING_REGIONS } from '../../../lib/sales-ops/fake-bookings-data';
import { BIGBOARD } from '../../../lib/sales-ops/reporting-design';
import { BBButton } from '../reporting/primitives';

const FOCUS_OPTIONS: BlitzFocus[] = ['3rd Party', 'HVAC', 'Battery Only', 'Direct'];

interface BlitzEntryDrawerProps {
  mode: 'create' | 'edit';
  initial?: BlitzEntry;
  onClose: () => void;
  onSaved: () => void;
}

function FieldLabel({ children, optional }: { children: React.ReactNode; optional?: boolean }) {
  return (
    <label
      style={{
        fontFamily: BIGBOARD.fontSans,
        fontSize: 12,
        fontWeight: 600,
        color: BIGBOARD.inkBody,
        display: 'flex',
        alignItems: 'center',
        gap: 6,
        marginBottom: 5,
        textTransform: 'uppercase',
        letterSpacing: '0.04em',
      }}
    >
      {children}
      {optional && (
        <span style={{ fontWeight: 400, color: BIGBOARD.inkMuted, textTransform: 'none', letterSpacing: 0, fontSize: 11 }}>
          optional
        </span>
      )}
    </label>
  );
}

function inputStyle(error?: boolean): React.CSSProperties {
  return {
    width: '100%',
    padding: '8px 10px',
    background: BIGBOARD.surface,
    border: `1px solid ${error ? BIGBOARD.bad : BIGBOARD.lineHi}`,
    borderRadius: BIGBOARD.radius,
    color: BIGBOARD.ink,
    fontFamily: BIGBOARD.fontSans,
    fontSize: 14,
    outline: 'none',
    boxSizing: 'border-box',
  };
}

function selectStyle(): React.CSSProperties {
  return {
    width: '100%',
    padding: '8px 10px',
    background: BIGBOARD.surface,
    border: `1px solid ${BIGBOARD.lineHi}`,
    borderRadius: BIGBOARD.radius,
    color: BIGBOARD.ink,
    fontFamily: BIGBOARD.fontSans,
    fontSize: 14,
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
  const [forecastedAmount, setForecastedAmount] = useState(
    initial?.forecastedAmount != null ? String(initial.forecastedAmount) : ''
  );
  const [focus, setFocus] = useState<BlitzFocus | ''>(initial?.focus ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showConfirm, setShowConfirm] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setMounted(true), 10);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape' && !showConfirm) onClose();
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose, showConfirm]);

  // Submit enabled as long as region is non-empty
  const canSubmit = region.trim().length > 0 && !saving;

  async function handleSave() {
    setError(null);

    // Cross-field validation for optional date fields when both are provided
    if (startDate && endDate && startDate > endDate) {
      setError('Start date must be on or before end date.');
      return;
    }
    if (forecastedAmount) {
      const amount = Number(forecastedAmount);
      if (isNaN(amount) || amount < 0) {
        setError('Forecasted amount must be a non-negative number.');
        return;
      }
    }

    setSaving(true);
    try {
      const url = mode === 'create'
        ? '/api/sales-ops/blitzes'
        : `/api/sales-ops/blitzes/${initial!.id}`;
      const method = mode === 'create' ? 'POST' : 'PATCH';

      // Build payload -- only send fields that have values
      const payload: Record<string, unknown> = { region };
      if (startDate) payload.startDate = startDate;
      if (endDate) payload.endDate = endDate;
      if (location) payload.location = location;
      if (forecastedAmount) payload.forecastedAmount = Number(forecastedAmount);
      if (focus) payload.focus = focus;

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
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
      {/* Scrim -- light paper tone, matches Big Board */}
      <div
        onClick={onClose}
        style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(245,246,248,0.70)',
          zIndex: 90,
          transition: 'opacity 0.2s',
          opacity: mounted ? 1 : 0,
          backdropFilter: 'blur(1px)',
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
          background: BIGBOARD.surface,
          borderLeft: `1px solid ${BIGBOARD.lineHi}`,
          boxShadow: BIGBOARD.shadowDrawer,
          zIndex: 91,
          display: 'flex',
          flexDirection: 'column',
          fontFamily: BIGBOARD.fontSans,
          transform: mounted ? 'translateX(0)' : 'translateX(100%)',
          transition: 'transform 0.22s cubic-bezier(0.4,0,0.2,1)',
          overflowY: 'auto',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '20px 20px 14px',
            borderBottom: `1px solid ${BIGBOARD.line}`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <span style={{ fontFamily: BIGBOARD.fontSans, fontSize: 16, fontWeight: 700, color: BIGBOARD.ink }}>
            {mode === 'create' ? 'Add Blitz' : 'Edit Blitz'}
          </span>
          <button
            onClick={onClose}
            aria-label="Close"
            style={{
              background: 'transparent',
              border: 'none',
              color: BIGBOARD.inkBody,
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
        <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: 18, flex: 1 }}>
          <div>
            <FieldLabel>Region</FieldLabel>
            <select value={region} onChange={e => setRegion(e.target.value)} style={selectStyle()} disabled={mode === 'edit'}>
              {BOOKING_REGIONS.map(r => <option key={r} value={r}>{r}</option>)}
            </select>
            {mode === 'edit' && (
              <div style={{ fontFamily: BIGBOARD.fontSans, fontSize: 11, color: BIGBOARD.inkBody, marginTop: 4 }}>
                Region cannot be changed in edit mode.
              </div>
            )}
          </div>

          <div>
            <FieldLabel optional>Focus</FieldLabel>
            <select
              value={focus}
              onChange={e => setFocus(e.target.value as BlitzFocus | '')}
              style={selectStyle()}
            >
              <option value="">Select focus (optional)</option>
              {FOCUS_OPTIONS.map(f => <option key={f} value={f}>{f}</option>)}
            </select>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <FieldLabel optional>Start Date</FieldLabel>
              <input
                type="date"
                value={startDate}
                onChange={e => setStartDate(e.target.value)}
                style={inputStyle()}
              />
            </div>
            <div>
              <FieldLabel optional>End Date</FieldLabel>
              <input
                type="date"
                value={endDate}
                onChange={e => setEndDate(e.target.value)}
                style={inputStyle()}
              />
            </div>
          </div>

          <div>
            <FieldLabel optional>Location</FieldLabel>
            <input
              type="text"
              value={location}
              onChange={e => setLocation(e.target.value)}
              placeholder="e.g. Metro A-West"
              style={inputStyle()}
            />
          </div>

          <div>
            <FieldLabel optional>Forecasted Amount (USD)</FieldLabel>
            <input
              type="number"
              value={forecastedAmount}
              onChange={e => setForecastedAmount(e.target.value)}
              placeholder="e.g. 500000"
              min={0}
              style={inputStyle(!!forecastedAmount && isNaN(Number(forecastedAmount)))}
            />
          </div>

          {error && (
            <div style={{ fontFamily: BIGBOARD.fontSans, fontSize: 12, color: BIGBOARD.bad }}>
              {error}
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          style={{
            padding: '14px 20px',
            borderTop: `1px solid ${BIGBOARD.line}`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            background: BIGBOARD.surfaceSub,
          }}
        >
          {mode === 'edit' && (
            <BBButton variant="destructive" onClick={() => setShowConfirm(true)} disabled={saving}>
              Delete
            </BBButton>
          )}

          <div style={{ display: 'flex', gap: 10, marginLeft: 'auto' }}>
            <BBButton variant="ghost" onClick={onClose}>
              Cancel
            </BBButton>
            <BBButton variant="primary" onClick={handleSave} disabled={!canSubmit}>
              {saving ? 'Saving...' : 'Save'}
            </BBButton>
          </div>
        </div>
      </div>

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
