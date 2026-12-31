'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useSearchParams } from 'next/navigation';
// Real numbers: the snapshot comes from the server (Supabase, Sales Ops password) as `raw`.
import { makeScorecard, OTHER, type Cadence, type Scope, type ScopeRow, type ScorecardRaw } from '../../lib/sales-ops/scorecard-build';
import { divisionOfTeam, findRep } from '../../lib/sales-ops/roster';

// Gibson design tokens -- single source of truth in reporting-design.ts.
// Aliased here so the component body keeps its existing names.
import { GIBSON } from '../../lib/sales-ops/reporting-design';
import { useIsNarrow } from './useBreakpoint';
const SANS = GIBSON.fontSans;
const DISPLAY = GIBSON.fontDisplay;
const MONO = GIBSON.fontMono;
const INK = GIBSON.ink;
const SURFACE = GIBSON.surface;
const SURFACE_HI = GIBSON.surfaceHi;
const LINE = GIBSON.line;
const LINE_HI = GIBSON.lineHi;
const TEXT = GIBSON.text;
const SUBTLE = GIBSON.subtle;
const MUTED = GIBSON.muted;
const SUN = GIBSON.sun;
const GOOD = GIBSON.good;
const WATCH = GIBSON.watch;
const BEHIND = GIBSON.behind;

const CADENCES: { key: Cadence; label: string }[] = [
  { key: 'day', label: 'Day' },
  { key: 'week', label: 'Week' },
  { key: 'month', label: 'Month' },
  { key: 'qtr', label: 'Quarter' },
];

type BucketKey = 'overall' | 'knocks' | 'convos' | 'appts' | 'sits' | 'assists' | 'closes' | 'leadToConversion' | 'pullThrough' | 'installs' | 'recruited' | 'solidRecruits' | 'activeReps';

// `rate` is a small conversion line shown under the count (not its own metric).
const num = (v: number | null) => (v == null ? '–' : v.toLocaleString());
// Recruiting numbers carry * : shown so reps know they are coming, but not in the score yet.
const Ast = () => <sup style={{ fontSize: '0.4em', marginLeft: 2, opacity: 0.7 }}>*</sup>;
const star = (v: number | null): ReactNode => (v == null ? '–' : <>{v.toLocaleString()}<Ast /></>);
const val = (r: ScopeRow, k: BucketKey) => ((r[k as keyof ScopeRow] as number | null) ?? -1);

const BUCKETS: { key: BucketKey; label: string; format: (r: ScopeRow) => ReactNode; rate?: (r: Pick<ScopeRow, 'apptToPitch' | 'pitchToSale'>) => string }[] = [
  { key: 'overall',          label: 'Overall',     format: r => `${r.overall}` },
  { key: 'knocks',           label: 'Knocks',      format: r => num(r.knocks) },
  { key: 'convos',           label: 'Convos',      format: r => num(r.convos) },
  { key: 'appts',            label: 'Appointments', format: r => r.appts.toLocaleString() },
  { key: 'sits',             label: 'Pitches',     format: r => r.sits.toLocaleString(), rate: r => `${r.apptToPitch}% of appointments` },
  { key: 'assists',          label: 'Assists',     format: r => r.assists.toLocaleString() },
  { key: 'closes',           label: 'Verified sales', format: r => r.closes.toLocaleString() },
  { key: 'leadToConversion', label: 'L\u2192C',    format: r => (r.leadToConversion == null ? '–' : `${r.leadToConversion}%`) },
  { key: 'pullThrough',      label: 'Pull-thru',   format: r => `${r.pullThrough}%` },
  { key: 'installs',         label: 'Installs',    format: r => r.installs.toLocaleString() },
  { key: 'recruited',        label: 'Recruits',    format: r => star(r.recruited) },
  { key: 'solidRecruits',    label: 'Solid recruits', format: r => star(r.solidRecruits) },
  { key: 'activeReps',       label: 'Active reps', format: r => `${r.activeReps}` },
];

