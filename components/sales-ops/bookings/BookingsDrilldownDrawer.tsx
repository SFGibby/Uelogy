'use client';

// BookingsDrilldownDrawer
// Thin wrapper over the shared DrilldownDrawer primitive. Only the content
// (the bookings table) lives here -- the scrim, slide-in, header, scroll,
// and ESC handling are in reporting/DrilldownDrawer.

import type { BookingEntry } from '../../../lib/sales-ops/types';
import { BIGBOARD } from '../../../lib/sales-ops/reporting-design';
import DrilldownDrawer from '../reporting/DrilldownDrawer';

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
  const totalValue = bookings.reduce((s, b) => s + (b.current_contract_value_usd || 0), 0);
  const statusColor: Record<string, string> = {
    booked:    BIGBOARD.ink,
    installed: BIGBOARD.good,
    cancelled: BIGBOARD.bad,
  };

  const meta = (
    <>
      {bookings.length} booking{bookings.length === 1 ? '' : 's'}
      {totalValue > 0 && ` \u00b7 $${totalValue.toLocaleString()} contract value`}
    </>
  );

  return (
    <DrilldownDrawer open={open} onClose={onClose} title={title} subtitle={subtitle} meta={meta}>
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
                  {b.state || '\u2014'}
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
    </DrilldownDrawer>
  );
}
