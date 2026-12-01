'use client';

// SpendEntryDrawer
// Slide-in panel from the right for creating or editing a spend ledger entry.
// Modes: 'create' | 'edit'. Edit mode prefills from the passed entry.
// Calls POST /api/sales-ops/spend/ledger or PATCH /api/sales-ops/spend/ledger/[id].
// Delete (edit mode only): opens ConfirmModal, then DELETE /api/sales-ops/spend/ledger/[id].
// Role-gated upstream; this component assumes the caller only mounts it for Sales Ops.

import { useState, useEffect, useCallback } from 'react';
import type { LeadSpendEntry } from '../../../lib/sales-ops/types';
import ConfirmModal from '../ConfirmModal';

const INK = '#0D1023';
const SURFACE = '#171B38';
const SURFACE_HI = '#242A58';
const LINE = 'rgba(255,255,255,0.08)';
const LINE_HI = 'rgba(255,255,255,0.15)';
const TEXT = '#FFFFFF';
const SUBTLE = '#CED3E8';
const MUTED = '#8B91B5';
const SUN = '#FAD646';
const BAD = '#FF5E7A';
const SANS = 'var(--font-gibson-sans), -apple-system, system-ui, sans-serif';
const DISPLAY = 'var(--font-gibson-display), "Archivo Black", Impact, sans-serif';
const MONO = 'var(--font-gibson-mono), ui-monospace, monospace';

const SOURCES = [
  { id: 'src-a', name: 'Source A' },
  { id: 'src-b', name: 'Source B' },
  { id: 'src-c', name: 'Source C' },
];

const REGIONS = ['Region 1', 'Region 2', 'Region 3'];

const TEAMS: Record<string, string[]> = {
  'Region 1': ['Team 1-A', 'Team 1-B'],
  'Region 2': ['Team 2-A', 'Team 2-B'],
  'Region 3': ['Team 3-A'],
};

const REPS = [
  'Rep 01', 'Rep 02', 'Rep 03', 'Rep 04', 'Rep 05',
  'Rep 06', 'Rep 07', 'Rep 08', 'Rep 09', 'Rep 10',
];

interface FormState {
  date: string;
  source: string;
  amountUsd: string;
  quantity: string;
  note: string;
  rep: string;
  team: string;
  region: string;
}

function emptyForm(defaultSource?: string): FormState {
  return {
    date: new Date().toISOString().slice(0, 10),
    source: defaultSource ?? 'src-a',
    amountUsd: '',
    quantity: '',
    note: '',
    rep: '',
    team: '',
    region: '',
  };
}

function entryToForm(entry: LeadSpendEntry): FormState {
  return {
    date: entry.date,
    source: entry.source,
    amountUsd: String(entry.amountUsd),
    quantity: entry.quantity != null ? String(entry.quantity) : '',
    note: entry.note,
    rep: entry.rep ?? '',
    team: entry.team ?? '',
    region: entry.region ?? '',
  };
}

// Styled field helpers

function FieldLabel({ children }: { children: React.ReactNode }) {
  return (
    <label
      style={{
        fontFamily: MONO,
        fontSize: 10,
        letterSpacing: '0.2em',
        textTransform: 'uppercase',
        color: MUTED,
        display: 'block',
        marginBottom: 6,
      }}
    >
      {children}
    </label>
  );
}

function inputStyle(disabled?: boolean): React.CSSProperties {
  return {
    width: '100%',
    padding: '10px 12px',
    background: disabled ? 'rgba(255,255,255,0.03)' : SURFACE_HI,
    border: `1px solid ${LINE_HI}`,
    borderRadius: 8,
    color: disabled ? MUTED : TEXT,
    fontFamily: MONO,
    fontSize: 13,
    letterSpacing: '0.04em',
    outline: 'none',
    boxSizing: 'border-box',
    opacity: disabled ? 0.6 : 1,
    cursor: disabled ? 'not-allowed' : 'text',
  };
}

