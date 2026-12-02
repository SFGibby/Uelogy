'use client';

// Section C: Blitzes (Current + Upcoming) per Region
// Groups blitzes by region, splits into Current vs Upcoming.
// Past blitzes not shown in v1.
// Add Blitz drawer + Edit/Delete per row via same drawer + ConfirmModal.
// All writes are in-memory. BYPASS_ROLE_GATE respected.

import { useCallback, useEffect, useState } from 'react';
import BlitzEntryDrawer from './BlitzEntryDrawer';
import type { BlitzEntry, BlitzFocus } from '../../../lib/sales-ops/types';
import { useRole } from '../../../lib/sales-ops/auth';
import { BOOKING_REGIONS } from '../../../lib/sales-ops/fake-bookings-data';

const INK = '#0D1023';
const SURFACE = '#171B38';
const SURFACE_HI = '#1E2347';
const LINE = 'rgba(255,255,255,0.08)';
const LINE_HI = 'rgba(255,255,255,0.14)';
const TEXT = '#FFFFFF';
const SUBTLE = '#CED3E8';
const MUTED = '#8B91B5';
const SUN = '#FAD646';
const GREEN = '#5EE493';
const RED = '#FF5E7A';
const DISPLAY = 'var(--font-gibson-display), "Archivo Black", Impact, sans-serif';
const MONO = 'var(--font-gibson-mono), ui-monospace, monospace';
const SANS = 'var(--font-gibson-sans), -apple-system, system-ui, sans-serif';

const TODAY = '2026-11-26';

const FOCUS_COLORS: Record<BlitzFocus, string> = {
  'Direct':       SUN,
  'Battery Only': '#4A90D9',
  'HVAC':        '#A78BFA',
  '3rd Party':   GREEN,
};

function blitzStatus(b: BlitzEntry): 'current' | 'upcoming' {
  return b.startDate <= TODAY ? 'current' : 'upcoming';
}

function fmt$(n: number): string {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `$${Math.round(n / 1_000)}K`;
  return `$${n}`;
}

function formatDate(iso: string): string {
  const d = new Date(iso + 'T00:00:00');
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function FocusChip({ focus }: { focus: BlitzFocus }) {
  const color = FOCUS_COLORS[focus];
  return (
    <span
      style={{
        display: 'inline-block',
        padding: '2px 8px',
        borderRadius: 999,
        border: `1px solid ${color}`,
        color,
        fontFamily: MONO,
        fontSize: 10,
        letterSpacing: '0.1em',
        textTransform: 'uppercase',
      }}
    >
      {focus}
    </span>
  );
}

function StatusChip({ status }: { status: 'current' | 'upcoming' }) {
  const isActive = status === 'current';
  return (
    <span
      style={{
        display: 'inline-block',
        padding: '2px 8px',
        borderRadius: 999,
        background: isActive ? 'rgba(94,228,147,0.12)' : 'rgba(139,145,181,0.12)',
        color: isActive ? GREEN : MUTED,
        fontFamily: MONO,
        fontSize: 10,
        letterSpacing: '0.1em',
        textTransform: 'uppercase',
      }}
    >
      {isActive ? 'Active' : 'Upcoming'}
    </span>
  );
}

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
  return (
    <tr>
      <td style={{ padding: '12px 14px', borderBottom: `1px solid ${LINE}`, color: SUBTLE }}>
        {blitz.location}
      </td>
      <td style={{ padding: '12px 14px', borderBottom: `1px solid ${LINE}`, color: MUTED, fontFamily: MONO, fontSize: 11, whiteSpace: 'nowrap' }}>
        {formatDate(blitz.startDate)} &ndash; {formatDate(blitz.endDate)}
      </td>
      <td style={{ padding: '12px 14px', borderBottom: `1px solid ${LINE}` }}>
        <FocusChip focus={blitz.focus} />
      </td>
      <td style={{ padding: '12px 14px', borderBottom: `1px solid ${LINE}` }}>
        <StatusChip status={status} />
      </td>
      <td style={{ padding: '12px 14px', borderBottom: `1px solid ${LINE}`, textAlign: 'right', fontFamily: MONO, fontSize: 12, color: TEXT }}>
        {fmt$(blitz.forecastedAmount)}
      </td>
      <td style={{ padding: '12px 14px', borderBottom: `1px solid ${LINE}`, textAlign: 'right' }}>
        {canEdit && (
          <button
            onClick={() => onEdit(blitz)}
            style={{
              padding: '5px 12px',
              borderRadius: 999,
              border: `1px solid ${LINE_HI}`,
              background: 'transparent',
              color: MUTED,
              fontFamily: MONO,
              fontSize: 10,
              letterSpacing: '0.12em',
              textTransform: 'uppercase',
              cursor: 'pointer',
            }}
          >
            Edit
          </button>
        )}
      </td>
    </tr>
  );
}

