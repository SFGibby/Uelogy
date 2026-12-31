// /sales-ops/reporting/scorecard -- the internal Scorecard. Same numbers and the
// same 0-100 score as the sales-facing Scorecard (/sales-ops/scorecard, both read
// lib/sales-ops/fake-ops-data.ts), in corporate terms: Sits (Enzy: Pitches) and
// Bookings (Enzy: Verified sales). Company -> division -> team -> rep, all in the
// URL so a screenshot or PDF matches it.

import Link from 'next/link';
import type { ReactNode } from 'react';
import { BBCard, BBTable, BBChip } from '../../../../components/sales-ops/reporting/primitives';
import { Head, Pill, Tile, Empty, grid } from '../../../../components/sales-ops/reporting/page-bits';
import { BIGBOARD } from '../../../../lib/sales-ops/reporting-design';
import AwaitingData from '../../../../components/sales-ops/reporting/AwaitingData';
import { buildScopeRows, buildCompanyAggregate, REGIONS, type Cadence, type ScopeRow } from '../../../../lib/sales-ops/fake-ops-data';

export const dynamic = 'force-dynamic';

// Off until the daily data feed lands: the numbers below are mock (Sam 2026-12-30).
const LIVE = false;

const CADENCES: { key: Cadence; label: string; period: string }[] = [
  { key: 'day', label: 'Day', period: 'Today' },
  { key: 'week', label: 'Week', period: 'This week (Sunday to Saturday)' },
  { key: 'month', label: 'Month', period: 'This month' },
  { key: 'qtr', label: 'Quarter', period: 'This quarter' },
];

type Key = 'overall' | 'knocks' | 'convos' | 'appts' | 'sits' | 'assists' | 'closes' | 'leadToConversion' | 'pullThrough' | 'installs' | 'recruited' | 'solidRecruits' | 'activeReps';
const n = (v: number) => v.toLocaleString('en-US');
// Corporate names. `enzy` is the name the field sees in Enzy, shown in the help.
const METRICS: { key: Key; label: string; fmt: (r: ScopeRow) => string; rate?: (r: ScopeRow) => string; help: string }[] = [
  { key: 'overall', label: 'Score', fmt: r => `${r.overall}`, help: 'Out of 100. The same score reps and leaders see on the sales Scorecard.' },
  { key: 'knocks', label: 'Knocks', fmt: r => n(r.knocks), help: 'Doors logged in Enzy.' },
  { key: 'convos', label: 'Conversations', fmt: r => n(r.convos), rate: r => pct(r.convos, r.knocks, 'of knocks'), help: 'Knocks where the rep spoke with the homeowner. Enzy: Convos.' },
  { key: 'appts', label: 'Appointments', fmt: r => n(r.appts), rate: r => pct(r.appts, r.convos, 'of conversations'), help: 'Appointments set, by a setter or a self-gen rep.' },
  { key: 'sits', label: 'Sits', fmt: r => n(r.sits), rate: r => `${r.apptToPitch}% of appointments`, help: 'Appointments where the closer met the homeowner and presented. Enzy: Pitches.' },
  { key: 'assists', label: 'Assists', fmt: r => n(r.assists), help: 'Bookings where the setter was not the closer, credited to the setter. Self-gens have none, so assists do not compare 1 to 1 with sits.' },
  { key: 'closes', label: 'Bookings', fmt: r => n(r.closes), rate: r => `${r.pitchToSale}% of sits, with assists`, help: 'Signed deals, counted on the signed date. Enzy: Verified sales. Same number.' },
  { key: 'leadToConversion', label: 'Lead to close', fmt: r => `${r.leadToConversion}%`, help: 'Share of leads that became a booking.' },
  { key: 'pullThrough', label: 'Pull-through', fmt: r => `${r.pullThrough}%`, help: 'Installs divided by signed deals.' },
  { key: 'installs', label: 'Installs', fmt: r => n(r.installs), help: 'Deals with an install complete date.' },
  { key: 'recruited', label: 'Recruits', fmt: r => n(r.recruited), help: 'New reps who signed the agreement, credited to who recruited them.' },
  { key: 'solidRecruits', label: 'Solid recruits', fmt: r => n(r.solidRecruits), help: 'Recruits with at least one assist or booking.' },
  { key: 'activeReps', label: 'Active reps', fmt: r => n(r.activeReps), help: 'Reps active in Enzy.' },
];
function pct(a: number, b: number, of: string) { return b ? `${Math.round((a / b) * 100)}% ${of}` : '–'; }

