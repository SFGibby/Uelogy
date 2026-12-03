'use client';

// DrilldownDrawer -- shared BigBoard-tokened side panel.
// Shell for any "click something in the table, open a slide-in on the right
// with the detail rows" pattern (bookings cell, lead row, scorecard rep, map
// ZIP3, etc). Takes a title, optional subtitle + meta line, children for the
// body, and an onClose callback. ESC closes. Scrim click closes.
//
// Not a modal manager -- callers still own open/close state and the content
// shape. This just handles: scrim, slide-in, header, scroll body, keybindings.

import type { ReactNode } from 'react';
import { useEffect } from 'react';
import { BIGBOARD } from '../../../lib/sales-ops/reporting-design';
import { BBButton } from './primitives';

interface DrilldownDrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  // One-line meta under the subtitle (count + totals, usually monospace).
  meta?: ReactNode;
  // Width of the drawer. Defaults to a generous panel. Pass a tighter value
  // for form-style drawers.
  width?: string | number;
  children: ReactNode;
}

export default function DrilldownDrawer({
  open,
  onClose,
  title,
  subtitle,
  meta,
  width = 'min(820px, 94vw)',
  children,
}: DrilldownDrawerProps) {
  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <>
      {/* Scrim */}
      <div
        onClick={onClose}
        style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(238,241,245,0.72)',
          zIndex: 90,
        }}
      />

      {/* Drawer */}
      <aside
        role="dialog"
        aria-label={title}
        style={{
          position: 'fixed',
          top: 0,
          right: 0,
          bottom: 0,
          width,
          background: BIGBOARD.surface,
          borderLeft: `1px solid ${BIGBOARD.line}`,
          boxShadow: '-12px 0 36px rgba(11,18,32,0.14)',
          zIndex: 91,
          display: 'flex',
          flexDirection: 'column',
          fontFamily: BIGBOARD.fontSans,
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '20px 24px 14px',
            borderBottom: `1px solid ${BIGBOARD.line}`,
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ fontSize: 16, fontWeight: 700, color: BIGBOARD.ink, letterSpacing: '0.01em' }}>
              {title}
            </div>
            {subtitle && (
              <div style={{ fontSize: 12, color: BIGBOARD.inkSubtle, marginTop: 3 }}>{subtitle}</div>
            )}
            {meta && (
              <div style={{
                fontFamily: BIGBOARD.fontMono,
                fontSize: 11,
                color: BIGBOARD.inkBody,
                marginTop: 8,
                letterSpacing: '0.04em',
              }}>
                {meta}
              </div>
            )}
          </div>
          <BBButton variant="ghost" onClick={onClose}>Close</BBButton>
        </div>

        {/* Body: callers pass their own content (table, form, detail cards).
            The outer frame handles scroll, so children should not scroll themselves. */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '8px 0' }}>
          {children}
        </div>
      </aside>
    </>
  );
}