function RegionGroup({
  region,
  blitzes,
  onEdit,
  canEdit,
}: {
  region: string;
  blitzes: BlitzEntry[];
  onEdit: (b: BlitzEntry) => void;
  canEdit: boolean;
}) {
  const current = blitzes.filter(b => blitzStatus(b) === 'current');
  const upcoming = blitzes.filter(b => blitzStatus(b) === 'upcoming');

  if (!blitzes.length) return null;

  const totalForecast = blitzes.reduce((s, b) => s + b.forecastedAmount, 0);

  return (
    <div
      style={{
        background: SURFACE,
        border: `1px solid ${LINE_HI}`,
        borderRadius: 8,
        overflow: 'hidden',
      }}
    >
      {/* Region header */}
      <div
        style={{
          padding: '14px 20px',
          background: SURFACE_HI,
          borderBottom: `1px solid ${LINE_HI}`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
        }}
      >
        <span style={{ fontFamily: DISPLAY, fontSize: 15, letterSpacing: '0.06em', textTransform: 'uppercase', color: SUN }}>
          {region}
        </span>
        <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
          {current.length > 0 && (
            <span style={{ fontFamily: MONO, fontSize: 11, color: GREEN }}>
              {current.length} active
            </span>
          )}
          {upcoming.length > 0 && (
            <span style={{ fontFamily: MONO, fontSize: 11, color: MUTED }}>
              {upcoming.length} upcoming
            </span>
          )}
          <span style={{ fontFamily: MONO, fontSize: 11, color: SUBTLE }}>
            {fmt$(totalForecast)} forecasted
          </span>
        </div>
      </div>

      {/* Table */}
      <table style={{ width: '100%', borderCollapse: 'collapse', fontFamily: SANS, fontSize: 13 }}>
        <thead>
          <tr style={{ background: SURFACE_HI }}>
            {['Location', 'Date Range', 'Focus', 'Status', 'Forecasted', ''].map((h, i) => (
              <th
                key={i}
                style={{
                  textAlign: i >= 4 ? 'right' : 'left',
                  padding: '8px 14px',
                  color: MUTED,
                  fontSize: 10,
                  letterSpacing: '0.12em',
                  textTransform: 'uppercase',
                  fontWeight: 400,
                  borderBottom: `1px solid ${LINE_HI}`,
                  fontFamily: MONO,
                }}
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {/* Current first */}
          {current.map(b => (
            <BlitzRow key={b.id} blitz={b} onEdit={onEdit} canEdit={canEdit} />
          ))}
          {/* Upcoming */}
          {upcoming.map(b => (
            <BlitzRow key={b.id} blitz={b} onEdit={onEdit} canEdit={canEdit} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function BlitzPanel() {
  const role = useRole();
  const canEdit = role === 'salesops';

  const [blitzes, setBlitzes] = useState<BlitzEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [drawerMode, setDrawerMode] = useState<'create' | 'edit' | null>(null);
  const [editingBlitz, setEditingBlitz] = useState<BlitzEntry | undefined>(undefined);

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

  useEffect(() => {
    fetchBlitzes();
  }, [fetchBlitzes]);

  function openAdd() {
    setEditingBlitz(undefined);
    setDrawerMode('create');
  }

  function openEdit(b: BlitzEntry) {
    setEditingBlitz(b);
    setDrawerMode('edit');
  }

  function closeDrawer() {
    setDrawerMode(null);
    setEditingBlitz(undefined);
  }

  function onSaved() {
    closeDrawer();
    fetchBlitzes();
  }

  // Group blitzes by region (only regions with blitzes)
  const byRegion: Record<string, BlitzEntry[]> = {};
  for (const b of blitzes) {
    if (!byRegion[b.region]) byRegion[b.region] = [];
    byRegion[b.region].push(b);
  }

  const totalForecasted = blitzes.reduce((s, b) => s + b.forecastedAmount, 0);
  const currentCount = blitzes.filter(b => blitzStatus(b) === 'current').length;
  const upcomingCount = blitzes.filter(b => blitzStatus(b) === 'upcoming').length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Header row */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', gap: 24, alignItems: 'center', flexWrap: 'wrap' }}>
          <div>
            <div style={{ fontFamily: MONO, fontSize: 10, letterSpacing: '0.16em', textTransform: 'uppercase', color: MUTED, marginBottom: 2 }}>
              Active
            </div>
            <div style={{ fontFamily: DISPLAY, fontSize: 24, color: GREEN }}>
              {currentCount}
            </div>
          </div>
          <div>
            <div style={{ fontFamily: MONO, fontSize: 10, letterSpacing: '0.16em', textTransform: 'uppercase', color: MUTED, marginBottom: 2 }}>
              Upcoming
            </div>
            <div style={{ fontFamily: DISPLAY, fontSize: 24, color: SUBTLE }}>
              {upcomingCount}
            </div>
          </div>
          <div>
            <div style={{ fontFamily: MONO, fontSize: 10, letterSpacing: '0.16em', textTransform: 'uppercase', color: MUTED, marginBottom: 2 }}>
              Total Forecasted
            </div>
            <div style={{ fontFamily: DISPLAY, fontSize: 24, color: TEXT }}>
              {fmt$(totalForecasted)}
            </div>
          </div>
        </div>

        {canEdit && (
          <button
            onClick={openAdd}
            style={{
              padding: '10px 22px',
              borderRadius: 999,
              border: 'none',
              background: SUN,
              color: INK,
              fontFamily: MONO,
              fontSize: 11,
              letterSpacing: '0.16em',
              textTransform: 'uppercase',
              cursor: 'pointer',
              fontWeight: 700,
            }}
          >
            + Add Blitz
          </button>
        )}
      </div>

      {/* Loading state */}
      {loading && (
        <div style={{ fontFamily: MONO, fontSize: 12, color: MUTED, padding: '24px 0' }}>
          Loading blitzes...
        </div>
      )}

      {/* Empty state */}
      {!loading && blitzes.length === 0 && (
        <div
          style={{
            background: SURFACE,
            border: `1px solid ${LINE_HI}`,
            borderRadius: 8,
            padding: '40px 32px',
            textAlign: 'center',
          }}
        >
          <div style={{ fontFamily: DISPLAY, fontSize: 18, letterSpacing: '0.04em', textTransform: 'uppercase', color: MUTED, marginBottom: 8 }}>
            No Active or Upcoming Blitzes
          </div>
          <div style={{ fontFamily: MONO, fontSize: 12, color: MUTED }}>
            {canEdit ? 'Use "Add Blitz" to schedule one.' : 'Check back later.'}
          </div>
        </div>
      )}

      {/* Grouped by region */}
      {!loading && BOOKING_REGIONS.filter(r => byRegion[r]?.length).map(region => (
        <RegionGroup
          key={region}
          region={region}
          blitzes={byRegion[region] ?? []}
          onEdit={openEdit}
          canEdit={canEdit}
        />
      ))}

      {/* Drawer */}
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
