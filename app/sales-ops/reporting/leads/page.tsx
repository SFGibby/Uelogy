// /sales-ops/reporting/leads -- Lead Tracker for the Lead and Digital Appointment Program
// (Memo GCS-76A). Sources come from lead-tracker-data.json; since 2026-12-16 these are
// the appointment generator campaigns (Cobalt, Guiding Light, Energy Pal) from Merdeka.
// Server-rendered from the URL, so a screenshot or PDF matches it. Dates come
// from the shared Reporting windows (lib/sales-ops/windows.ts, Mountain time).

import Link from 'next/link';
import { BBCard, BBTable, BBChip } from '../../../../components/sales-ops/reporting/primitives';
import { Head, Tile, SectionLabel, Empty, grid } from '../../../../components/sales-ops/reporting/page-bits';
import WindowBar, { FilterRow, ParamButton } from '../../../../components/sales-ops/reporting/WindowBar';
import { BIGBOARD } from '../../../../lib/sales-ops/reporting-design';
import type { BigBoardChipVariant } from '../../../../lib/sales-ops/reporting-design';
import {
  LEAD_SOURCES, LEAD_DATA_NOTE, IS_MOCK, LEAD_STATES,
  buildLeadReport, fmtHours, stageOf,
} from '../../../../lib/sales-ops/lead-tracker';
import type { Stage, CountBy } from '../../../../lib/sales-ops/lead-tracker';
import { parseWindowParams, windowRange, fmtRange, WINDOW_LABELS } from '../../../../lib/sales-ops/windows';
import DispositionsCard from '../../../../components/sales-ops/reporting/DispositionsCard';
import OrganicIntakeCard from '../../../../components/sales-ops/reporting/OrganicIntakeCard';
import OrganicBookedCard from '../../../../components/sales-ops/reporting/OrganicBookedCard';

export const dynamic = 'force-dynamic';

interface PageProps {
  searchParams: Promise<{ window?: string; source?: string; start?: string; end?: string; rows?: string; state?: string; by?: string }>;
}

const pctFmt = (v: number | null) => (v == null ? '–' : `${Math.round(v * 100)}%`);
const money = (v: number) => (v ? `$${Math.round(v / 1000).toLocaleString()}K` : '–');

const STAGE_CHIP: Record<Stage, BigBoardChipVariant> = {
  'Awaiting scrub': 'warn', 'Awaiting setter': 'warn', 'Awaiting approval': 'warn', 'Awaiting closer': 'warn',
  Rejected: 'mute', Denied: 'mute', Calling: 'acc', 'Appt set': 'acc',
  'No show': 'bad', Cancelled: 'bad', 'Not qualified': 'mute', 'Not interested': 'mute',
  'Follow up': 'acc', Booked: 'good',
};
const STATUS_CHIP: Record<string, BigBoardChipVariant> = { live: 'good', pilot: 'acc', setup: 'warn', paused: 'mute' };

const shortDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/Denver' }) : '–';