export default function HubGibson({ raw }: { raw: ScorecardRaw }) {
  const params = useSearchParams();
  // Other (Dealer + reps outside the divisions) is hidden unless turned on.
  const [showOther, setShowOther] = useState(false);
  const card = useMemo(() => makeScorecard(raw, showOther), [raw, showOther]);
  function toggleOther() {
    const next = !showOther;
    setShowOther(next);
    if (!next && region === OTHER) { setScope('company'); setRegion(null); setTeam(null); }
  }
  const { regions: REGIONS, teamsByRegion: TEAMS_BY_REGION, buildScopeRows, buildCompanyAggregate, periods } = card;

  const narrow = useIsNarrow();
  const SIDE = narrow ? 18 : 32;
  const [scope, setScope] = useState<Scope>('company');
  const [region, setRegion] = useState<string | null>(null);
  const [team, setTeam] = useState<string | null>(null);
  const [cadence, setCadence] = useState<Cadence>('month');
  const [metric, setMetric] = useState<BucketKey>('overall');
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState<string | null>(null);
  const [repOpen, setRepOpen] = useState<string | null>(null);

  useEffect(() => {
    // Prefer URL params, then localStorage, else default to company view.
    // ?rep= (from search) opens that rep's team with their account view open;
    // ?team= opens a team; ?region= opens a division.
    const qRep = params.get('rep');
    const qRegion = params.get('region');
    const qTeam = params.get('team');
    const qQuery = params.get('q') ?? '';
    const stored = (typeof window !== 'undefined' && (localStorage.getItem('sales_ops_scope') as Scope | null)) ?? null;
    const storedRegion = typeof window !== 'undefined' ? localStorage.getItem('sales_ops_region') : null;
    const storedTeam = typeof window !== 'undefined' ? localStorage.getItem('sales_ops_team') : null;
    const who = qRep ? findRep(qRep) : null;
    if (qRep) {
      if (who?.team) { setScope('team'); setRegion(who.division); setTeam(who.team); }
      else { setScope('rep'); setRegion(who?.division ?? null); setTeam(null); }
      setQuery(qRep);
      setRepOpen(qRep);
    }
    else if (qTeam) { setScope('team'); setRegion(qRegion ?? divisionOfTeam(qTeam)); setTeam(qTeam); }
    else if (qRegion) { setScope('region'); setRegion(qRegion); setTeam(null); }
    else if (stored) {
      setScope(stored);
      setRegion(storedRegion);
      setTeam(storedTeam);
    }
    if (qQuery) setQuery(qQuery);
  }, [params]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    localStorage.setItem('sales_ops_scope', scope);
    if (region) localStorage.setItem('sales_ops_region', region); else localStorage.removeItem('sales_ops_region');
    if (team) localStorage.setItem('sales_ops_team', team); else localStorage.removeItem('sales_ops_team');
  }, [scope, region, team]);

  const rows = useMemo(() => {
    const list = buildScopeRows(cadence, scope, region, team);
    const q = query.trim().toLowerCase();
    const filtered = q
      ? list.filter(r => r.label.toLowerCase().includes(q) || r.context.toLowerCase().includes(q))
      : list;
    return [...filtered].sort((a, b) => val(b, metric) - val(a, metric));
  }, [buildScopeRows, scope, region, team, cadence, query, metric]);

  const companyAgg = useMemo(() => buildCompanyAggregate(cadence), [buildCompanyAggregate, cadence]);

  const activeBucket = BUCKETS.find(b => b.key === metric)!;
  const scopeLabel = scope === 'company'
    ? 'Company'
    : scope === 'region'
      ? (region ?? '').toUpperCase()
      : scope === 'team'
        ? (team ?? '').toUpperCase()
        : team ? `${team.toUpperCase()} REPS` : region ? `${region.toUpperCase()} REPS` : 'All reps';
  // Conversion rates for the header line, from this view's totals.
  const scopeRates = (() => {
    const src = scope === 'company' ? [companyAgg] : rows;
    const t = (k: 'sits' | 'appts' | 'closes' | 'assists') => src.reduce((s, r) => s + ((r as ScopeRow)[k] as number), 0);
    const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0);
    return { apptToPitch: pct(t('sits'), t('appts')), pitchToSale: pct(t('closes') + t('assists'), t('sits')) };
  })();
  const headerAvg = scope === 'company'
    ? (companyAgg[metric as keyof ScopeRow] as number | null) ?? 0
    : (rows.length > 0 ? Math.round(rows.reduce((s, r) => s + Math.max(0, val(r, metric)), 0) / rows.length) : 0);
  // Sparkline only follows the overall score (trend data is derived from
  // overall, not synthesized per-metric). Falls back to undefined so the
  // sparkline hides on other metrics.
  const headerTrend: number[] | undefined = (() => {
    if (metric !== 'overall') return undefined;
    if (scope === 'company') return companyAgg.overallTrend;
    if (rows.length === 0) return undefined;
    const len = rows[0].overallTrend?.length ?? 0;
    if (len === 0) return undefined;
    return Array.from({ length: len }, (_, i) =>
      Math.round(rows.reduce((s, r) => s + (r.overallTrend?.[i] ?? r.overall), 0) / rows.length),
    );
  })();

  function drillRow(r: ScopeRow) {
    if (r.kind === 'region' && r.region) { setScope('region'); setRegion(r.region); setTeam(null); setExpanded(null); setQuery(''); return; }
    if (r.kind === 'team' && r.region && r.team) { setScope('team'); setRegion(r.region); setTeam(r.team); setExpanded(null); setQuery(''); return; }
    // Rep body click — open the account drilldown modal.
    setRepOpen(r.label);
  }

  function toggleRow(key: string) {
    setExpanded(prev => prev === key ? null : key);
  }

  function openRep(repName: string) {
    setRepOpen(repName);
  }

  return (
    <div style={{ background: INK, color: TEXT, fontFamily: SANS, minHeight: 'calc(100vh - 55px)' }}>
      <section style={{ padding: `${narrow ? 36 : 56}px ${SIDE}px ${narrow ? 24 : 32}px`, borderBottom: `1px solid ${LINE}`, position: 'relative', overflow: 'hidden' }}>
        <GlowOverlay />
        <div style={{ position: 'relative', display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 32, flexWrap: 'wrap' }}>
          <div style={{ maxWidth: 760 }}>
            <h1
              style={{
                margin: 0,
                fontFamily: DISPLAY,
                fontSize: 'clamp(44px, 7vw, 88px)',
                lineHeight: 0.92,
                letterSpacing: '-0.02em',
                textTransform: 'uppercase',
                color: TEXT,
              }}
            >
              {scopeLabel}
            </h1>
            <div style={{ marginTop: 14, fontFamily: MONO, fontSize: 11, letterSpacing: '0.24em', color: SUN, textTransform: 'uppercase' }}>
              {activeBucket.label} &middot; {periods[cadence].label}{cadence === 'day' ? '' : `, through ${periods.day.label}`}
            </div>
          </div>
          <HeroScore avg={headerAvg} metric={activeBucket.label} trend={headerTrend} star={metric === 'recruited' || metric === 'solidRecruits'} sub={metric === 'recruited' || metric === 'solidRecruits' ? '* Not in the score yet' : activeBucket.rate?.(scopeRates)} />
        </div>
      </section>

      {/* One unified toolbar row: breadcrumb (left) + scope picker + cadence
          (right-aligned). Was three stacked sections eating ~140px of vertical
          space; now a single strip that still wraps gracefully on narrow screens. */}
      <section
        style={{
          padding: `14px ${SIDE}px`,
          borderBottom: `1px solid ${LINE}`,
          display: 'flex',
          alignItems: 'center',
          gap: '12px 22px',
          flexWrap: 'wrap',
        }}
      >
        <ScopeBreadcrumb
          scope={scope}
          region={region}
          team={team}
          onCompany={() => { setScope('company'); setRegion(null); setTeam(null); setExpanded(null); setQuery(''); }}
          onRegion={() => { setScope('region'); setTeam(null); setExpanded(null); setQuery(''); }}
        />
        <div style={{ flex: 1, minWidth: 0 }} />
        <ScopePicker
          regions={REGIONS}
          teamsByRegion={TEAMS_BY_REGION}
          scope={scope}
          region={region}
          team={team}
          onScope={(s) => {
            setScope(s);
            setExpanded(null);
            if (s === 'company') { setRegion(null); setTeam(null); }
            if (s === 'region' && !region) setRegion(REGIONS[0]);
            if (s === 'team') {
              if (!region) setRegion(REGIONS[0]);
              const r = region ?? REGIONS[0];
              if (!team) setTeam(TEAMS_BY_REGION[r]?.[0] ?? null);
            }
          }}
          onRegion={(r) => { setRegion(r); setTeam(null); if (scope === 'team') setTeam(TEAMS_BY_REGION[r]?.[0] ?? null); setExpanded(null); }}
          onTeam={(t) => { setTeam(t); setExpanded(null); }}
          onClearRegion={() => { setRegion(null); setTeam(null); setExpanded(null); }}
          onClearTeam={() => { setTeam(null); setExpanded(null); }}
        />
        <CadenceToggle cadence={cadence} setCadence={setCadence} />
        <button
          onClick={toggleOther}
          aria-pressed={showOther}
          title="Other = Dealer and reps outside the divisions. Hidden from every total unless shown."
          style={{
            padding: '9px 16px', borderRadius: 999, cursor: 'pointer',
            background: showOther ? SUN : 'transparent', color: showOther ? INK : SUBTLE,
            border: `1px solid ${showOther ? SUN : LINE_HI}`,
            fontFamily: MONO, fontSize: 11, letterSpacing: '0.2em', textTransform: 'uppercase',
          }}
        >
          {showOther ? 'Hide Other' : 'Show Other'}
        </button>
      </section>

      <section style={{ padding: `22px ${SIDE}px 8px` }}>
        <MetricChips metric={metric} setMetric={setMetric} />
      </section>

      <section style={{ padding: `18px ${SIDE}px 10px`, display: 'flex', alignItems: 'center', gap: 12 }}>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={`Search ${scope === 'team' || scope === 'rep' ? 'reps' : scope === 'region' ? 'teams' : 'divisions'}`}
          style={{
            flex: 1,
            maxWidth: 360,
            padding: '12px 14px',
            background: SURFACE,
            color: TEXT,
            border: `1px solid ${LINE_HI}`,
            borderRadius: 999,
            outline: 'none',
            fontFamily: SANS,
            fontSize: 14,
          }}
        />
        {query && (
          <button onClick={() => setQuery('')} style={clearBtn}>Clear</button>
        )}
        <div style={{ marginLeft: 'auto', fontFamily: MONO, fontSize: 11, color: MUTED, letterSpacing: '0.14em', textTransform: 'uppercase' }}>
          {rows.length} {rowNoun(scope, rows.length)}
        </div>
      </section>

      <section style={{ padding: `14px ${SIDE}px 64px` }}>
        {rows.length === 0 ? (
          <div style={{ padding: 60, textAlign: 'center', color: MUTED, fontSize: 14 }}>Nothing matches.</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {rows.map((r, i) => (
              <ScopeRowTile
                key={r.key}
                rank={i + 1}
                row={r}
                metric={metric}
                expanded={expanded === r.key}
                onBody={() => drillRow(r)}
                onToggle={() => toggleRow(r.key)}
                onRepOpen={openRep}
              />
            ))}
          </div>
        )}
      </section>

      <div style={{ padding: `0 ${SIDE}px 48px`, fontFamily: MONO, fontSize: 11, color: MUTED, letterSpacing: '0.06em', lineHeight: 1.6 }}>
        {card.note}. Knocks and convos start Dec 1. * Recruits and solid recruits are counted by team and are not in the score yet.
      </div>

      {repOpen && (
        <RepDrilldown
          repName={repOpen}
          row={buildScopeRows(cadence, 'rep', null, null).find(r => r.label === repOpen)}
          period={periods[cadence].label}
          onClose={() => setRepOpen(null)}
        />
      )}
    </div>
  );
}

