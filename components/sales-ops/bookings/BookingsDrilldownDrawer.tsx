'use client';

// BookingsDrilldownDrawer
// Reusable drilldown slide-in panel for the Bookings surface.
// Takes a filtered list of bookings and shows the raw rows.
// Triggered from any aggregate cell (financier, region, state, channel).

import type { BookingEntry } from '../../../lib/sales-ops/types';
import { BIGBOARD } from '../../../lib/sales-ops/reporting-design';
import { BBButton } from '../reporting/primitives';
import { useEffect } from 'react';

interface BookingsDrilldownDrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  bookings: BookingEntry[];
}

export default function BookingsDrilldownDrawer({
  open,
  onClose,
  title,
  subtitle,
  bookings,
}: BookingsDrilldownDrawerProps) {
  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const totalValue = bookings.reduce((s, b) => s + (b.current_contract_value_usd || 0), 0);
  const statusColor: Record<string, string> = {
    booked:    BIGBOARD.ink,
    installed: BIGBOARD.good,
    cancelled: BIGBOARD.bad,
  };

  return (
    <>
      {/* Scrim */}
      <div
        onClick={onClose}
        style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(238,241,245,0.72)',
          backdropFilter: 'none',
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
          width: 'min(820px, 94vw)',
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
          <div>
            <div style={{ fontSize: 16, fontWeight: 700, color: BIGBOARD.ink, letterSpacing: '0.01em' }}>
              {title}
            </div>
            {subtitle && (
              <div style={{ fontSize: 12, color: BIGBOARD.inkSubtle, marginTop: 3 }}>{subtitle}</div>
            )}
            <div style={{
              fontFamily: BIGBOARD.fontMono,
              fontSize: 11,
              color: BIGBOARD.inkBody,
              marginTop: 8,
              letterSpacing: '0.04em',
            }}>
              {bookings.length} booking{bookings.length === 1 ? '' : 's'}
              {totalValue > 0 && ` · $${totalValue.toLocaleString()} contract value`}
            </div>
          </div>
          <BBButton variant="ghost" onClick={onClose}>Close</BBButton>
        </div>

        {/* Table */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '8px 0' }}>
          {bookings.length === 0 ? (
            <div style={{ padding: '32px 24px', color: BIGBOARD.inkSubtle, fontSize: 13 }}>
              No bookings match this filter.
            </div>
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead>
                <tr style={{ background: BIGBOARD.surfaceSub }}>
                  {['Date', 'Rep', 'State', 'Channel', 'Mix', 'Financier', 'Status', 'Contract'].map(h => (
                    <th
                      key={h}
                      style={{
                        textAlign: h === 'Contract' ? 'right' : 'left',
                        padding: '8px 12px',
                        fontFamily: BIGBOARD.fontMono,
                        fontSize: 10,
                        letterSpacing: '0.1em',
                        textTransform: 'uppercase',
                        color: BIGBOARD.inkSubtle,
                        borderBottom: `1px solid ${BIGBOARD.lineHi}`,
                      }}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {bookings.map(b => (
                  <tr key={b.booking_id} style={{ borderBottom: `1px solid ${BIGBOARD.line}` }}>
                    <td style={{ padding: '8px 12px', fontFamily: BIGBOARD.fontMono, color: BIGBOARD.inkBody }}>
                      {b.booked_date}
                    </td>
                    <td style={{ padding: '8px 12px', color: BIGBOARD.ink }}>{b.rep_name}</td>
                    <td style={{ padding: '8px 12px', fontFamily: BIGBOARD.fontMono, color: BIGBOARD.inkBody }}>
                      {b.state || '—'}
                    </td>
                    <td style={{ padding: '8px 12px', color: BIGBOARD.inkBody }}>{b.dealer_channel}</td>
                    <td style={{ padding: '8px 12px', color: BIGBOARD.inkBody }}>{b.product_mix}</td>
                    <td style={{ padding: '8px 12px', color: BIGBOARD.inkBody }}>{b.financier}</td>
                    <td style={{
                      padding: '8px 12px',
                      color: statusColor[b.status_current] ?? BIGBOARD.inkBody,
                      fontWeight: 600,
                      textTransform: 'capitalize',
                    }}>
                      {b.status_current}
                    </td>
                    <td style={{
                      padding: '8px 12px',
                      fontFamily: BIGBOARD.fontMono,
                      textAlign: 'right',
                      color: BIGBOARD.ink,
                    }}>
                      ${(b.current_contract_value_usd || 0).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </aside>
    </>
  );
}
