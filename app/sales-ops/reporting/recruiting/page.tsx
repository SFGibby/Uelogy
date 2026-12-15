// /sales-ops/reporting/recruiting -- new recruits, signed and onboarded per
// division against each Divisional's weekly goal, plus dealers in onboarding.
// Server-rendered; the view bar is plain links so a screenshot or PDF matches the URL.

import Link from 'next/link';
import { BBCard, BBTable, BBChip } from '../../../../components/sales-ops/reporting/primitives';
import { Head, Pill, Tile, Empty, grid, dateInput, applyBtn } from '../../../../components/sales-ops/reporting/page-bits';
import RecruitingDivisionTable from '../../../../components/sales-ops/recruiting/RecruitingDivisionTable';
import { BIGBOARD } from '../../../../lib/sales-ops/reporting-design';
import type { BigBoardChipVariant } from '../../../../lib/sales-ops/reporting-design';
import { leadWindowRange, fmtRange } from '../../../../lib/sales-ops/lead-tracker';
import type { LeadWindow } from '../../../../lib/sales-ops/lead-tracker';
import {
  buildRecruitingReport, recruitStage, daysSince, RECRUITING_DATA_NOTE, RECRUITING_IS_MOCK,
} from '../../../../lib/sales-ops/recruiting';
import type { RecruitStage } from '../../../../lib/sales-ops/recruiting';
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
const STAGE_CHIP: Record<RecruitStage, BigBoardChipVariant> = { 'Docs sent': 'warn', Signed: 'acc', Onboarded: 'good', Dropped: 'mute' };
const shortDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/Denver' }) : '–';

interface PageProps {
  searchParams: Promise<{ window?: string; start?: string; end?: string; rows?: string }>;
}