export default async function LeadTrackerPage({ searchParams }: PageProps) {
  const p = await searchParams;
  const { window: win, custom } = parseWindowParams(p);
  const source = LEAD_SOURCES.some(s => s.id === p.source) ? p.source! : 'all';
  const state = LEAD_STATES.includes(p.state ?? '') ? p.state! : 'all';
  const by: CountBy = p.by === 'updated' ? 'updated' : 'received';
  const range = windowRange(win, undefined, custom);
  const r = buildLeadReport(range, source, { state, by });
  const showAll = p.rows === 'all';

  const href = (over: Record<string, string | undefined>) => {
    const q = new URLSearchParams();
    const merged = { window: win, source, state, by, start: win === 'custom' ? range.start : undefined, end: win === 'custom' ? range.end : undefined, ...over };
    for (const [k, v] of Object.entries(merged)) {
      if (!v || ((k === 'source' || k === 'state') && v === 'all') || (k === 'window' && v === 'week') || (k === 'by' && v === 'received')) continue;
      q.set(k, v);
    }
    const s = q.toString();
    return `/sales-ops/reporting/leads${s ? `?${s}` : ''}`;
  };

  const a = r.attention;
  const t = r.totals;
  const rows = showAll ? r.rows : r.rows.slice(0, 40);
  const inScope = LEAD_SOURCES.filter(s => source === 'all' || s.id === source);
  const hasWebsite = inScope.some(s => s.id === 'website');
  const hasApproval = inScope.some(s => s.requires_approval);
  // Website / Generic sources are called submissions, not leads.
  const sub = inScope.length > 0 && inScope.every(s => s.submission);
  const noun = sub ? 'submission' : 'lead';
  const Noun = sub ? 'Submission' : 'Lead';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 28, fontFamily: BIGBOARD.fontSans }}>
      <WindowBar>
        <FilterRow title="Campaign">
          <ParamButton param="source" value={null} active={source === 'all'}>All</ParamButton>
          {LEAD_SOURCES.map(s => (
            <ParamButton key={s.id} param="source" value={s.id} active={source === s.id}>{s.name}</ParamButton>
          ))}
        </FilterRow>
        <FilterRow title="Count by">
          <ParamButton param="by" value={null} active={by === 'received'}>Date in</ParamButton>
          <ParamButton param="by" value="updated" active={by === 'updated'}>Last update</ParamButton>
        </FilterRow>
      </WindowBar>

      {/* Title */}
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontSize: 17, fontWeight: 700, letterSpacing: '0.04em', textTransform: 'uppercase', color: BIGBOARD.ink }}>
            {sub ? 'Submissions' : 'Lead Program'}
          </div>
          <div style={{ fontSize: 13, color: BIGBOARD.inkSubtle, marginTop: 4 }}>
            {WINDOW_LABELS[win]}, {fmtRange(range.start, range.end)}{state !== 'all' ? `, ${state}` : ''}. Counted by {by === 'updated' ? `the last time anything happened to the ${noun}` : `the day the ${noun} came in`}.
          </div>
        </div>
        {IS_MOCK && <BBChip variant="warn">Mock data</BBChip>}
      </div>

      {/* KPIs */}
      <div style={grid(150)}>
        <Tile label="In" value={t.in} help={`${Noun}s received in this window.`} />
        <Tile label="Appts set" value={t.set} sub={pctFmt(t.in ? t.set / t.in : null) + ' of in'} />
        <Tile label="Ran" value={t.ran} help="Appointment happened: booked, follow up, not interested or not qualified. No shows and cancels don't count." />
        <Tile label="Booked" value={t.closed} sub={money(t.revenue)} />
        <Tile label="Book rate" value={pctFmt(t.closeRate)} help="Booked divided by ran." />
        <Tile label={sub ? "Speed to first call" : "Speed to lead"} value={fmtHours(t.speedToLead)} help="Median time from assigned to the first call." />
      </div>

      <OrganicIntakeCard range={range} rangeLabel={fmtRange(range.start, range.end)} />

      <OrganicBookedCard range={range} rangeLabel={fmtRange(range.start, range.end)} />

      <DispositionsCard view={r.dispositions.view} qtd={r.dispositions.qtd} countBy={by} />

      {/* Needs attention: current state, not the window */}
      <div>
        <SectionLabel label="Needs attention" help="Live counts right now, across all dates. Not affected by the view." />
        <div style={grid(170)}>
          {hasWebsite && <Tile label="Awaiting scrub" value={a.awaitingScrub} tone={a.awaitingScrub ? 'warn' : undefined} help="Website leads Marketing hasn't scrubbed yet." />}
          {hasWebsite && <Tile label="Awaiting setter" value={a.awaitingSetter} tone={a.awaitingSetter ? 'warn' : undefined} help="Clean website leads GCS hasn't assigned to a setter." />}
          {hasApproval && <Tile label="Needs approval" value={a.awaitingApproval} tone={a.awaitingApproval ? 'warn' : undefined} help="Ashborn appointments waiting on KKL or GCS." />}
          {hasApproval && <Tile label="Ran unapproved" value={a.ranWithoutApproval.length} tone={a.ranWithoutApproval.length ? 'bad' : undefined} help="Ashborn appointments scheduled without Sales Ops approval." sub={a.ranWithoutApproval.slice(0, 3).map(l => l.lead_id).join(', ') || undefined} />}
          <Tile label="Self-gen match" value={a.selfGenMatches.length} tone={a.selfGenMatches.length ? 'bad' : undefined} help="Program appointments that match a rep's self-gen deal. Possible way around the adder." sub={a.selfGenMatches.slice(0, 2).map(l => `${l.lead_id} / ${l.self_gen_match_deal_id}`).join(', ') || undefined} />
          {a.pilot.map(pl => (
            <Tile key={pl.source + pl.state} label={`${pl.source} ${pl.state}`} value={`${pl.used}/${pl.cap}`} tone={pl.used >= pl.cap ? 'bad' : undefined} help={`${pl.source} pilot: ${pl.cap} appointments approved in ${pl.state}.`} />
          ))}
        </div>
      </div>

      {/* Funnel by source */}
      <BBCard title={<Head label="By campaign" help="Clean = passed Marketing's scrub (Website) or approved (Ashborn). Qualified = share of ran appointments the closer marked qualified." />} titleRight={fmtRange(range.start, range.end)} noPad>
        <BBTable
          headers={[
            { label: 'Campaign' }, { label: 'Type', align: 'left' }, { label: 'Status', align: 'left' },
            { label: 'In' }, { label: 'Clean' }, { label: 'Set' }, { label: 'Ran' }, { label: 'Booked' },
            { label: 'Set rate' }, { label: 'Book rate' }, { label: 'Qualified' }, { label: 'Revenue' },
          ]}
          rows={[
            ...r.funnel.map(f => ({
              cells: [
                <Link key="n" href={href({ source: f.id, rows: undefined })} style={{ color: BIGBOARD.ink, fontWeight: 600, textDecoration: 'none' }}>{f.name}</Link>,
                f.type === 'lead' ? (LEAD_SOURCES.find(s => s.id === f.id)?.submission ? 'Submission' : 'Lead') : 'Appointment',
                <BBChip key="s" variant={STATUS_CHIP[f.status] ?? 'mute'}>{f.status === 'setup' ? 'Setup' : f.status[0].toUpperCase() + f.status.slice(1)}</BBChip>,
                f.in, f.clean ?? '–', f.set, f.ran, f.closed,
                pctFmt(f.in ? f.set / f.in : null), pctFmt(f.ran ? f.closed / f.ran : null), pctFmt(f.qualifiedPct), money(f.revenue),
              ],
            })),
            ...(r.funnel.length > 1 ? [{
              isTotal: true,
              cells: ['Total', '', '', t.in, '', t.set, t.ran, t.closed, pctFmt(t.in ? t.set / t.in : null), pctFmt(t.closeRate), '', money(t.revenue)],
            }] : []),
          ]}
        />
      </BBCard>

      {/* SLAs */}
      {r.sla.length > 0 && (
        <BBCard title={<Head label="SLAs" help="Each step's target, how fast it actually ran, and how many are past target and still open. Targets live in the data file." />} noPad>
          <BBTable
            headers={[{ label: 'Step' }, { label: 'Target' }, { label: 'Median' }, { label: 'On time' }, { label: 'Done' }, { label: 'Late, still open' }]}
            rows={r.sla.map(s => ({
              cells: [
                <Head key="h" label={s.stage} help={s.help} />,
                fmtHours(s.target), fmtHours(s.median),
                <span key="o" style={{ color: s.onTime == null ? BIGBOARD.inkMuted : s.onTime >= 0.8 ? BIGBOARD.good : s.onTime >= 0.5 ? BIGBOARD.warnAlt : BIGBOARD.bad, fontWeight: 700 }}>{pctFmt(s.onTime)}</span>,
                s.n,
                s.lateOpen ? <span key="l" style={{ color: BIGBOARD.bad, fontWeight: 700 }}>{s.lateOpen}</span> : 0,
              ],
            }))}
          />
        </BBCard>
      )}

      {/* People */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(460px, 100%), 1fr))', gap: 16 }}>
        <BBCard title={<Head label="Setters" help={`${Noun}s assigned to each setter or campaign in this window.`} />} noPad>
          {r.setters.length ? (
            <BBTable
              compact
              headers={[{ label: 'Setter' }, { label: 'Assigned' }, { label: 'Called' }, { label: 'Set' }, { label: 'Set rate' }, { label: 'Speed' }]}
              rows={r.setters.map(s => ({ cells: [s.name, s.a, s.b, s.c, pctFmt(s.a ? s.c / s.a : null), s.extra] }))}
            />
          ) : <Empty>No setter activity in this view.</Empty>}
        </BBCard>
        <BBCard title={<Head label="Closers" help="Program appointments each closer had in this window." />} noPad>
          {r.closers.length ? (
            <BBTable
              compact
              headers={[{ label: 'Closer' }, { label: 'Appts' }, { label: 'Ran' }, { label: 'Booked' }, { label: 'Book rate' }, { label: 'No shows' }]}
              rows={r.closers.map(c => ({ cells: [c.name, c.a, c.b, c.c, pctFmt(c.b ? c.c / c.b : null), c.extra] }))}
            />
          ) : <Empty>No program appointments in this view.</Empty>}
        </BBCard>
      </div>

      {/* Lead list */}
      <BBCard
        title={<Head label={`${Noun}s`} help="Newest first. IDs only: no customer names or numbers on this page." />}
        titleRight={`${rows.length} of ${r.rows.length}`}
        noPad
      >
        {r.rows.length ? (
          <>
            <BBTable
              compact
              headers={[
                { label: Noun, mono: true }, { label: 'Campaign', align: 'left' }, { label: 'In', align: 'left' }, { label: 'State', align: 'left' },
                { label: 'Division', align: 'left' }, { label: 'Stage', align: 'left' }, { label: 'Setter', align: 'left' }, { label: 'Closer', align: 'left' },
                { label: 'Appt', align: 'left' }, { label: 'Deal', align: 'left', mono: true }, { label: 'Revenue' },
              ]}
              rows={rows.map(l => {
                const st = stageOf(l);
                return {
                  cells: [
                    l.lead_id,
                    LEAD_SOURCES.find(s => s.id === l.source)?.name ?? l.source,
                    shortDate(l.received_at), l.state, l.region,
                    <span key="s" style={{ display: 'inline-flex', gap: 4 }}>
                      <BBChip variant={STAGE_CHIP[st]}>{st}</BBChip>
                      {l.self_gen_match_deal_id && <BBChip variant="bad">Self-gen</BBChip>}
                    </span>,
                    l.setter ?? '–', l.closer ?? '–', shortDate(l.appt_at), l.deal_id ?? '–',
                    l.revenue ? `$${l.revenue.toLocaleString()}` : '–',
                  ],
                };
              })}
            />
            {!showAll && r.rows.length > rows.length && (
              <div style={{ padding: '10px 16px', borderTop: `1px solid ${BIGBOARD.line}` }}>
                <Link href={href({ rows: 'all' })} scroll={false} style={{ fontFamily: BIGBOARD.fontMono, fontSize: 12, fontWeight: 700, color: BIGBOARD.accent, letterSpacing: '0.08em', textDecoration: 'none' }}>
                  SHOW ALL {r.rows.length}
                </Link>
              </div>
            )}
          </>
        ) : <Empty>Nothing came in during this view.</Empty>}
      </BBCard>

      {/* Sources reference */}
      <BBCard title="Campaigns" noPad>
        <BBTable
          compact
          headers={[{ label: 'Campaign' }, { label: 'Type', align: 'left' }, { label: 'Contact', align: 'left' }, { label: 'Routing', align: 'left' }]}
          rows={LEAD_SOURCES.map(s => ({ cells: [s.name, s.type === 'lead' ? (s.submission ? 'Submission' : 'Lead') : 'Appointment', s.contact, <span key="r" style={{ whiteSpace: 'normal' }}>{s.routing}</span>] }))}
        />
      </BBCard>

      <div style={{ fontSize: 12, color: BIGBOARD.inkSubtle }}>Data: {LEAD_DATA_NOTE}</div>
    </div>
  );
}

