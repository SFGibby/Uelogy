// Organic leads that booked a deal, by the day the deal came into Merdeka.
// Shows which campaign set the lead (Cobalt, Guiding Light) or our own reps.
import { BBCard, BBTable, BBChip } from './primitives';
import { Head, Empty } from './page-bits';
import { BIGBOARD } from '../../../lib/sales-ops/reporting-design';
import type { BigBoardChipVariant } from '../../../lib/sales-ops/reporting-design';
import { ORGANIC_BOOKINGS } from '../../../lib/sales-ops/organic-bookings';

const CAMPAIGN: Record<string, string> = { cobalt: 'Cobalt', guiding_light: 'Guiding Light' };
const STATUS_CHIP: Record<string, BigBoardChipVariant> = {
  Active: 'good', Completed: 'good', 'On hold': 'warn', 'Pending cancel': 'bad', Cancelled: 'mute',
};
const short = (iso: string) => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: '2-digit', timeZone: 'UTC' });

export default function OrganicBookedCard({ range, rangeLabel }: { range: { start: string; end: string }; rangeLabel: string }) {
  const all = ORGANIC_BOOKINGS;
  const inView = all.filter(d => d.booked_date >= range.start && d.booked_date <= range.end);
  const fallback = inView.length === 0;
  const list = fallback ? all.slice(0, 10) : inView;
  const cobalt = all.filter(d => d.campaign === 'cobalt');
  const gl = all.filter(d => d.campaign === 'guiding_light');
  const live = (ds: typeof all) => ds.filter(d => d.status !== 'Cancelled' && d.status !== 'Pending cancel').length;

  return (
    <BBCard
      title={<Head label="Booked organic leads" help="Organic leads that turned into a deal in Merdeka. Matched on name, then confirmed on the homeowner's email, phone, or ZIP and house number. Guiding Light deals signed in Enerflo (Convoy) are added too. Booked = the day the deal came into Merdeka. Campaign shows who set the lead: Cobalt (Ty Whittaker), Guiding Light, or our own reps." />}
      titleRight={fallback ? 'Latest 10, all time' : rangeLabel}
      noPad
    >
      <div style={{ padding: '10px 12px', fontSize: 13, color: BIGBOARD.inkSubtle, display: 'flex', gap: 18, flexWrap: 'wrap' }}>
        <span><b style={{ color: BIGBOARD.ink }}>{all.length}</b> booked all time ({live(all)} still active)</span>
        <span>Cobalt <b style={{ color: BIGBOARD.ink }}>{cobalt.length}</b> ({live(cobalt)} active)</span>
        <span>Guiding Light <b style={{ color: BIGBOARD.ink }}>{gl.length}</b> ({live(gl)} active)</span>
        <span>Our reps <b style={{ color: BIGBOARD.ink }}>{all.length - cobalt.length - gl.length}</b></span>
      </div>
      {fallback && <Empty>No organic leads booked in this view. Showing the 10 most recent.</Empty>}
      <BBTable
        compact
        headers={[
          { label: 'Booked', align: 'left' }, { label: 'State', align: 'left' }, { label: 'Lead came in', align: 'left' }, { label: 'Campaign', align: 'left' },
          { label: 'Rep', align: 'left' }, { label: 'Product', align: 'left' }, { label: 'Status', align: 'left' }, { label: 'Deal #' },
        ]}
        rows={list.map(d => ({
          cells: [
            short(d.booked_date), d.state ?? '–', d.lead_date ? short(d.lead_date) : '–',
            d.campaign ? <BBChip key="c" variant={d.campaign === 'cobalt' ? 'acc' : 'warn'}>{CAMPAIGN[d.campaign] ?? d.campaign}</BBChip> : <span key="c" style={{ color: BIGBOARD.inkMuted }}>Our reps</span>,
            d.rep, d.product,
            <BBChip key="s" variant={STATUS_CHIP[d.status] ?? 'mute'}>{d.status}</BBChip>,
            d.deal,
          ],
        }))}
      />
    </BBCard>
  );
}