export default async function RecruitingPage({ searchParams }: PageProps) {
  const p = await searchParams;
  let win = (VALID.has(p.window ?? '') ? p.window : 'week') as LeadWindow;
  const custom = { start: p.start, end: p.end };
  if (win === 'custom' && !(custom.start && custom.end && ISO.test(custom.start) && ISO.test(custom.end) && custom.start <= custom.end)) win = 'week';
  const range = leadWindowRange(win, custom);
  const r = buildRecruitingReport(range, await fetchAllForecasts());
  const showAll = p.rows === 'all';
  const rangeLabel = fmtRange(range.start, range.end);

  const href = (over: Record<string, string | undefined>) => {
    const q = new URLSearchParams();
    const merged = { window: win, start: win === 'custom' ? range.start : undefined, end: win === 'custom' ? range.end : undefined, ...over };
    for (const [k, v] of Object.entries(merged)) if (v && !(k === 'window' && v === 'week')) q.set(k, v);
    const s = q.toString();
    return `/sales-ops/reporting/recruiting${s ? `?${s}` : ''}`;
  };

  const t = r.totals;
  const list = showAll ? r.list : r.list.slice(0, 40);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 28, fontFamily: BIGBOARD.fontSans }}>
      {/* View bar */}
      <div style={{ background: BIGBOARD.surface, border: `1px solid ${BIGBOARD.line}`, padding: '12px 16px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
        <span style={{ fontFamily: BIGBOARD.fontMono, fontSize: 12, color: BIGBOARD.inkSubtle, letterSpacing: '0.12em', marginRight: 6 }}>VIEW</span>
        {WINDOWS.map(w => (
          <Pill key={w.id} href={href({ window: w.id, start: undefined, end: undefined, rows: undefined })} active={win === w.id}>{w.label}</Pill>
        ))}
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
            {rangeLabel}. Each step counts on the day it happened.
          </div>
        </div>
        {RECRUITING_IS_MOCK && <BBChip variant="warn">Mock data</BBChip>}
      </div>

      {/* Big numbers */}
      <div style={grid(170)}>
        <Tile label="New recruits" value={t.newRecruits} help="Docs sent in this view." />
        <Tile label="Signed" value={t.signed} sub={t.goal !== null ? `Goal ${t.goal}` : undefined} help="Signed their docs in this view." />
        <Tile label="Onboarded" value={t.onboarded} help="Finished onboarding in this view." />
        <Tile
          label="Dealers in onboarding"
          value={r.dealers.inOnboarding}
          sub={r.dealers.awaitingSignature ? `Plus ${r.dealers.awaitingSignature} waiting to sign` : undefined}
          help="Live count right now: dealers who signed and aren't onboarded yet. Not affected by the view."
        />
      </div>

      {/* By division */}
      <RecruitingDivisionTable rows={r.rows} weekKey={r.singleWeek} rangeLabel={rangeLabel} />

      {/* Dealer onboarding */}
      <BBCard
        title={<Head label="Dealer pipeline" help="Every dealer with docs sent who isn't onboarded yet, oldest first. Live, not affected by the view." />}
        titleRight={`${r.dealers.inOnboarding} onboarding, ${r.dealers.awaitingSignature} waiting to sign`}
        noPad
      >
        {r.dealers.pipeline.length ? (
          <BBTable
            compact
            headers={[{ label: 'Dealer', mono: true }, { label: 'Step', align: 'left' }, { label: 'Docs sent', align: 'left' }, { label: 'Signed', align: 'left' }, { label: 'Days open' }]}
            rows={r.dealers.pipeline.map(d => {
              const days = daysSince(d.docs_sent_at);
              return {
                cells: [
                  d.recruit_id,
                  <BBChip key="s" variant={d.signed_at ? 'acc' : 'warn'}>{d.onboarding_step ?? (d.signed_at ? 'Signed' : 'Docs sent')}</BBChip>,
                  shortDate(d.docs_sent_at),
                  shortDate(d.signed_at),
                  <span key="d" style={{ color: days > 30 ? BIGBOARD.bad : days > 14 ? BIGBOARD.warnAlt : BIGBOARD.inkBody, fontWeight: days > 14 ? 700 : 400 }}>{days}</span>,
                ],
              };
            })}
          />
        ) : <Empty>No dealers in the pipeline right now.</Empty>}
      </BBCard>

      {/* Recruit list */}
      <BBCard
        title={<Head label="Recruits" help="Anyone with docs sent, signed or onboarded in this view. Newest first. IDs only on this page." />}
        titleRight={`${list.length} of ${r.list.length}`}
        noPad
      >
        {r.list.length ? (
          <>
            <BBTable
              compact
              headers={[
                { label: 'Recruit', mono: true }, { label: 'Division', align: 'left' }, { label: 'Team', align: 'left' }, { label: 'Stage', align: 'left' },
                { label: 'Docs sent', align: 'left' }, { label: 'Signed', align: 'left' }, { label: 'Onboarded', align: 'left' },
              ]}
              rows={list.map(x => {
                const st = recruitStage(x);
                return {
                  cells: [
                    x.recruit_id, x.division, x.team ?? '–',
                    <BBChip key="s" variant={STAGE_CHIP[st]}>{st}</BBChip>,
                    shortDate(x.docs_sent_at), shortDate(x.signed_at), shortDate(x.onboarded_at),
                  ],
                };
              })}
            />
            {!showAll && r.list.length > list.length && (
              <div style={{ padding: '10px 16px', borderTop: `1px solid ${BIGBOARD.line}` }}>
                <Link href={href({ rows: 'all' })} scroll={false} style={{ fontFamily: BIGBOARD.fontMono, fontSize: 12, fontWeight: 700, color: BIGBOARD.accent, letterSpacing: '0.08em', textDecoration: 'none' }}>
                  SHOW ALL {r.list.length}
                </Link>
              </div>
            )}
          </>
        ) : <Empty>No recruiting activity in this view.</Empty>}
      </BBCard>

      <div style={{ fontSize: 12, color: BIGBOARD.inkSubtle }}>Data: {RECRUITING_DATA_NOTE}</div>
    </div>
  );
}