function selectStyle(disabled?: boolean): React.CSSProperties {
  return {
    ...inputStyle(disabled),
    cursor: disabled ? 'not-allowed' : 'pointer',
    appearance: 'none' as const,
    backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='8' viewBox='0 0 12 8'%3E%3Cpath d='M1 1l5 5 5-5' stroke='%238B91B5' stroke-width='1.5' fill='none' stroke-linecap='round'/%3E%3C/svg%3E")`,
    backgroundRepeat: 'no-repeat',
    backgroundPosition: 'right 12px center',
    paddingRight: 32,
  };
}

export interface SpendEntryDrawerProps {
  mode: 'create' | 'edit';
  entry?: LeadSpendEntry;          // required in edit mode
  defaultSource?: string;          // pre-select source in create mode
  onSave: (entry: LeadSpendEntry) => void;
  onDelete?: (id: string) => void; // edit mode only
  onClose: () => void;
}

export default function SpendEntryDrawer({
  mode,
  entry,
  defaultSource,
  onSave,
  onDelete,
  onClose,
}: SpendEntryDrawerProps) {
  const [form, setForm] = useState<FormState>(
    mode === 'edit' && entry ? entryToForm(entry) : emptyForm(defaultSource),
  );
  const [saving, setSaving] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [mounted, setMounted] = useState(false);

  // Slide-in animation: mount at translateX(100%), then animate to 0
  useEffect(() => {
    requestAnimationFrame(() => setMounted(true));
  }, []);

  // Lock body scroll
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, []);

  // Esc closes
  const handleEsc = useCallback((e: KeyboardEvent) => {
    if (e.key === 'Escape' && !showDeleteConfirm) onClose();
  }, [onClose, showDeleteConfirm]);

  useEffect(() => {
    document.addEventListener('keydown', handleEsc);
    return () => document.removeEventListener('keydown', handleEsc);
  }, [handleEsc]);

  function set(field: keyof FormState, value: string) {
    setForm(f => ({ ...f, [field]: value }));
    setApiError(null);
  }

  // Auto-clear team when region changes (since teams are region-scoped)
  function setRegion(r: string) {
    setForm(f => ({ ...f, region: r, team: '' }));
    setApiError(null);
  }

  const teamsForRegion = form.region ? (TEAMS[form.region] ?? []) : [];

  async function handleSave() {
    setApiError(null);
    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        date: form.date,
        source: form.source,
        amountUsd: Number(form.amountUsd),
        note: form.note,
        quantity: form.quantity !== '' ? Number(form.quantity) : null,
        rep: form.rep !== '' ? form.rep : null,
        team: form.team !== '' ? form.team : null,
        region: form.region !== '' ? form.region : null,
      };

      let res: Response;
      if (mode === 'create') {
        res = await fetch('/api/sales-ops/spend/ledger', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
      } else {
        // source is locked in edit mode; omit from PATCH
        const { source: _src, ...patchPayload } = payload;
        void _src;
        res = await fetch(`/api/sales-ops/spend/ledger/${entry!.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(patchPayload),
        });
      }

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setApiError((data as { error?: string }).error ?? `Error ${res.status}`);
        return;
      }

      const saved: LeadSpendEntry = await res.json();
      onSave(saved);
    } catch (err) {
      setApiError('Network error. Try again.');
      console.error(err);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!entry) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/sales-ops/spend/ledger/${entry.id}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setApiError((data as { error?: string }).error ?? `Error ${res.status}`);
        setShowDeleteConfirm(false);
        return;
      }
      onDelete?.(entry.id);
    } catch {
      setApiError('Network error. Could not delete.');
      setShowDeleteConfirm(false);
    } finally {
      setDeleting(false);
    }
  }

  const isFormValid =
    form.date.match(/^\d{4}-\d{2}-\d{2}$/) &&
    form.amountUsd !== '' &&
    !isNaN(Number(form.amountUsd)) &&
    Number(form.amountUsd) > 0;

  return (
    <>
      {/* Scrim */}
      <div
        style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(5,7,20,0.72)',
          zIndex: 90,
        }}
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Drawer panel */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label={mode === 'create' ? 'Add spend entry' : 'Edit spend entry'}
        style={{
          position: 'fixed',
          top: 0,
          right: 0,
          bottom: 0,
          width: 'min(480px, 100%)',
          background: INK,
          borderLeft: `1px solid ${LINE_HI}`,
          zIndex: 91,
          display: 'flex',
          flexDirection: 'column',
          fontFamily: SANS,
          transform: mounted ? 'translateX(0)' : 'translateX(100%)',
          opacity: mounted ? 1 : 0,
          transition: 'transform 0.22s cubic-bezier(0.25, 0.46, 0.45, 0.94), opacity 0.18s ease',
          overflowY: 'auto',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          style={{
            padding: '20px 24px',
            borderBottom: `1px solid ${LINE_HI}`,
            display: 'flex',
            alignItems: 'center',
            gap: 14,
            flexShrink: 0,
          }}
        >
          <div style={{ flex: 1 }}>
            <div
              style={{
                fontFamily: MONO,
                fontSize: 10,
                letterSpacing: '0.3em',
                color: SUN,
                textTransform: 'uppercase',
                marginBottom: 6,
              }}
            >
              Spend ledger
            </div>
            <h2
              style={{
                margin: 0,
                fontFamily: DISPLAY,
                fontSize: 22,
                letterSpacing: '-0.01em',
                textTransform: 'uppercase',
                color: TEXT,
                lineHeight: 1.1,
              }}
            >
              {mode === 'create' ? 'Add entry' : 'Edit entry'}
            </h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            style={{
              background: 'transparent',
              border: `1px solid ${LINE_HI}`,
              color: SUBTLE,
              borderRadius: 999,
              padding: '8px 14px',
              fontFamily: MONO,
              fontSize: 11,
              letterSpacing: '0.2em',
              textTransform: 'uppercase',
              cursor: 'pointer',
            }}
          >
            Close
          </button>
        </div>

        {/* Form body */}
        <div
          style={{
            flex: 1,
            overflowY: 'auto',
            padding: '24px 24px 32px',
            display: 'flex',
            flexDirection: 'column',
            gap: 20,
          }}
        >
          {/* Date */}
          <div>
            <FieldLabel>Date *</FieldLabel>
            <input
              type="date"
              value={form.date}
              onChange={(e) => set('date', e.target.value)}
              style={inputStyle()}
              max={new Date().toISOString().slice(0, 10)}
            />
          </div>

          {/* Source */}
          <div>
            <FieldLabel>Source *</FieldLabel>
            <select
              value={form.source}
              onChange={(e) => set('source', e.target.value)}
              disabled={mode === 'edit'}
              style={selectStyle(mode === 'edit')}
            >
              {SOURCES.map(s => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
            {mode === 'edit' && (
              <div style={{ fontFamily: MONO, fontSize: 10, color: MUTED, marginTop: 5, letterSpacing: '0.1em' }}>
                Source cannot be changed after creation.
              </div>
            )}
          </div>

          {/* Amount */}
          <div>
            <FieldLabel>Amount (USD) *</FieldLabel>
            <input
              type="number"
              min="0"
              step="1"
              placeholder="0"
              value={form.amountUsd}
              onChange={(e) => set('amountUsd', e.target.value)}
              style={inputStyle()}
            />
          </div>

          {/* Quantity */}
          <div>
            <FieldLabel>Quantity (leads bought, optional)</FieldLabel>
            <input
              type="number"
              min="0"
              step="1"
              placeholder="Leave blank if unknown"
              value={form.quantity}
              onChange={(e) => set('quantity', e.target.value)}
              style={inputStyle()}
            />
          </div>

          {/* Note */}
          <div>
            <FieldLabel>Note</FieldLabel>
            <textarea
              value={form.note}
              onChange={(e) => set('note', e.target.value)}
              rows={3}
              placeholder="Describe this purchase event"
              style={{
                ...inputStyle(),
                resize: 'vertical',
                lineHeight: 1.5,
                minHeight: 72,
              }}
            />
          </div>

          {/* Divider */}
          <div style={{ borderTop: `1px solid ${LINE}`, margin: '0 -4px' }} />

          {/* Region */}
          <div>
            <FieldLabel>Region (optional)</FieldLabel>
            <select
              value={form.region}
              onChange={(e) => setRegion(e.target.value)}
              style={selectStyle()}
            >
              <option value="">-- none --</option>
              {REGIONS.map(r => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
          </div>

          {/* Team */}
          <div>
            <FieldLabel>Team (optional)</FieldLabel>
            <select
              value={form.team}
              onChange={(e) => set('team', e.target.value)}
              disabled={teamsForRegion.length === 0}
              style={selectStyle(teamsForRegion.length === 0)}
            >
              <option value="">-- none --</option>
              {teamsForRegion.map(t => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
            {teamsForRegion.length === 0 && (
              <div style={{ fontFamily: MONO, fontSize: 10, color: MUTED, marginTop: 5, letterSpacing: '0.1em' }}>
                Select a region first.
              </div>
            )}
          </div>

          {/* Rep */}
          <div>
            <FieldLabel>Rep (optional)</FieldLabel>
            <select
              value={form.rep}
              onChange={(e) => set('rep', e.target.value)}
              style={selectStyle()}
            >
              <option value="">-- none --</option>
              {REPS.map(r => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Footer actions */}
        <div
          style={{
            padding: '16px 24px',
            borderTop: `1px solid ${LINE_HI}`,
            flexShrink: 0,
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          }}
        >
          {apiError && (
            <div
              style={{
                fontFamily: MONO,
                fontSize: 12,
                color: BAD,
                letterSpacing: '0.06em',
                padding: '8px 12px',
                background: 'rgba(255,94,122,0.1)',
                borderRadius: 6,
                border: `1px solid rgba(255,94,122,0.3)`,
              }}
            >
              {apiError}
            </div>
          )}

          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            {/* Delete button: edit mode only, bottom-left */}
            {mode === 'edit' && (
              <button
                onClick={() => setShowDeleteConfirm(true)}
                disabled={deleting || saving}
                aria-label="Delete this entry"
                style={{
                  padding: '10px 18px',
                  borderRadius: 999,
                  border: `1px solid rgba(255,94,122,0.4)`,
                  background: 'transparent',
                  color: BAD,
                  fontFamily: MONO,
                  fontSize: 11,
                  letterSpacing: '0.18em',
                  textTransform: 'uppercase',
                  cursor: deleting || saving ? 'not-allowed' : 'pointer',
                  opacity: deleting || saving ? 0.5 : 1,
                }}
              >
                {deleting ? 'Deleting...' : 'Delete'}
              </button>
            )}

            <div style={{ flex: 1 }} />

            {/* Cancel */}
            <button
              onClick={onClose}
              disabled={saving}
              style={{
                padding: '10px 18px',
                borderRadius: 999,
                border: `1px solid ${LINE_HI}`,
                background: 'transparent',
                color: MUTED,
                fontFamily: MONO,
                fontSize: 11,
                letterSpacing: '0.18em',
                textTransform: 'uppercase',
                cursor: saving ? 'not-allowed' : 'pointer',
                opacity: saving ? 0.5 : 1,
              }}
            >
              Cancel
            </button>

            {/* Save */}
            <button
              onClick={handleSave}
              disabled={!isFormValid || saving}
              style={{
                padding: '10px 20px',
                borderRadius: 999,
                border: 'none',
                background: !isFormValid || saving ? SURFACE_HI : SUN,
                color: !isFormValid || saving ? MUTED : INK,
                fontFamily: MONO,
                fontSize: 11,
                letterSpacing: '0.18em',
                textTransform: 'uppercase',
                cursor: !isFormValid || saving ? 'not-allowed' : 'pointer',
                fontWeight: 700,
              }}
            >
              {saving ? 'Saving...' : 'Save'}
            </button>
          </div>
        </div>
      </div>

      {/* Delete confirmation modal */}
      {showDeleteConfirm && (
        <ConfirmModal
          title="Delete entry"
          body="This entry will be removed from the spend ledger. This cannot be undone."
          confirmLabel="Delete"
          cancelLabel="Keep it"
          variant="destructive"
          onConfirm={handleDelete}
          onCancel={() => setShowDeleteConfirm(false)}
        />
      )}
    </>
  );
}
