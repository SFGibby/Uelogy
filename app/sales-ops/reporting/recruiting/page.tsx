// /sales-ops/reporting/recruiting -- new recruits per division against each
// Divisional's weekly goal, plus headcount movement. Weekly data from Enzy.
// Server-rendered; the view bar is plain links so a screenshot or PDF matches the URL.

import { BBCard, BBTable, BBChip } from '../../../../components/sales-ops/reporting/primitives';
import { Head, Pill, Tile, Empty, grid, dateInput, applyBtn } from '../../../../components/sales-ops/reporting/page-bits';
import RecruitingDivisionTable from '../../../../components/sales-ops/recruiting/RecruitingDivisionTable';
import { BIGBOARD } from '../../../../lib/sales-ops/reporting-design';
import { leadWindowRange, fmtRange } from '../../../../lib/sales-ops/lead-tracker';
import type { LeadWindow } from '../../../../lib/sales-ops/lead-tracker';
import {
  buildRecruitingReport, RECRUITING_DATA_NOTE, RECRUITING_IS_MOCK, RECRUITING_SOURCE, RECRUITING_EXCLUDED,
} from '../../../../lib/sales-ops/recruiting';
import { fetchAllForecasts } from '../../../../lib/sales-ops/region-forecast-store';

export const dynamic = 'force-dynamic';

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const WINDOWS: Array<{ id: LeadWindow; label: string }> = [
  { id: 'week', label: 'This Week' },
  { id: 'last_week', label: 'Last Week' },
  { id: 'month', label: 'This Month' },
  { id: 'quarter', label: 'This Quarter' },
];
const VALID = new Set(['week', 'last_week', 'month', 'quarter', 'custom']);
const signed = (v: number | null) => (v === null ? '--' : v > 0 ? `+${v}` : `${v}`);
const shortDay = (s: string) => new Date(s + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

interface PageProps {
  searchParams: Promise<{ window?: string; start?: string; end?: string }>;
}

export default async function RecruitingPage({ searchParams }: PageProps) {
  const p = await searchParams;
  let win = (VALID.has(p.window ?? '') ? p.window : 'week') as LeadWindow;
  const custom = { start: p.start, end: p.end };
  if (win === 'custom' && !(custom.start && custom.end && ISO.test(custom.start) && ISO.test(custom.end) && custom.start <= custom.end)) win = 'week';
  const range = leadWindowRange(win, custom);
  const r = buildRecruitingReport(range, await fetchAllForecasts());
  const rangeLabel = fmtRange(range.start, range.end);
  const href = (w: string) => `/sales-ops/reporting/recruiting${w === 'week' ? '' : `?window=${w}`}`;
  const t = r.totals;
  const weeksNote = r.weekKeys.length > 1 ? ` Weekly data, so it counts the ${r.weekKeys.length} whole weeks this view touches.` : '';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 28, fontFamily: BIGBOARD.fontSans }}>
      {/* View bar */}
      <div style={{ background: BIGBOARD.surface, border: `1px solid ${BIGBOARD.line}`, padding: '12px 16px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
        <span style={{ fontFamily: BIGBOARD.fontMono, fontSize: 12, color: BIGBOARD.inkSubtle, letterSpacing: '0.12em', marginRight: 6 }}>VIEW</span>
        {WINDOWS.map(w => <Pill key={w.id} href={href(w.id)} active={win === w.id}>{w.label}</Pill>)}
        <form method="get" action="/sales-ops/reporting/recruiting" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginLeft: 6 }}>
          <input type="hidden" name="window" value="custom" />
          <input type="date" name="start" defaultValue={range.start} aria-label="Start date" style={dateInput} />
          <span style={{ fontSize: 12, color: BIGBOARD.inkSubtle }}>to</span>
          <input type="date" name="end" defaultValue={range.end} aria-label="End date" style={dateInput} />
          <button type="submit" style={applyBtn}>Apply</button>
        </form>
      </div>

      {/* Title */}
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontSize: 17, fontWeight: 700, letterSpacing: '0.04em', textTransform: 'uppercase', color: BIGBOARD.ink }}>Recruiting</div>
          <div style={{ fontSize: 13, color: BIGBOARD.inkSubtle, marginTop: 4 }}>
            {rangeLabel}.{weeksNote}
          </div>
        </div>
        {RECRUITING_IS_MOCK && <BBChip variant="warn">Mock data</BBChip>}
      </div>

      {r.hasData ? (
        <>
          {/* Big numbers */}
          <div style={grid(170)}>
            <Tile label="New recruits" value={t.newRecruits} sub={t.goal !== null ? `Goal ${t.goal}` : undefined} help="Enzy accounts created in this view. Bulk loads are left out." />
            <Tile label="Still active" value={t.stillActive} sub={t.newRecruits ? `${Math.round((t.stillActive / t.newRecruits) * 100)}% of new recruits` : undefined} help="How many of those new recruits are active in Enzy today." />
            <Tile label="Active headcount" value={t.headcount ?? '--'} sub={t.netChange !== null ? `${signed(t.netChange)} net in this view` : undefined} help="Active Enzy users across the divisions at the end of the last week in this view. Includes everyone, not just new recruits." />
            <Tile
              label="Dealers"
              value={r.dealer?.newRecruits ?? 0}
              sub={r.dealer?.headcount != null ? `${r.dealer.headcount} active dealer accounts` : undefined}
              help="New dealer accounts in this view. Dealers are their own division for now. The onboarding steps aren't in this data yet."
            />
          </div>

          {/* By division */}
          <RecruitingDivisionTable rows={r.rows} weekKey={r.singleWeek} rangeLabel={rangeLabel} />

          {/* By week */}
          {r.byWeek.length > 1 && (
            <BBCard title={<Head label="By week" help="All divisions together, one row per week. Deactivated and Reactivated start Nov 11, so earlier weeks show --." />} noPad>
              <BBTable
                compact
                headers={[{ label: 'Week' }, { label: 'New recruits' }, { label: 'Still active' }, { label: 'Deactivated' }, { label: 'Reactivated' }, { label: 'Net change' }, { label: 'Active headcount' }]}
                rows={[...r.byWeek].reverse().map(w => ({
                  cells: [
                    `${shortDay(w.start)} to ${shortDay(w.end)}`,
                    <span key="n" style={{ fontWeight: 700 }}>{w.newRecruits}</span>,
                    w.stillActive,
                    w.deactivated ?? '--',
                    w.reactivated ?? '--',
                    <span key="c" style={{ color: w.netChange === null ? BIGBOARD.inkMuted : w.netChange >= 0 ? BIGBOARD.good : BIGBOARD.bad, fontWeight: 600 }}>{signed(w.netChange)}</span>,
                    w.headcount ?? '--',
                  ],
                }))}
              />
            </BBCard>
          )}
        </>
      ) : (
        <BBCard title="No data for this view" noPad>
          <Empty>The recruiting data runs through {r.latestWeek}. Pick a view inside that.</Empty>
        </BBCard>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: BIGBOARD.inkSubtle }}>
        <span>Data: {RECRUITING_DATA_NOTE}. {RECRUITING_SOURCE}</span>
        {RECRUITING_EXCLUDED.map(x => <span key={x}>{x}</span>)}
      </div>
    </div>
  );
}