interface PageProps {
  searchParams: Promise<{ c?: string; div?: string; team?: string; sort?: string }>;
}

export default async function InternalScorecardPage({ searchParams }: PageProps) {
  const p = await searchParams;
  if (!LIVE) return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16, fontFamily: BIGBOARD.fontSans }}>
      <div style={{ fontSize: 17, fontWeight: 700, letterSpacing: '0.04em', textTransform: 'uppercase', color: BIGBOARD.ink }}>Scorecard</div>
      <AwaitingData
        title="Waiting on the daily data feed"
        lines={[
          'This page turns on when the daily sales data feed starts. Until then it shows nothing rather than estimates.',
          'It will show the 0-100 score plus knocks, conversations, appointments, sits, assists, bookings, lead to close, pull-through, installs, recruits, solid recruits and active reps, by division, team and rep.',
        ]}
      />
    </div>
  );
  const cadence: Cadence = CADENCES.some(c => c.key === p.c) ? (p.c as Cadence) : 'month';
  const div = p.div && REGIONS.includes(p.div) ? p.div : null;
  const sort: Key = METRICS.some(m => m.key === p.sort) ? (p.sort as Key) : 'overall';

  const companyRows = buildScopeRows(cadence, 'company', null, null);
  const divRows = div ? buildScopeRows(cadence, 'region', div, null) : [];
  const team = div && p.team && divRows.some(r => r.key === p.team) ? p.team : null;
  const repRows = team ? buildScopeRows(cadence, 'team', div, team) : [];

  const level: 'company' | 'division' | 'team' = team ? 'team' : div ? 'division' : 'company';
  const head: ScopeRow | undefined = team ? divRows.find(r => r.key === team) : div ? companyRows.find(r => r.key === div) : buildCompanyAggregate(cadence);
  const rows = [...(team ? repRows : div ? divRows : companyRows)].sort((a, b) => (b[sort] as number) - (a[sort] as number));
  const ranked = [...rows].sort((a, b) => b.overall - a.overall);

  const href = (over: Partial<Record<'c' | 'div' | 'team' | 'sort', string | null>>) => {
    const m: Record<string, string | null | undefined> = { c: cadence, div, team, sort, ...over };
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(m)) {
      if (!v || (k === 'c' && v === 'month') || (k === 'sort' && v === 'overall')) continue;
      q.set(k, v);
    }
    const s = q.toString();
    return `/sales-ops/reporting/scorecard${s ? `?${s}` : ''}`;
  };
  const rowLink = (r: ScopeRow) => level === 'company' ? href({ div: r.key, team: null }) : level === 'division' ? href({ team: r.key }) : null;
  const unit = level === 'company' ? 'Division' : level === 'division' ? 'Team' : 'Rep';
  const period = CADENCES.find(c => c.key === cadence)!.period;
  const scoreTone = (v: number) => (v >= 85 ? BIGBOARD.good : v >= 70 ? BIGBOARD.warn : BIGBOARD.bad);
  const trend = head?.overallTrend ?? [];
  const delta = trend.length > 1 ? trend[trend.length - 1] - trend[trend.length - 2] : null;

  const link = (to: string, children: ReactNode) => (
    <Link href={to} scroll={false} style={{ color: BIGBOARD.accent, textDecoration: 'none', fontWeight: 600 }}>{children}</Link>
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24, fontFamily: BIGBOARD.fontSans }}>
      {/* Period */}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
        {CADENCES.map(c => <Pill key={c.key} href={href({ c: c.key })} active={c.key === cadence}>{c.label}</Pill>)}
      </div>

      {/* Title + breadcrumb */}
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontSize: 13, color: BIGBOARD.inkSubtle, marginBottom: 4, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {level === 'company' ? <span>Company</span> : link(href({ div: null, team: null }), 'Company')}
            {div && <><span>/</span>{level === 'division' ? <span>{div}</span> : link(href({ team: null }), div)}</>}
            {team && <><span>/</span><span>{team}</span></>}
          </div>
          <div style={{ fontSize: 17, fontWeight: 700, letterSpacing: '0.04em', textTransform: 'uppercase', color: BIGBOARD.ink }}>
            Scorecard{level !== 'company' ? `: ${team ?? div}` : ''}
          </div>
          <div style={{ fontSize: 13, color: BIGBOARD.inkSubtle, marginTop: 4 }}>
            {period}. {head?.context}. Weeks run Sunday to Saturday.
          </div>
        </div>
        <BBChip variant="warn">Mock data</BBChip>
      </div>

      {head ? (<>
        {/* Score + funnel */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
          <div style={{ flex: '1 1 260px', background: BIGBOARD.surface, border: `1px solid ${BIGBOARD.lineHi}`, borderTop: `4px solid ${scoreTone(head.overall)}`, borderRadius: BIGBOARD.radiusCard, padding: '14px 18px', display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: BIGBOARD.inkBody, letterSpacing: '0.03em', textTransform: 'uppercase' }}><Head label="Score" help={METRICS[0].help} /></span>
            <span style={{ fontFamily: BIGBOARD.fontMono, fontSize: 52, fontWeight: 700, color: BIGBOARD.ink, lineHeight: 1 }}>
              {head.overall}<span style={{ fontSize: 18, color: BIGBOARD.inkSubtle }}> / 100</span>
            </span>
            {delta !== null && (
              <span style={{ fontSize: 12, color: delta >= 0 ? BIGBOARD.good : BIGBOARD.bad, fontWeight: 700 }}>
                {delta > 0 ? `Up ${delta}` : delta < 0 ? `Down ${-delta}` : 'Flat'} <span style={{ color: BIGBOARD.inkSubtle, fontWeight: 400 }}>from last {cadence === 'qtr' ? 'quarter' : cadence}</span>
              </span>
            )}
            {trend.length > 1 && <Spark trend={trend} />}
          </div>
          <div style={{ ...grid(150), flex: '3 1 560px', minWidth: 0 }}>
            {METRICS.slice(1).map(m => <Tile key={m.key} label={m.label} value={m.fmt(head)} sub={m.rate?.(head)} help={m.help} />)}
          </div>
        </div>

        {/* Leaderboard */}
        <BBCard
          title={<Head label={`By ${unit.toLowerCase()}`} help={level === 'team' ? 'Every rep on the team. Click a column name to sort by it.' : `Click a ${unit.toLowerCase()} to open it. Click a column name to sort by it.`} />}
          titleRight={<span style={{ fontSize: 12, color: BIGBOARD.inkSubtle }}>{rows.length} {rows.length === 1 ? unit.toLowerCase() : `${unit.toLowerCase()}s`}</span>}
          noPad
        >
          {rows.length ? (
            <BBTable
              compact
              headers={[
                { label: 'Rank' },
                { label: unit, align: 'left' },
                ...METRICS.map(m => ({
                  label: <Link href={href({ sort: m.key })} scroll={false} title={m.help} style={{ color: m.key === sort ? BIGBOARD.accent : 'inherit', textDecoration: m.key === sort ? 'underline' : 'none', textUnderlineOffset: 3 }}>{m.label}</Link>,
                })),
              ]}
              rows={rows.map(r => {
                const to = rowLink(r);
                return {
                  cells: [
                    <span key="r" style={{ color: BIGBOARD.inkSubtle }}>{ranked.indexOf(r) + 1}</span>,
                    <span key="n" style={{ display: 'inline-flex', flexDirection: 'column', lineHeight: 1.25 }}>
                      {to ? link(to, r.label) : <span style={{ fontWeight: 600 }}>{r.label}</span>}
                      <span style={{ fontSize: 11, color: BIGBOARD.inkSubtle }}>{r.context}</span>
                    </span>,
                    <span key="s" style={{ fontWeight: 700, color: scoreTone(r.overall) }}>{r.overall}</span>,
                    ...METRICS.slice(1).map(m => m.fmt(r)),
                  ],
                };
              })}
            />
          ) : <Empty>Nobody in this view.</Empty>}
        </BBCard>

        <div style={{ fontSize: 12, color: BIGBOARD.inkSubtle }}>
          Same numbers and score as the sales Scorecard. Enzy names: Sits are Pitches, Bookings are Verified sales, Conversations are Convos.
        </div>
      </>) : <Empty>Nothing to show for this view.</Empty>}
    </div>
  );
}

function Spark({ trend }: { trend: number[] }) {
  const W = 180, H = 30, P = 3;
  const lo = Math.min(...trend), hi = Math.max(...trend), span = Math.max(1, hi - lo);
  const pts = trend.map((v, i) => `${P + (i * (W - P * 2)) / (trend.length - 1)},${H - P - ((v - lo) / span) * (H - P * 2)}`).join(' ');
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Score over the last ${trend.length} periods: ${trend.join(', ')}`}>
      <polyline points={pts} fill="none" stroke={BIGBOARD.accent} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}
