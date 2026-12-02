'use client';

// RevenueCell -- Big Board skin
// Click-to-edit inline. Border + blue save icon on active input. Esc cancels.
// Sales Ops + MOCK_MODE only. Others: display-only.

import { useState, useRef, useEffect } from 'react';
import type { LeadRecord } from '../../../lib/sales-ops/types';
import { useRole } from '../../../lib/sales-ops/auth';
import { MOCK_MODE } from '../../../lib/sales-ops/config';
import { BIGBOARD } from '../../../lib/sales-ops/reporting-design';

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
    e.stopPropagation();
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
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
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
              background: BIGBOARD.surface,
              border: `1.5px solid ${error ? BIGBOARD.bad : BIGBOARD.accent}`,
              borderRadius: BIGBOARD.radius,
              color: BIGBOARD.ink,
              fontFamily: BIGBOARD.fontMono,
              fontSize: 13,
              outline: 'none',
            }}
          />
          {/* Blue save icon (checkmark) */}
          <button
            onMouseDown={(e) => { e.preventDefault(); commitEdit(); }}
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
        {error && (
          <span style={{ fontFamily: BIGBOARD.fontSans, fontSize: 11, color: BIGBOARD.bad }}>
            {error}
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

  return (
    <span
      onClick={canEdit ? startEdit : undefined}
      title={canEdit ? 'Click to edit revenue' : undefined}
      style={{
        fontFamily: BIGBOARD.fontMono,
        fontSize: 13,
        color: lead.revenue != null ? BIGBOARD.ink : BIGBOARD.inkBody,
        cursor: canEdit ? 'text' : 'default',
        padding: '2px 4px',
        borderRadius: BIGBOARD.radius,
        display: 'inline-block',
        borderBottom: canEdit ? `1px dashed ${BIGBOARD.lineHi}` : 'none',
      }}
    >
      {fmt$$(lead.revenue)}
      {canEdit && (
        <span style={{ fontFamily: BIGBOARD.fontSans, fontSize: 10, color: BIGBOARD.accentAlt, marginLeft: 4, opacity: 0.75 }}>
          edit
        </span>
      )}
    </span>
  );
}
