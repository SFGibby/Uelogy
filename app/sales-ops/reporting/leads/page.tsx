// /sales-ops/reporting/leads -- Lead Tracker for the Lead and Digital Appointment Program
// (Memo GCS-76A). Sources: Website (lead), Ashborn, Arbor, Enzy (appointment).
// Server-rendered; filters are plain links so a screenshot or PDF matches the URL.

import Link from 'next/link';
import type { CSSProperties, ReactNode } from 'react';
import { BBCard, BBTable, BBChip, BBHelpIcon } from '../../../../components/sales-ops/reporting/primitives';
import { BIGBOARD } from '../../../../lib/sales-ops/reporting-design';
import type { BigBoardChipVariant } from '../../../../lib/sales-ops/reporting-design';
import {
  LEAD_SOURCES, LEAD_WINDOWS, LEAD_DATA_NOTE, IS_MOCK,
  buildLeadReport, leadWindowRange, fmtRange, fmtHours, stageOf,
} from '../../../../lib/sales-ops/lead-tracker';
import type { LeadWindow, Stage } from '../../../../lib/sales-ops/lead-tracker';

export const dynamic = 'force-dynamic';

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const VALID = new Set(['week', 'last_week', 'month', 'quarter', 'all', 'custom']);

interface PageProps {
  searchParams: Promise<{ window?: string; source?: string; start?: string; end?: string; rows?: string }>;
}

const pctFmt = (v: number | null) => (v == null ? '–' : `${Math.round(v * 100)}%`);
const money = (v: number) => (v ? `$${Math.round(v / 1000).toLocaleString()}K` : '–');

const STAGE_CHIP: Record<Stage, BigBoardChipVariant> = {
  'Awaiting scrub': 'warn', 'Awaiting setter': 'warn', 'Awaiting approval': 'warn', 'Awaiting closer': 'warn',
  Rejected: 'mute', Denied: 'mute', Calling: 'acc', 'Appt set': 'acc',
  'No show': 'bad', Cancelled: 'bad', 'Not qualified': 'mute', 'Not interested': 'mute',
  'Follow up': 'acc', Closed: 'good',
};
const STATUS_CHIP: Record<string, BigBoardChipVariant> = { live: 'good', pilot: 'acc', setup: 'warn', paused: 'mute' };

const shortDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/Denver' }) : '–';

function Head({ label, help }: { label: string; help?: string }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
      {label}
      {help && <BBHelpIcon tooltip={help} />}
    </span>
  );
}

function Pill({ href, active, children }: { href: string; active: boolean; children: ReactNode }) {
  return (
    <Link
      href={href}
      scroll={false}
      style={{
        padding: '6px 11px',
        borderRadius: BIGBOARD.radius,
        border: `1px solid ${active ? BIGBOARD.accent : BIGBOARD.lineHi}`,
        background: active ? BIGBOARD.accentBg : BIGBOARD.surface,
        color: active ? BIGBOARD.accent : BIGBOARD.ink,
        fontFamily: BIGBOARD.fontSans,
        fontSize: 13,
        fontWeight: active ? 700 : 500,
        textDecoration: 'none',
        whiteSpace: 'nowrap',
      }}
    >
      {children}
    </Link>
  );
}

function Tile({ label, value, sub, help, tone }: { label: string; value: ReactNode; sub?: ReactNode; help?: string; tone?: 'warn' | 'bad' }) {
  return (
    <div
      style={{
        background: BIGBOARD.surface,
        border: `1px solid ${BIGBOARD.lineHi}`,
        borderLeft: tone ? `4px solid ${tone === 'bad' ? BIGBOARD.bad : BIGBOARD.warn}` : `1px solid ${BIGBOARD.lineHi}`,
        borderRadius: BIGBOARD.radiusCard,
        padding: '12px 16px',
        display: 'flex',
        flexDirection: 'column',
        gap: 4,
      }}
    >
      <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, color: BIGBOARD.inkBody, letterSpacing: '0.03em', textTransform: 'uppercase' }}>
        {label}
        {help && <BBHelpIcon tooltip={help} />}
      </span>
      <span style={{ fontFamily: BIGBOARD.fontMono, fontSize: 28, fontWeight: 700, color: BIGBOARD.ink, lineHeight: 1.1 }}>{value}</span>
      {sub && <span style={{ fontSize: 12, color: BIGBOARD.inkSubtle }}>{sub}</span>}
    </div>
  );
}