function rowNoun(scope: Scope, n: number): string {
  if (scope === 'company') return n === 1 ? 'division' : 'divisions';
  if (scope === 'region') return n === 1 ? 'team' : 'teams';
  return n === 1 ? 'rep' : 'reps';
}

function GlowOverlay() {
  return (
    <div
      aria-hidden
      style={{
        position: 'absolute',
        inset: 0,
        pointerEvents: 'none',
        background:
          'radial-gradient(ellipse 60% 50% at 85% 20%, rgba(250,214,70,0.18), transparent 70%),' +
          'radial-gradient(ellipse 50% 60% at 0% 100%, rgba(250,109,29,0.08), transparent 70%)',
      }}
    />
  );
}

function HeroScore({ avg, metric, trend, sub, star }: { avg: number; metric: string; trend?: number[]; sub?: string; star?: boolean }) {
  return (
    <div style={{ position: 'relative', textAlign: 'right', minWidth: 240 }}>
      <div style={{ fontFamily: MONO, fontSize: 10, letterSpacing: '0.3em', color: MUTED, textTransform: 'uppercase', marginBottom: 10 }}>
        Avg {metric}
      </div>
      <div style={{ fontFamily: DISPLAY, fontSize: 'clamp(84px, 10vw, 160px)', lineHeight: 0.88, letterSpacing: '-0.04em', color: SUN }}>
        {Number.isFinite(avg) ? avg : 0}{star ? <Ast /> : null}
      </div>
      {sub && <div style={{ fontFamily: MONO, fontSize: 12, letterSpacing: '0.08em', color: SUBTLE, marginTop: 10 }}>{sub}</div>}
      {trend && trend.length > 1 && <HeroSparkline trend={trend} />}
    </div>
  );
}

