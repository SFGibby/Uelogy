'use client';

// RevenueCell
// Displays lead.revenue as $X,XXX or "-".
// Sales Ops + MOCK_MODE: click-to-edit inline. Enter = save, Esc = cancel.
// Calls PATCH /api/sales-ops/leads/[id]/revenue on save.
// Non-salesops or MOCK_MODE=false: display-only.

import { useState, useRef, useEffect } from 'react';
import type { LeadRecord } from '../../../lib/sales-ops/types';
import { useRole } from '../../../lib/sales-ops/auth';
import { MOCK_MODE } from '../../../lib/sales-ops/config';

const TEXT = '#FFFFFF';
const MUTED = '#8B91B5';
const SUN = '#FAD646';
const BAD = '#FF5E7A';
const INK = '#0D1023';
const SURFACE_HI = '#242A58';
const LINE_HI = 'rgba(255,255,255,0.15)';
const MONO = 'var(--font-gibson-mono), ui-monospace, monospace';

function fmt$$(n: number | null): string {
  if (n === null) return '-';
  return `$${n.toLocaleString('en-US')}`;
}

export interface RevenueCellProps {
  lead: LeadRecord;
  onRevenueChange?: (leadId: string, newRevenue: number | null) => void;
}

export default function RevenueCell({ lead, onRevenueChange }: RevenueCellProps) {
  const role = useRole();
  const canEdit = role === 'salesops' && MOCK_MODE;

  const [editing, setEditing] = useState(false);
  const [inputVal, setInputVal] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [editing]);

  function startEdit(e: React.MouseEvent) {
    if (!canEdit) return;
    e.stopPropagation(); // prevent row click drilldown
    setInputVal(lead.revenue != null ? String(lead.revenue) : '');
    setError(null);
    setEditing(true);
  }

  function cancelEdit() {
    setEditing(false);
    setError(null);
  }

  async function commitEdit() {
    const raw = inputVal.trim();
    const newRevenue = raw === '' ? null : Number(raw);
    if (raw !== '' && isNaN(newRevenue!)) {
      setError('Must be a number');
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(`/api/sales-ops/leads/${lead.id}/revenue`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ revenue: newRevenue }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError((data as { error?: string }).error ?? `Error ${res.status}`);
        return;
      }
      setEditing(false);
      setError(null);
      onRevenueChange?.(lead.id, newRevenue);
    } catch {
      setError('Network error');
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
        style={{ display: 'inline-flex', flexDirection: 'column', gap: 2 }}
        onClick={(e) => e.stopPropagation()}
      >
        <input
          ref={inputRef}
          type="number"
          value={inputVal}
          onChange={(e) => { setInputVal(e.target.value); setError(null); }}
          onKeyDown={handleKeyDown}
          onBlur={cancelEdit}
          disabled={saving}
          placeholder="e.g. 35000"
          style={{
            width: 100,
            padding: '4px 8px',
            background: SURFACE_HI,
            border: `1px solid ${error ? BAD : LINE_HI}`,
            borderRadius: 6,
            color: TEXT,
            fontFamily: MONO,
            fontSize: 12,
            letterSpacing: '0.04em',
            outline: 'none',
          }}
        />
        {error && (
          <span style={{ fontFamily: MONO, fontSize: 10, color: BAD, letterSpacing: '0.08em' }}>
            {error}
          </span>
        )}
        {saving && (
          <span style={{ fontFamily: MONO, fontSize: 10, color: MUTED, letterSpacing: '0.08em' }}>
            Saving...
          </span>
        )}
      </div>
    );
  }

  return (
    <span
      onClick={canEdit ? startEdit : undefined}
      title={canEdit ? 'Click to edit revenue' : undefined}
      style={{
        fontFamily: MONO,
        fontSize: 12,
        color: lead.revenue != null ? TEXT : MUTED,
        cursor: canEdit ? 'text' : 'default',
        padding: '2px 4px',
        borderRadius: 4,
        display: 'inline-block',
        borderBottom: canEdit ? `1px dashed rgba(255,255,255,0.2)` : 'none',
        letterSpacing: '0.04em',
      }}
    >
      {fmt$$(lead.revenue)}
      {canEdit && (
        <span style={{ fontFamily: MONO, fontSize: 9, color: SUN, marginLeft: 4, letterSpacing: '0.1em', opacity: 0.7 }}>
          edit
        </span>
      )}
    </span>
  );
}
