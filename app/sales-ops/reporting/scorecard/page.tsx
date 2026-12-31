// /sales-ops/reporting/scorecard -- the internal Scorecard, on real numbers from the
// daily data pull (lib/sales-ops/scorecard-live.ts, built by scripts/load-scorecard.py).
// Corporate terms: Sits (Enzy: Pitches) and Bookings (Enzy: Verified sales).
// Company -> division -> team -> rep, all in the URL so a screenshot or PDF matches it.
// Rep numbers live in Supabase (not the public repo) and show only with the Sales Ops password.

import Link from 'next/link';
import type { ReactNode } from 'react';
import { BBCard, BBTable, BBChip } from '../../../../components/sales-ops/reporting/primitives';
import { Head, Pill, Tile, Empty, grid } from '../../../../components/sales-ops/reporting/page-bits';
import { BIGBOARD } from '../../../../lib/sales-ops/reporting-design';
import { loadScorecard, type Cadence, type ScopeRow } from '../../../../lib/sales-ops/scorecard-live';
import AwaitingData from '../../../../components/sales-ops/reporting/AwaitingData';
import SalesOpsUnlock from '../../../../components/sales-ops/reporting/SalesOpsUnlock';

export const dynamic = 'force-dynamic';

const CADENCES: { key: Cadence; label: string }[] = [
  { key: 'day', label: 'Day' },
  { key: 'week', label: 'Week' },
  { key: 'month', label: 'Month' },
  { key: 'qtr', label: 'Quarter' },
];

type Key = 'overall' | 'knocks' | 'convos' | 'leads' | 'appts' | 'sits' | 'assists' | 'closes' | 'leadToConversion' | 'pullThrough' | 'installs' | 'recruited' | 'solidRecruits' | 'activeReps';
const WAIT = '–';
const n = (v: number | null) => (v == null ? WAIT : v.toLocaleString('en-US'));
// Recruiting numbers carry * : shown so people know they are coming, but not in the score yet.
const star = (v: number | null) => (v == null ? WAIT : `${v.toLocaleString('en-US')}*`);
// Corporate names. `enzy` is the name the field sees in Enzy, shown in the help.
const METRICS: { key: Key; label: string; fmt: (r: ScopeRow) => string; rate?: (r: ScopeRow) => string | undefined; help: string; waiting?: string }[] = [
  { key: 'overall', label: 'Score', fmt: r => `${r.overall}`, help: 'Out of 100. Setters are scored on appointments and assists; closers on sits, bookings, installs and pull-through; Self Gen reps (set their own and close) on appointments, sits, bookings, installs and pull-through, with no assists. Each count is measured against the pace of the top 10% of reps for a period this long, and the score is where that lands against every rep with numbers in the period: 70 means better than 70% of them. A team or division score is the average of its reps who had numbers. Lead to close and recruits are not in it yet.' },
  { key: 'knocks', label: 'Knocks', fmt: r => n(r.knocks), help: 'Doors knocked in Enzy, any status. From the Enzy knock export, which starts Dec 1, so Quarter shows nothing yet.', waiting: 'Enzy export starts Dec 1' },
  { key: 'convos', label: 'Conversations', fmt: r => n(r.convos), rate: r => pct(r.convos, r.knocks, 'of knocks'), help: 'Knocks where someone answered: every status except Not Home, Ignored by Occupants, Tag, Do Not Knock and Other. Enzy: Convos.', waiting: 'Enzy export starts Dec 1' },
  { key: 'leads', label: 'Leads', fmt: r => n(r.leads), help: 'Leads created in Enzy, credited to the setter on the day the lead was made.' },
  { key: 'appts', label: 'Appointments', fmt: r => n(r.appts), rate: r => pct(r.appts, r.leads, 'of leads'), help: 'Appointments set, by a setter or a self-gen rep. Counted on the day the lead was made.' },
  { key: 'sits', label: 'Sits', fmt: r => n(r.sits), rate: r => `${r.apptToPitch}% of appointments`, help: 'Appointments where the closer met the homeowner and presented. Enzy: Pitches. Counted on the day the lead was made, not the sit date.' },
  { key: 'assists', label: 'Assists', fmt: r => n(r.assists), help: 'Bookings where the setter was not the closer, credited to the setter on the signed date. From Merdeka commission splits, so deals with no split have no assist yet. Self-gens have none.' },
  { key: 'closes', label: 'Bookings', fmt: r => n(r.closes), help: 'Signed deals that count for reps, credited to the closer on the signed date. Enzy: Verified sales. Includes EPC and 3rd party deals with no Enzy sit, so it is not a share of sits.' },
  { key: 'leadToConversion', label: 'Lead to close', fmt: r => (r.leadToConversion == null ? WAIT : `${r.leadToConversion}%`), help: 'Share of the leads made in this period that closed, whenever they closed. Needs each deal to carry the lead it came from; only 4% do today, so it is blank and not in the score until the data pull fills that in.', waiting: 'Needs lead ID on deals' },
  { key: 'pullThrough', label: 'Pull-through', fmt: r => `${r.pullThrough}%`, help: 'Share of the bookings signed in this period that have not cancelled.' },
  { key: 'installs', label: 'Installs', fmt: r => n(r.installs), help: 'Deals with an install complete date, credited to the closer on that date.' },
  { key: 'recruited', label: 'Recruits', fmt: r => star(r.recruited), help: '* Not in the score yet. New Enzy accounts on the team in this period. Counted by team, not by recruiter, until recruited-by is filled in, so rep rows show none.', waiting: 'Counted by team' },
  { key: 'solidRecruits', label: 'Solid recruits', fmt: r => star(r.solidRecruits), help: '* Not in the score yet. Recruits in this period who already have at least one assist or booking.', waiting: 'Counted by team' },
  { key: 'activeReps', label: 'Active reps', fmt: r => n(r.activeReps), help: 'Reps active in Enzy. The list also shows deactivated reps who had numbers in this period.' },
];
function pct(a: number | null, b: number | null, of: string) { return a != null && b ? `${Math.round((a / b) * 100)}% ${of}` : undefined; }