// Thin SVG sparkline underneath the hero number. Shows the last N scoring
// periods for the current scope + metric so the number has context.
function HeroSparkline({ trend }: { trend: number[] }) {
  const W = 220;
  const H = 36;
  const PAD = 4;
  const lo = Math.min(...trend);
  const hi = Math.max(...trend);
  const span = Math.max(1, hi - lo);
  const stepX = (W - PAD * 2) / (trend.length - 1);
  const Y = (v: number) => H - PAD - ((v - lo) / span) * (H - PAD * 2);
  const X = (i: number) => PAD + i * stepX;
  const pts = trend.map((v, i) => `${X(i)},${Y(v)}`).join(' ');
  const last = trend[trend.length - 1];
  const prev = trend[trend.length - 2];
  const direction = last - prev;
  const lineColor = direction >= 0 ? GOOD : BEHIND;
  return (
    <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 8 }}>
      <span style={{ fontFamily: MONO, fontSize: 10, letterSpacing: '0.18em', color: MUTED, textTransform: 'uppercase' }}>
        Last {trend.length}
      </span>
      <svg width={W} height={H} aria-label="Score trend" style={{ display: 'block' }}>
        <polyline points={pts} fill="none" stroke={lineColor} strokeWidth={1.75} strokeLinejoin="round" strokeLinecap="round" opacity={0.85} />
        <circle cx={X(trend.length - 1)} cy={Y(last)} r={2.5} fill={lineColor} />
      </svg>
    </div>
  );
}