const grid = (min: number): CSSProperties => ({ display: 'grid', gridTemplateColumns: `repeat(auto-fit, minmax(${min}px, 1fr))`, gap: 12 });

export default async function LeadTrackerPage({ searchParams }: PageProps) {
  const p = await searchParams;
  let win = (VALID.has(p.window ?? '') ? p.window : 'week') as LeadWindow;
  const custom = { start: p.start, end: p.end };
  if (win === 'custom' && !(custom.start && custom.end && ISO.test(custom.start) && ISO.test(custom.end))) win = 'week';
  const source = LEAD_SOURCES.some(s => s.id === p.source) ? p.source! : 'all';
  const range = leadWindowRange(win, custom);
  const r = buildLeadReport(range, source);
  const showAll = p.rows === 'all';

  const href = (over: Record<string, string | undefined>) => {
    const q = new URLSearchParams();
    const merged = { window: win, source, start: win === 'custom' ? range.start : undefined, end: win === 'custom' ? range.end : undefined, ...over };
    for (const [k, v] of Object.entries(merged)) if (v && !(k === 'source' && v === 'all') && !(k === 'window' && v === 'week')) q.set(k, v);
    const s = q.toString();
    return `/sales-ops/reporting/leads${s ? `?${s}` : ''}`;
  };

  const a = r.attention;
  const t = r.totals;
  const rows = showAll ? r.rows : r.rows.slice(0, 40);
  const hasWebsite = source === 'all' || source === 'website';
  const hasApproval = source === 'all' || source === 'ashborn';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 28, fontFamily: BIGBOARD.fontSans }}>
      {/* View bar */}
      <div
        style={{
          background: BIGBOARD.surface,
          border: `1px solid ${BIGBOARD.line}`,
          padding: '12px 16px',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: 8,
        }}
      >
        <span style={{ fontFamily: BIGBOARD.fontMono, fontSize: 12, color: BIGBOARD.inkSubtle, letterSpacing: '0.12em', marginRight: 6 }}>VIEW</span>
        {LEAD_WINDOWS.map(w => (
          <Pill key={w.id} href={href({ window: w.id, start: undefined, end: undefined, rows: undefined })} active={win === w.id}>{w.label}</Pill>
        ))}
        <form method="get" action="/sales-ops/reporting/leads" style={{ display: 'flex', alignItems: 'center', gap: 6, marginLeft: 6 }}>
          <input type="hidden" name="window" value="custom" />
          {source !== 'all' && <input type="hidden" name="source" value={source} />}
          <input type="date" name="start" defaultValue={range.start === '2000-01-01' ? '' : range.start} aria-label="Start date" style={dateInput} />
          <span style={{ fontSize: 12, color: BIGBOARD.inkSubtle }}>to</span>
          <input type="date" name="end" defaultValue={range.start === '2000-01-01' ? '' : range.end} aria-label="End date" style={dateInput} />
          <button type="submit" style={applyBtn}>Apply</button>
        </form>
        <span style={{ flex: 1 }} />
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontFamily: BIGBOARD.fontMono, fontSize: 12, color: BIGBOARD.inkSubtle, letterSpacing: '0.12em', marginRight: 6 }}>SOURCE</span>
          <Pill href={href({ source: 'all', rows: undefined })} active={source === 'all'}>All</Pill>
          {LEAD_SOURCES.map(s => (
            <Pill key={s.id} href={href({ source: s.id, rows: undefined })} active={source === s.id}>{s.name}</Pill>
          ))}
        </div>
      </div>

      {/* Title */}
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontSize: 17, fontWeight: 700, letterSpacing: '0.04em', textTransform: 'uppercase', color: BIGBOARD.ink }}>
            Lead Program
          </div>
          <div style={{ fontSize: 13, color: BIGBOARD.inkSubtle, marginTop: 4 }}>
            {fmtRange(range.start, range.end)}. Counted by the day the lead or appointment came in.
          </div>
        </div>
        {IS_MOCK && <BBChip variant="warn">Mock data</BBChip>}
      </div>

      {/* KPIs */}
      <div style={grid(150)}>
        <Tile label="In" value={t.in} help="Website leads plus appointments received in this window." />
        <Tile label="Appts set" value={t.set} sub={pctFmt(t.in ? t.set / t.in : null) + ' of in'} />
        <Tile label="Ran" value={t.ran} help="Appointment happened: closed, follow up, not interested or not qualified. No shows and cancels don't count." />
        <Tile label="Closed" value={t.closed} sub={money(t.revenue)} />
        <Tile label="Close rate" value={pctFmt(t.closeRate)} help="Closed divided by ran." />
        <Tile label="Speed to lead" value={fmtHours(t.speedToLead)} help="Website leads: median time from assigned to the setter's first call." />
      </div>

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
      <BBCard title={<Head label="By source" help="Clean = passed Marketing's scrub (Website) or approved (Ashborn). Qualified = share of ran appointments the closer marked qualified." />} titleRight={fmtRange(range.start, range.end)} noPad>
        <BBTable
          headers={[
            { label: 'Source' }, { label: 'Type', align: 'left' }, { label: 'Status', align: 'left' },
            { label: 'In' }, { label: 'Clean' }, { label: 'Set' }, { label: 'Ran' }, { label: 'Closed' },
            { label: 'Set rate' }, { label: 'Close rate' }, { label: 'Qualified' }, { label: 'Revenue' },
          ]}
          rows={[
            ...r.funnel.map(f => ({
              cells: [
                <Link key="n" href={href({ source: f.id, rows: undefined })} style={{ color: BIGBOARD.ink, fontWeight: 600, textDecoration: 'none' }}>{f.name}</Link>,
                f.type === 'lead' ? 'Lead' : 'Appointment',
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
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(460px, 1fr))', gap: 16 }}>
        <BBCard title={<Head label="Setters" help="Website leads assigned to each setter in this window." />} noPad>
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
              headers={[{ label: 'Closer' }, { label: 'Appts' }, { label: 'Ran' }, { label: 'Closed' }, { label: 'Close rate' }, { label: 'No shows' }]}
              rows={r.closers.map(c => ({ cells: [c.name, c.a, c.b, c.c, pctFmt(c.b ? c.c / c.b : null), c.extra] }))}
            />
          ) : <Empty>No program appointments in this view.</Empty>}
        </BBCard>
      </div>

      {/* Lead list */}
      <BBCard
        title={<Head label="Leads" help="Newest first. IDs only: no customer names or numbers on this page." />}
        titleRight={`${rows.length} of ${r.rows.length}`}
        noPad
      >
        {r.rows.length ? (
          <>
            <BBTable
              compact
              headers={[
                { label: 'Lead', mono: true }, { label: 'Source', align: 'left' }, { label: 'In', align: 'left' }, { label: 'State', align: 'left' },
                { label: 'Region', align: 'left' }, { label: 'Stage', align: 'left' }, { label: 'Setter', align: 'left' }, { label: 'Closer', align: 'left' },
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
      <BBCard title="Sources" noPad>
        <BBTable
          compact
          headers={[{ label: 'Source' }, { label: 'Type', align: 'left' }, { label: 'Contact', align: 'left' }, { label: 'Routing', align: 'left' }]}
          rows={LEAD_SOURCES.map(s => ({ cells: [s.name, s.type === 'lead' ? 'Lead' : 'Appointment', s.contact, <span key="r" style={{ whiteSpace: 'normal' }}>{s.routing}</span>] }))}
        />
      </BBCard>

      <div style={{ fontSize: 12, color: BIGBOARD.inkSubtle }}>Data: {LEAD_DATA_NOTE}</div>
    </div>
  );
}

function SectionLabel({ label, help }: { label: string; help?: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 10, fontSize: 15, fontWeight: 700, letterSpacing: '0.04em', textTransform: 'uppercase', color: BIGBOARD.ink }}>
      {label}
      {help && <BBHelpIcon tooltip={help} />}
    </div>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <div style={{ padding: '18px 16px', fontSize: 13, color: BIGBOARD.inkSubtle }}>{children}</div>;
}

const dateInput: CSSProperties = {
  fontFamily: BIGBOARD.fontMono, fontSize: 13, padding: '5px 8px',
  border: `1px solid ${BIGBOARD.lineHi}`, borderRadius: BIGBOARD.radius, background: BIGBOARD.surface, color: BIGBOARD.ink,
};
const applyBtn: CSSProperties = {
  fontFamily: BIGBOARD.fontSans, fontSize: 13, fontWeight: 700, padding: '6px 13px',
  border: `1px solid ${BIGBOARD.accent}`, borderRadius: BIGBOARD.radius, background: BIGBOARD.accent, color: '#fff', cursor: 'pointer',
};
