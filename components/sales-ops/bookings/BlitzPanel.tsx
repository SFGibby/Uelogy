'use client';

// BlitzPanel -- Big Board skin
// Blitzes grouped by region, current then upcoming.
// Focus chips: 4 variants from BIGBOARD.chipBg family.
// Add Blitz = BBButton primary (blue). Edit = BBButton ghost small.

import { useCallback, useEffect, useState } from 'react';
import BlitzEntryDrawer from './BlitzEntryDrawer';
import type { BlitzEntry, BlitzFocus } from '../../../lib/sales-ops/types';
import { useRole } from '../../../lib/sales-ops/auth';
import { BOOKING_REGIONS } from '../../../lib/sales-ops/fake-bookings-data';
import { BIGBOARD } from '../../../lib/sales-ops/reporting-design';
import { BBCard, BBChip, BBButton, BBStatTile } from '../reporting/primitives';
import type { BigBoardChipVariant } from '../../../lib/sales-ops/reporting-design';

const TODAY = '2026-11-26';

// Map blitz focus to chip variant
const FOCUS_CHIP: Record<BlitzFocus, BigBoardChipVariant> = {
  'Direct':       'acc',
  'Battery Only': 'mute',
  'HVAC':         'warn',
  '3rd Party':    'good',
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
      <td style={{ padding: '8px 12px', borderBottom: `1px solid ${BIGBOARD.line}`, color: BIGBOARD.ink, fontFamily: BIGBOARD.fontSans, fontSize: 14 }}>
        {blitz.location}
      </td>
      <td style={{ padding: '8px 12px', borderBottom: `1px solid ${BIGBOARD.line}`, color: BIGBOARD.inkBody, fontFamily: BIGBOARD.fontMono, fontSize: 12, whiteSpace: 'nowrap' }}>
        {formatDate(blitz.startDate)} &ndash; {formatDate(blitz.endDate)}
      </td>
      <td style={{ padding: '8px 12px', borderBottom: `1px solid ${BIGBOARD.line}` }}>
        <BBChip variant={FOCUS_CHIP[blitz.focus] ?? 'mute'}>{blitz.focus}</BBChip>
      </td>
      <td style={{ padding: '8px 12px', borderBottom: `1px solid ${BIGBOARD.line}` }}>
        <BBChip variant={status === 'current' ? 'good' : 'mute'}>
          {status === 'current' ? 'Active' : 'Upcoming'}
        </BBChip>
      </td>
      <td style={{ padding: '8px 12px', borderBottom: `1px solid ${BIGBOARD.line}`, textAlign: 'right', fontFamily: BIGBOARD.fontMono, fontSize: 13, color: BIGBOARD.ink }}>
        {fmt$(blitz.forecastedAmount)}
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
    <BBCard
      accentTop={BIGBOARD.lnDirect}
      title={region}
      titleRight={
        <span style={{ display: 'flex', gap: 16, fontFamily: BIGBOARD.fontSans, fontSize: 13 }}>
          {current.length > 0 && (
            <span style={{ color: BIGBOARD.good, fontWeight: 600 }}>{current.length} active</span>
          )}
          {upcoming.length > 0 && (
            <span style={{ color: BIGBOARD.inkBody }}>{upcoming.length} upcoming</span>
          )}
          <span style={{ color: BIGBOARD.inkBody }}>{fmt$(totalForecast)} forecasted</span>
        </span>
      }
      noPad
    >
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead>
          <tr style={{ background: BIGBOARD.surfaceSub }}>
            {['Location', 'Date Range', 'Focus', 'Status', 'Forecasted', ''].map((h, i) => (
              <th
                key={i}
                style={{
                  textAlign: i >= 4 ? 'right' : 'left',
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
          {current.map(b => (
            <BlitzRow key={b.id} blitz={b} onEdit={onEdit} canEdit={canEdit} />
          ))}
          {upcoming.map(b => (
            <BlitzRow key={b.id} blitz={b} onEdit={onEdit} canEdit={canEdit} />
          ))}
        </tbody>
      </table>
    </BBCard>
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

  useEffect(() => { fetchBlitzes(); }, [fetchBlitzes]);

  function openAdd() { setEditingBlitz(undefined); setDrawerMode('create'); }
  function openEdit(b: BlitzEntry) { setEditingBlitz(b); setDrawerMode('edit'); }
  function closeDrawer() { setDrawerMode(null); setEditingBlitz(undefined); }
  function onSaved() { closeDrawer(); fetchBlitzes(); }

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
      {/* Summary row + Add button */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <BBStatTile label="Active" value={String(currentCount)} style={{ minWidth: 90 }} />
          <BBStatTile label="Upcoming" value={String(upcomingCount)} style={{ minWidth: 90 }} />
          <BBStatTile label="Total Forecasted" value={fmt$(totalForecasted)} style={{ minWidth: 140 }} />
        </div>
        {canEdit && (
          <BBButton variant="primary" onClick={openAdd}>
            + Add Blitz
          </BBButton>
        )}
      </div>

      {loading && (
        <div style={{ fontFamily: BIGBOARD.fontSans, fontSize: 13, color: BIGBOARD.inkBody, padding: '24px 0' }}>
          Loading blitzes...
        </div>
      )}

      {!loading && blitzes.length === 0 && (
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

      {!loading && BOOKING_REGIONS.filter(r => byRegion[r]?.length).map(region => (
        <RegionGroup
          key={region}
          region={region}
          blitzes={byRegion[region] ?? []}
          onEdit={openEdit}
          canEdit={canEdit}
        />
      ))}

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