function ScopeBreadcrumb({
  scope, region, team, onCompany, onRegion,
}: { scope: Scope; region: string | null; team: string | null; onCompany: () => void; onRegion: () => void }) {
  const items: Array<{ label: string; active: boolean; onClick?: () => void }> = [
    { label: 'Company', active: scope === 'company', onClick: scope === 'company' ? undefined : onCompany },
  ];
  if (region) items.push({ label: region, active: scope === 'region', onClick: scope === 'region' ? undefined : onRegion });
  if (team && scope === 'team') items.push({ label: team, active: true });

  return (
    <nav style={{ fontFamily: MONO, fontSize: 11, letterSpacing: '0.22em', textTransform: 'uppercase' }}>
      {items.map((it, i) => (
        <span key={it.label}>
          <button
            onClick={it.onClick}
            disabled={!it.onClick}
            style={{
              background: 'transparent', border: 0, padding: 0,
              color: it.active ? SUN : SUBTLE,
              fontFamily: 'inherit', fontSize: 'inherit', letterSpacing: 'inherit', textTransform: 'inherit',
              cursor: it.onClick ? 'pointer' : 'default',
            }}
          >
            {it.label}
          </button>
          {i < items.length - 1 && <span style={{ color: MUTED, margin: '0 10px' }}>{'\u203A'}</span>}
        </span>
      ))}
    </nav>
  );
}