interface PageProps {
  searchParams: Promise<{ c?: string; div?: string; team?: string; sort?: string; other?: string }>;
}

export default async function InternalScorecardPage({ searchParams }: PageProps) {
  const p = await searchParams;
  const showOther = p.other === '1';
  const load = await loadScorecard(showOther);
  if (!load.ok) return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16, fontFamily: BIGBOARD.fontSans }}>
      <div style={{ fontSize: 17, fontWeight: 700, letterSpacing: '0.04em', textTransform: 'uppercase', color: BIGBOARD.ink }}>Scorecard</div>
      {load.reason === 'locked' ? (
        <>
          <AwaitingData title="Sales Ops password needed" lines={['Rep numbers are private. Enter the Sales Ops password to see them.']} />
          <div><SalesOpsUnlock unlocked={false} placeholder="Sales Ops password" /></div>
        </>
      ) : (
        <AwaitingData title={load.reason === 'missing' ? 'No data loaded yet' : 'Could not load the numbers'} lines={['The Scorecard reads the daily data pull. Try again in a minute.']} />
      )}
    </div>
  );
  const { periods: PERIODS, note: SCORECARD_NOTE, regions: REGIONS, buildScopeRows, buildCompanyAggregate } = load.card;
  const cadence: Cadence = CADENCES.some(c => c.key === p.c) ? (p.c as Cadence) : 'month';
  const div = p.div && REGIONS.includes(p.div) ? p.div : null;
  const sort: Key = METRICS.some(m => m.key === p.sort) ? (p.sort as Key) : 'overall';

  const companyRows = buildScopeRows(cadence, 'company', null, null);
  const divRows = div ? buildScopeRows(cadence, 'region', div, null) : [];
  const team = div && p.team && divRows.some(r => r.key === p.team) ? p.team : null;
  const repRows = team ? buildScopeRows(cadence, 'team', div, team) : [];

  const level: 'company' | 'division' | 'team' = team ? 'team' : div ? 'division' : 'company';
  const head: ScopeRow | undefined = team ? divRows.find(r => r.key === team) : div ? companyRows.find(r => r.key === div) : buildCompanyAggregate(cadence);
  const rows = [...(team ? repRows : div ? divRows : companyRows)].sort((a, b) => ((b[sort] as number | null) ?? -1) - ((a[sort] as number | null) ?? -1));
  const ranked = [...rows].sort((a, b) => b.overall - a.overall);

  const href = (over: Partial<Record<'c' | 'div' | 'team' | 'sort' | 'other', string | null>>) => {
    const m: Record<string, string | null | undefined> = { c: cadence, div, team, sort, other: showOther ? '1' : null, ...over };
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
  const period = PERIODS[cadence].label;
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
        <span style={{ width: 12 }} />
        <Pill href={href({ other: showOther ? null : '1', div: null, team: null })} active={showOther}>{showOther ? 'Hide Other' : 'Show Other'}</Pill>
        <span style={{ fontSize: 12, color: BIGBOARD.inkSubtle }}>Other = Dealer and reps outside the divisions{showOther ? '' : ', hidden from every total'}</span>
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
            {period}{cadence === 'day' ? '' : `, through ${PERIODS.day.label}`}. {head?.context}. Weeks run Sunday to Saturday.
          </div>
        </div>
        <span style={{ display: 'inline-flex', gap: 10, alignItems: 'center' }}><SalesOpsUnlock unlocked placeholder="Sales Ops password" lockLabel="Lock" /><span title={SCORECARD_NOTE}><BBChip variant="good">Through {PERIODS.day.label}</BBChip></span></span>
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
            {METRICS.slice(1).map(m => <Tile key={m.key} label={m.label} value={m.fmt(head)} sub={m.fmt(head) === WAIT ? m.waiting : m.rate?.(head)} help={m.help} />)}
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
          {SCORECARD_NOTE}. Enzy names: Sits are Pitches, Bookings are Verified sales, Conversations are Convos. Knocks and conversations start Dec 1 (Enzy knock export). * Recruits and solid recruits are counted by team and are not in the score yet.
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
