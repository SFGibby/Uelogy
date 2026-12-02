'use client';

// LeadDrilldownDrawer
// Read-only slide-in panel showing full detail for a single lead.
// Triggered by clicking a row in LeadTable (not the revenue cell).
// No write interactions.

import { useEffect, useCallback, useState } from 'react';
import type { LeadRecord } from '../../../lib/sales-ops/types';

import { BIGBOARD } from '../../../lib/sales-ops/reporting-design';
const INK = BIGBOARD.ink;
const LINE_HI = BIGBOARD.lineHi;
const LINE = BIGBOARD.line;
const TEXT = BIGBOARD.ink;
const SUBTLE = BIGBOARD.ink;
const MUTED = BIGBOARD.inkBody;
const SUN = BIGBOARD.accent;
const GOOD = BIGBOARD.good;
const WARN = BIGBOARD.warn;
const BAD = BIGBOARD.bad;
const SANS = BIGBOARD.fontSans;
const DISPLAY = BIGBOARD.fontSans;
const MONO = BIGBOARD.fontMono;

const SOURCE_NAMES: Record<string, string> = {
  'src-a': 'Source A',
  'src-b': 'Source B',
  'src-c': 'Source C',
};

const STATUS_COLORS: Record<string, string> = {
  'Completed': GOOD,
  'In Progress': WARN,
  'Cancelled': BAD,
  'Unclosed': MUTED,
};

function DetailRow({ label, value }: { label: string; value: string | null }) {
  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'baseline',
        padding: '10px 0',
        borderBottom: `1px solid ${LINE}`,
        gap: 16,
      }}
    >
      <span style={{ fontFamily: MONO, fontSize: 10, letterSpacing: '0.2em', textTransform: 'uppercase', color: MUTED, whiteSpace: 'nowrap' }}>
        {label}
      </span>
      <span style={{ fontFamily: MONO, fontSize: 13, color: value ? SUBTLE : MUTED, letterSpacing: '0.04em', textAlign: 'right' }}>
        {value ?? '-'}
      </span>
    </div>
  );
}

function fmt$$(n: number | null): string {
  if (n === null) return '-';
  return `$${n.toLocaleString('en-US')}`;
}

export interface LeadDrilldownDrawerProps {
  lead: LeadRecord;
  onClose: () => void;
}

export default function LeadDrilldownDrawer({ lead, onClose }: LeadDrilldownDrawerProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    requestAnimationFrame(() => setMounted(true));
  }, []);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, []);

  const handleEsc = useCallback((e: KeyboardEvent) => {
    if (e.key === 'Escape') onClose();
  }, [onClose]);

  useEffect(() => {
    document.addEventListener('keydown', handleEsc);
    return () => document.removeEventListener('keydown', handleEsc);
  }, [handleEsc]);

  const statusColor = STATUS_COLORS[lead.status] ?? MUTED;

  return (
    <>
      {/* Scrim */}
      <div
        style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(238,241,245,0.70)',
          backdropFilter: 'blur(1px)',
          zIndex: 90,
        }}
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Panel */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Lead detail"
        style={{
          position: 'fixed',
          top: 0,
          right: 0,
          bottom: 0,
          width: 'min(480px, 100%)',
          background: BIGBOARD.surface,
          borderLeft: `1px solid ${BIGBOARD.lineHi}`,
          boxShadow: BIGBOARD.shadowDrawer,
          zIndex: 91,
          display: 'flex',
          flexDirection: 'column',
          fontFamily: SANS,
          transform: mounted ? 'translateX(0)' : 'translateX(100%)',
          opacity: mounted ? 1 : 0,
          transition: 'transform 0.22s cubic-bezier(0.25, 0.46, 0.45, 0.94), opacity 0.18s ease',
          overflowY: 'hidden',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          style={{
            padding: '20px 24px',
            borderBottom: `1px solid ${LINE_HI}`,
            display: 'flex',
            alignItems: 'flex-start',
            gap: 14,
            flexShrink: 0,
          }}
        >
          <div style={{ flex: 1 }}>
            <div style={{ fontFamily: MONO, fontSize: 10, letterSpacing: '0.3em', color: SUN, textTransform: 'uppercase', marginBottom: 6 }}>
              Lead detail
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
              {lead.id}
            </h2>
            <div style={{ marginTop: 8, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <span
                style={{
                  fontFamily: MONO,
                  fontSize: 10,
                  letterSpacing: '0.16em',
                  textTransform: 'uppercase',
                  color: statusColor,
                  padding: '3px 10px',
                  border: `1px solid ${statusColor}`,
                  borderRadius: 999,
                  opacity: 0.9,
                }}
              >
                {lead.status}
              </span>
              <span style={{ fontFamily: MONO, fontSize: 11, color: MUTED, letterSpacing: '0.1em' }}>
                {SOURCE_NAMES[lead.source] ?? lead.source}
              </span>
            </div>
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
              flexShrink: 0,
            }}
          >
            Close
          </button>
        </div>

        {/* Body */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '20px 24px 32px' }}>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <DetailRow label="Lead ID" value={lead.id} />
            <DetailRow label="Source" value={SOURCE_NAMES[lead.source] ?? lead.source} />
            <DetailRow label="Status" value={lead.status} />
            <DetailRow label="Rep" value={lead.rep} />
            <DetailRow label="Created" value={lead.created} />
            <DetailRow label="Appointment" value={lead.appointmentAt} />
            <DetailRow label="Booked" value={lead.bookedAt} />
            <DetailRow label="Installed" value={lead.installedAt} />
            <DetailRow label="Revenue" value={fmt$$(lead.revenue)} />
          </div>
        </div>
      </div>
    </>
  );
}