function ScopePicker({
  regions: REGIONS, teamsByRegion: TEAMS_BY_REGION, scope, region, team, onScope, onRegion, onTeam, onClearRegion, onClearTeam,
}: {
  regions: string[]; teamsByRegion: Record<string, string[]>;
  scope: Scope; region: string | null; team: string | null;
  onScope: (s: Scope) => void;
  onRegion: (r: string) => void;
  onTeam: (t: string) => void;
  onClearRegion: () => void;
  onClearTeam: () => void;
}) {
  const regionTeams = region ? TEAMS_BY_REGION[region] ?? [] : [];
  // Region / team dropdowns: required for 'region' and 'team' scopes,
  // optional (both nullable) for the new 'rep' scope so a user can view
  // every rep company-wide or narrow to one slice.
  const showRegionSelect = scope === 'region' || scope === 'team' || scope === 'rep';
  const showTeamSelect = (scope === 'team' && !!region) || (scope === 'rep' && !!region);
  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
      <div style={{ display: 'inline-flex', background: SURFACE, border: `1px solid ${LINE_HI}`, borderRadius: 999, overflow: 'hidden', flexShrink: 0 }}>
        {(['company', 'region', 'team', 'rep'] as Scope[]).map(s => (
          <button
            key={s}
            onClick={() => onScope(s)}
            style={{
              padding: '9px 18px',
              background: s === scope ? SUN : 'transparent',
              color: s === scope ? INK : SUBTLE,
              border: 0,
              cursor: 'pointer',
              fontFamily: MONO,
              fontSize: 11,
              letterSpacing: '0.2em',
              textTransform: 'uppercase',
            }}
          >
            {s === 'company' ? 'Company' : s === 'region' ? 'Division' : s === 'team' ? 'Team' : 'Rep'}
          </button>
        ))}
      </div>
      {showRegionSelect && (
        <select
          value={region ?? ''}
          onChange={(e) => {
            if (e.target.value === '') onClearRegion();
            else onRegion(e.target.value);
          }}
          style={pillSelect}
          aria-label="Division"
        >
          {scope === 'rep' && <option value="" style={{ background: SURFACE }}>All divisions</option>}
          {REGIONS.map(r => <option key={r} value={r} style={{ background: SURFACE }}>{r}</option>)}
        </select>
      )}
      {showTeamSelect && (
        <select
          value={team ?? ''}
          onChange={(e) => {
            if (e.target.value === '') onClearTeam();
            else onTeam(e.target.value);
          }}
          style={pillSelect}
          aria-label="Team"
        >
          {scope === 'rep' && <option value="" style={{ background: SURFACE }}>All teams</option>}
          {regionTeams.map(t => <option key={t} value={t} style={{ background: SURFACE }}>{t}</option>)}
        </select>
      )}
      {scope === 'team' && (
        <span style={{ fontFamily: MONO, fontSize: 10, color: MUTED, letterSpacing: '0.18em', textTransform: 'uppercase' }}>
          Teams from Enzy
        </span>
      )}
    </div>
  );
}

function CadenceToggle({ cadence, setCadence }: { cadence: Cadence; setCadence: (c: Cadence) => void }) {
  return (
    <div style={{ display: 'inline-flex', background: SURFACE, border: `1px solid ${LINE_HI}`, borderRadius: 999, overflow: 'hidden' }}>
      {CADENCES.map(c => {
        const active = c.key === cadence;
        return (
          <button
            key={c.key}
            onClick={() => setCadence(c.key)}
            style={{
              padding: '9px 18px',
              fontFamily: MONO,
              fontSize: 11,
              letterSpacing: '0.2em',
              textTransform: 'uppercase',
              background: active ? SUN : 'transparent',
              color: active ? INK : SUBTLE,
              border: 0,
              cursor: 'pointer',
            }}
          >
            {c.label}
          </button>
        );
      })}
    </div>
  );
}

function MetricChips({ metric, setMetric }: { metric: BucketKey; setMetric: (m: BucketKey) => void }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
      {BUCKETS.map(b => {
        const active = b.key === metric;
        return (
          <button
            key={b.key}
            onClick={() => setMetric(b.key)}
            style={{
              padding: '10px 20px',
              background: active ? SUN : 'transparent',
              color: active ? INK : TEXT,
              border: `1px solid ${active ? SUN : LINE_HI}`,
              borderRadius: 999,
              fontFamily: MONO,
              fontSize: 11,
              fontWeight: 700,
              letterSpacing: '0.18em',
              textTransform: 'uppercase',
              cursor: 'pointer',
            }}
          >
            {b.label}
          </button>
        );
      })}
    </div>
  );
}

function ScopeRowTile({
  rank, row, metric, expanded, onBody, onToggle, onRepOpen,
}: {
  rank: number; row: ScopeRow; metric: BucketKey; expanded: boolean;
  onBody: () => void;
  onToggle: () => void;
  onRepOpen: (name: string) => void;
}) {
  const bucket = BUCKETS.find(b => b.key === metric)!;
  const value = bucket.format(row);
  const scoreColor = row.overall >= 67 ? GOOD : row.overall >= 34 ? WATCH : BEHIND; // score is a rank: thirds
  const isRep = row.kind === 'rep';
  const bodyActionLabel = isRep ? 'Open account view' : row.kind === 'region' ? 'Open division · see teams' : 'Open team · see reps';

  return (
    <div style={{ background: SURFACE, border: `1px solid ${LINE}`, borderRadius: 12, overflow: 'hidden' }}>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '72px 1fr auto 44px',
          gap: 18,
          alignItems: 'center',
          padding: '18px 24px',
          color: TEXT,
          fontFamily: SANS,
        }}
      >
        <span style={{ fontFamily: DISPLAY, fontSize: 28, color: rank <= 3 ? SUN : MUTED, letterSpacing: '-0.02em' }}>
          {String(rank).padStart(2, '0')}
        </span>
        <button
          onClick={onBody}
          style={{
            background: 'transparent', border: 0, padding: 0, textAlign: 'left',
            color: TEXT, fontFamily: SANS, cursor: 'pointer',
          }}
        >
          <div style={{ fontFamily: DISPLAY, fontSize: 20, color: TEXT, letterSpacing: '-0.01em', textTransform: 'uppercase' }}>
            {row.label}
          </div>
          <div style={{ fontFamily: MONO, fontSize: 11, color: MUTED, marginTop: 4, letterSpacing: '0.14em', textTransform: 'uppercase' }}>
            {row.context}
          </div>
        </button>
        <span style={{ textAlign: 'right' }}>
          <span style={{ display: 'block', fontFamily: DISPLAY, fontSize: 44, color: metric === 'overall' ? scoreColor : SUN, letterSpacing: '-0.03em', lineHeight: 1 }}>
            {value}
          </span>
          {bucket.rate && (
            <span style={{ display: 'block', fontFamily: MONO, fontSize: 11, color: SUBTLE, letterSpacing: '0.06em', marginTop: 6 }}>{bucket.rate(row)}</span>
          )}
        </span>
        <button
          onClick={onToggle}
          aria-expanded={expanded}
          aria-label={expanded ? 'Hide scorecard' : 'Show scorecard'}
          style={{
            width: 44, height: 44, borderRadius: 999,
            background: expanded ? 'rgba(250,214,70,0.12)' : 'transparent',
            border: `1px solid ${expanded ? SUN : LINE_HI}`,
            color: expanded ? SUN : SUBTLE,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            cursor: 'pointer',
          }}
        >
          <svg
            width="14" height="14" viewBox="0 0 24 24" fill="none"
            stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
            style={{ transform: expanded ? 'rotate(90deg)' : 'none', transition: 'transform 160ms ease' }}
            aria-hidden
          >
            <polyline points="9 6 15 12 9 18" />
          </svg>
        </button>
      </div>

      {expanded && (
        <div style={{ padding: '22px 24px 26px', borderTop: `1px solid ${LINE}`, background: SURFACE_HI }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 18 }}>
            {BUCKETS.filter(b => b.key !== 'overall').map(b => {
              const clickable = isRep;
              return (
                <button
                  key={b.key}
                  onClick={clickable ? () => onRepOpen(row.label) : onBody}
                  style={{
                    background: 'transparent', border: 0, padding: '2px 0 4px',
                    cursor: 'pointer',
                    color: TEXT, textAlign: 'left', fontFamily: SANS,
                    borderRadius: 6,
                    transition: 'background 140ms ease',
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = 'rgba(250,214,70,0.05)')}
                  onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                >
                  <div style={{ fontFamily: MONO, fontSize: 10, letterSpacing: '0.2em', color: MUTED, textTransform: 'uppercase', marginBottom: 8 }}>
                    {b.label}
                  </div>
                  <div style={{ fontFamily: DISPLAY, fontSize: 28, color: SUN, letterSpacing: '-0.02em', lineHeight: 1, textDecoration: 'underline', textDecorationThickness: 2, textUnderlineOffset: 6, textDecorationColor: 'rgba(250,214,70,0.35)' }}>
                    {b.format(row)}
                  </div>
                </button>
              );
            })}
          </div>
          <div style={{ marginTop: 20, paddingTop: 16, borderTop: `1px solid ${LINE}`, display: 'flex', alignItems: 'baseline', gap: 14, flexWrap: 'wrap' }}>
            <span style={{ fontFamily: MONO, fontSize: 10, color: MUTED, letterSpacing: '0.22em', textTransform: 'uppercase' }}>Overall</span>
            <span style={{ fontFamily: DISPLAY, fontSize: 36, color: scoreColor, letterSpacing: '-0.025em' }}>{row.overall}</span>
            <span style={{ fontSize: 12, color: MUTED }}>/ 100 &middot; rank among reps with numbers this period (setters, closers and self gens each scored on their own work; recruits not counted yet)</span>
            <span style={{ marginLeft: 'auto', fontFamily: MONO, fontSize: 11, color: MUTED, letterSpacing: '0.14em', textTransform: 'uppercase' }}>
              Tap a number to {bodyActionLabel.toLowerCase().replace('open ', '')}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

// --- rep drill-down -------------------------------------------------------

function RepDrilldown({ repName, row, period, onClose }: { repName: string; row?: ScopeRow; period: string; onClose: () => void }) {
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, []);
  const tone = (v: number) => (v >= 67 ? GOOD : v >= 34 ? WATCH : BEHIND);

  return (
    <div
      role="dialog"
      aria-modal="true"
      style={{
        position: 'fixed', inset: 0, background: 'rgba(5,7,20,0.72)',
        zIndex: 80, display: 'flex', justifyContent: 'flex-end',
        fontFamily: SANS,
      }}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: 'min(560px, 100%)',
          height: '100%',
          background: INK,
          borderLeft: `1px solid ${LINE_HI}`,
          display: 'flex', flexDirection: 'column',
          overflowY: 'auto',
        }}
      >
        <div style={{ padding: '20px 24px', borderBottom: `1px solid ${LINE_HI}`, display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{ flex: 1 }}>
            <div style={{ fontFamily: MONO, fontSize: 10, letterSpacing: '0.3em', color: SUN, textTransform: 'uppercase', marginBottom: 6 }}>
              Rep detail &middot; {period}
            </div>
            <div style={{ fontFamily: DISPLAY, fontSize: 24, letterSpacing: '-0.01em', textTransform: 'uppercase' }}>{repName}</div>
            {row && (
              <div style={{ fontFamily: MONO, fontSize: 11, color: MUTED, letterSpacing: '0.14em', textTransform: 'uppercase', marginTop: 4 }}>
                {row.context}
              </div>
            )}
          </div>
          <button onClick={onClose} aria-label="Close" style={{ background: 'transparent', border: `1px solid ${LINE_HI}`, color: SUBTLE, borderRadius: 999, padding: '8px 14px', fontFamily: MONO, fontSize: 11, letterSpacing: '0.2em', textTransform: 'uppercase', cursor: 'pointer' }}>
            Close
          </button>
        </div>

        {row ? (
          <div style={{ padding: '20px 24px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 18 }}>
            <RepStat label="Overall" value={`${row.overall}`} tone={tone(row.overall)} />
            {BUCKETS.filter(b => b.key !== 'overall' && b.key !== 'recruited' && b.key !== 'solidRecruits' && b.key !== 'activeReps').map(b => (
              <RepStat key={b.key} label={b.label} value={b.format(row)} />
            ))}
          </div>
        ) : (
          <div style={{ padding: 40, color: MUTED, textAlign: 'center' }}>No numbers for {repName} this period.</div>
        )}
      </div>
    </div>
  );
}

function RepStat({ label, value, tone }: { label: string; value: ReactNode; tone?: string }) {
  return (
    <div>
      <div style={{ fontFamily: MONO, fontSize: 10, color: MUTED, letterSpacing: '0.22em', textTransform: 'uppercase', marginBottom: 6 }}>
        {label}
      </div>
      <div style={{ fontFamily: DISPLAY, fontSize: 24, color: tone ?? TEXT, letterSpacing: '-0.02em' }}>
        {value}
      </div>
    </div>
  );
}

const clearBtn: React.CSSProperties = {
  background: 'transparent',
  color: SUBTLE,
  border: `1px solid ${LINE_HI}`,
  borderRadius: 999,
  padding: '10px 16px',
  fontFamily: MONO,
  fontSize: 11,
  letterSpacing: '0.14em',
  textTransform: 'uppercase',
  cursor: 'pointer',
};

const pillSelect: React.CSSProperties = {
  background: SURFACE,
  color: TEXT,
  border: `1px solid ${LINE_HI}`,
  padding: '9px 32px 9px 18px',
  fontFamily: MONO,
  fontSize: 11,
  letterSpacing: '0.14em',
  textTransform: 'uppercase',
  borderRadius: 999,
  appearance: 'none',
  WebkitAppearance: 'none',
  MozAppearance: 'none',
  outline: 'none',
  cursor: 'pointer',
  // Custom caret: appearance:none strips the native arrow on every browser
  // except macOS Safari, leaving the select looking like a non-interactive
  // pill. Inject an SVG chevron so the dropdown reads as a dropdown.
  backgroundImage:
    "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 16 16'><path d='M4 6l4 4 4-4' fill='none' stroke='%23CED3E8' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'/></svg>\")",
  backgroundRepeat: 'no-repeat',
  backgroundPosition: 'right 12px center',
  backgroundSize: '12px 12px',
};

const affordance: React.CSSProperties = {
  width: 36, height: 36, borderRadius: '50%',
  border: `1px solid ${LINE_HI}`,
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
  color: SUBTLE, lineHeight: 1,
};
