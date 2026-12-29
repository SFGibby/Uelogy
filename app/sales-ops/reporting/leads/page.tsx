// /sales-ops/reporting/leads -- Lead page, S8 v2 logic (SFG_Lead_Page_S8v2_logic_2026-12-22.md).
// Reports every lead by lead source, by appointment source and by disposition. Programs
// (was "campaigns") come from lead-tracker-data.json. Server-rendered from the URL, so a
// screenshot or PDF matches it. Dates come from the shared Reporting windows (Mountain time).

import Link from 'next/link';
import type { ReactNode } from 'react';
import { BBCard, BBTable, BBChip } from '../../../../components/sales-ops/reporting/primitives';
import { Head, Tile, SectionLabel, Empty, Pill, grid } from '../../../../components/sales-ops/reporting/page-bits';
import WindowBar, { FilterRow, ParamButton } from '../../../../components/sales-ops/reporting/WindowBar';
import { BIGBOARD } from '../../../../lib/sales-ops/reporting-design';
import type { BigBoardChipVariant } from '../../../../lib/sales-ops/reporting-design';
import {
  PROGRAMS, LEAD_SOURCES, APPT_SOURCES, NOT_ASSIGNED, LEAD_DATA_NOTE, IS_MOCK,
  DISPOSITIONS, DQ_REASONS, LEAD_STATES, stateName, buildLeadReport, programName, parseDrill, drillKey, drillLeads, drillTitle,
  parseSrc, sourceDetail, qcBy, NO_REP, intake, websiteHandoff, HANDOFF_ISSUES,
} from '../../../../lib/sales-ops/lead-tracker';
import type { Drill, CountBy, SourceRow, DispositionRow, DqRow, PnbRow } from '../../../../lib/sales-ops/lead-tracker';
import { parseWindowParams, windowRange, fmtRange, WINDOW_LABELS } from '../../../../lib/sales-ops/windows';
import DispositionsCard from '../../../../components/sales-ops/reporting/DispositionsCard';
import OrganicIntakeCard from '../../../../components/sales-ops/reporting/OrganicIntakeCard';
import OrganicBookedCard from '../../../../components/sales-ops/reporting/OrganicBookedCard';
import StateSelect from '../../../../components/sales-ops/reporting/StateSelect';
import { INTAKE_THROUGH } from '../../../../lib/sales-ops/organic-intake';

export const dynamic = 'force-dynamic';

interface PageProps {
  searchParams: Promise<{ window?: string; start?: string; end?: string; by?: string; st?: string; ls?: string; as?: string; period?: string; drill?: string; src?: string }>;
}

const pctFmt = (v: number | null) => (v == null ? '–' : `${Math.round(v * 100)}%`);
const STATUS_CHIP: Record<string, BigBoardChipVariant> = { live: 'good', pilot: 'acc', setup: 'warn', paused: 'mute' };
const ROLE_LABEL = { lead: 'Lead source', appointment: 'Appointment source', both: 'Both' } as const;
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

const SOURCE_HELP = 'Click a source name to see its numbers and who is working its leads. In = every lead in the view. Passed QC = not thrown out at QC (website leads: our scrub before they are handed out; Arbor and Ashborn: already QC\'d when they arrive). Set = appointment set (every pitched lead counts as set). Pitched = appointment held and pitched (a booking counts as pitched). Booked = has a booked date. Set rate = Set ÷ In. Book rate = Booked ÷ Pitched. Qualified = Yes ÷ (Yes + No).';

// Same section look as the Bookings page: a big uppercase label, one line on what the section is for.
function SectionHeader({ label, sub }: { label: string; sub?: string }) {
  return (
    <div>
      <div style={{ fontSize: 15, fontWeight: 700, letterSpacing: '0.04em', textTransform: 'uppercase', color: BIGBOARD.ink, lineHeight: 1.1 }}>{label}</div>
      {sub && <div style={{ fontSize: 12, color: BIGBOARD.inkSubtle, marginTop: 4, maxWidth: 900 }}>{sub}</div>}
    </div>
  );
}
const Divider = () => <div style={{ borderTop: `1px solid ${BIGBOARD.line}`, margin: '4px 0' }} />;
const mdt = (iso: string | null, time = false) => iso
  ? new Date(iso).toLocaleString('en-US', { month: 'numeric', day: 'numeric', ...(time ? { hour: 'numeric', minute: '2-digit' } : {}), timeZone: 'America/Denver' })
  : '–';

type Num = (v: number, metric: string, dim: Drill['dim'], id: string, scope?: Drill['scope']) => ReactNode;

function sourceTable(rows: SourceRow[], first: string, total: SourceRow | null, link: (id: string) => string, num: Num, dim: Drill['dim']) {
  return (
    <BBTable
      headers={[
        { label: first }, { label: 'In' }, { label: 'Passed QC' }, { label: 'Set' }, { label: 'Pitched' },
        { label: 'Pitched not booked' }, { label: 'Booked' }, { label: 'Set rate' }, { label: 'Book rate' }, { label: 'Qualified' },
      ]}
      rows={[
        ...rows.filter(f => f.in).map(f => ({
          cells: [
            <Link key="n" href={link(f.id)} scroll={false} style={{ color: BIGBOARD.ink, fontWeight: 600, textDecoration: 'none' }}>{f.name}</Link>,
            num(f.in, 'in', dim, f.id), num(f.clean, 'clean', dim, f.id), num(f.set, 'set', dim, f.id), num(f.pitched, 'pitched', dim, f.id), num(f.pnb, 'pnb', dim, f.id), num(f.booked, 'booked', dim, f.id), pctFmt(f.setRate), pctFmt(f.bookRate), pctFmt(f.qualifiedRate),
          ],
        })),
        ...(total && rows.filter(f => f.in).length > 1 ? [{
          isTotal: true,
          cells: ['Total', num(total.in, 'in', 'all', 'all'), num(total.clean, 'clean', 'all', 'all'), num(total.set, 'set', 'all', 'all'), num(total.pitched, 'pitched', 'all', 'all'), num(total.pnb, 'pnb', 'all', 'all'), num(total.booked, 'booked', 'all', 'all'), pctFmt(total.setRate), pctFmt(total.bookRate), pctFmt(total.qualifiedRate)],
        }] : []),
      ]}
    />
  );
}

// Lead sources and appointment sources in one table, each under its own label row.
function grouped<T extends { id: string; name: string; total: number }>(lead: T[], appt: T[], cells: (r: T, dim: Drill['dim']) => ReactNode[], width: number, all?: T) {
  lead = lead.filter(x => x.total); appt = appt.filter(x => x.total); // no all-zero rows
  const label = (t: string) => ({ cells: [<span key="l" style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: BIGBOARD.inkSubtle }}>{t}</span>, ...Array(width - 1).fill('')] });
  return [
    ...(all ? [{ isTotal: true, cells: ['All leads', ...cells(all, 'all')] }] : []),
    ...(lead.length ? [label('By lead source'), ...lead.map(r => ({ cells: [r.name, ...cells(r, 'lead')] }))] : []),
    ...(appt.length ? [label('By appointment source'), ...appt.map(r => ({ cells: [r.name, ...cells(r, 'appt')] }))] : []),
  ];
}

export default async function LeadPage({ searchParams }: PageProps) {
  const p = await searchParams;
  const { window: win, custom } = parseWindowParams(p);
  const leadSource = LEAD_SOURCES.some(s => s.id === p.ls) ? p.ls! : 'all';
  const apptSource = APPT_SOURCES.some(s => s.id === p.as) || p.as === NOT_ASSIGNED ? p.as! : 'all';
  const state = LEAD_STATES.some(s => s.code === p.st) ? p.st! : 'all';
  const by: CountBy = p.by === 'updated' ? 'updated' : 'received';
  const period: 'view' | 'qtd' = p.period === 'qtd' ? 'qtd' : 'view';
  const range = windowRange(win, undefined, custom);
  const r = buildLeadReport(range, { leadSource, apptSource, state, by });
  const t = r.totals;

  const href = (over: Record<string, string | undefined>) => {
    const q = new URLSearchParams();
    const merged: Record<string, string | undefined> = { window: win, ls: leadSource, as: apptSource, st: state, by, period, src: parseSrc(p.src) ? p.src : undefined, start: win === 'custom' ? range.start : undefined, end: win === 'custom' ? range.end : undefined, ...over };
    for (const [k, v] of Object.entries(merged)) {
      if (!v || ((k === 'ls' || k === 'as' || k === 'st') && v === 'all') || (k === 'window' && v === 'week') || (k === 'by' && v === 'received') || (k === 'period' && v === 'view')) continue;
      q.set(k, v);
    }
    const s = q.toString();
    return `/sales-ops/reporting/leads${s ? `?${s}` : ''}`;
  };
  const periodLabel = period === 'qtd' ? `Quarter to date, ${fmtRange(r.qtdRange.start, r.qtdRange.end)}` : fmtRange(range.start, range.end);
  const periodPills = (
    <span style={{ display: 'inline-flex', gap: 6 }}>
      <Pill href={href({ period: 'view' })} active={period === 'view'}>This view</Pill>
      <Pill href={href({ period: 'qtd' })} active={period === 'qtd'}>Quarter to date</Pill>
    </span>
  );
  const num: Num = (v, metric, dim, id, scope = 'view') => v
    ? <Link key={`${metric}.${dim}.${id}`} href={href({ drill: drillKey({ metric, dim, id, scope }) })} scroll={false} style={{ color: 'inherit', textDecoration: 'underline', textDecorationColor: BIGBOARD.lineHi, textUnderlineOffset: 3 }}>{v}</Link>
    : '';  // zeros stay blank
  const drill = parseDrill(p.drill);
  const src = parseSrc(p.src);
  const srcFilter = src ? (src.dim === 'lead' ? { leadSource: src.id } : { apptSource: src.id }) : {};
  // A drill opened inside the source panel stays inside that source.
  const drillRows = drill ? drillLeads(range, { leadSource, apptSource, state, by, ...(drill.dim === 'rep' ? srcFilter : {}) }, drill) : [];
  const sd = src ? sourceDetail(range, { leadSource, apptSource, state, by }, src) : null;
  const inTake = intake(range, { leadSource, apptSource, state });
  const ho = websiteHandoff(range, { state });
  const webIn = inTake.rows.find(x => x.id === 'organic')?.total ?? 0;
  const gridAppt = r.grid.appt.filter(a => r.byAppt.find(x => x.id === a)?.in);
  const d = r.dispositions[period];
  const dq = r.dq[period];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 28, fontFamily: BIGBOARD.fontSans }}>
      <WindowBar collapsible summary={[
        WINDOW_LABELS[win],
        leadSource === 'all' ? 'All lead sources' : programName(leadSource),
        apptSource === 'all' ? 'All appt sources' : programName(apptSource),
        state === 'all' ? 'All states' : stateName(state),
        by === 'updated' ? 'Counted by last update' : 'Counted by date in',
      ].join(' · ')}>
        <FilterRow title="Lead source">
          <ParamButton param="ls" value={null} active={leadSource === 'all'}>All</ParamButton>
          {LEAD_SOURCES.map(s => <ParamButton key={s.id} param="ls" value={s.id} active={leadSource === s.id}>{s.name}</ParamButton>)}
        </FilterRow>
        <FilterRow title="Appt source">
          <ParamButton param="as" value={null} active={apptSource === 'all'}>All</ParamButton>
          {APPT_SOURCES.map(s => <ParamButton key={s.id} param="as" value={s.id} active={apptSource === s.id}>{s.name}</ParamButton>)}
        </FilterRow>
        <FilterRow title="State">
          <StateSelect value={state} unit="leads" options={LEAD_STATES.map(s => ({ code: s.code, signed: s.leads, label: stateName(s.code) }))} />
        </FilterRow>
        <FilterRow title="Count by">
          <ParamButton param="by" value={null} active={by === 'received'}>Date in</ParamButton>
          <ParamButton param="by" value="updated" active={by === 'updated'}>Last update</ParamButton>
        </FilterRow>
      </WindowBar>

      <section style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        <SectionHeader label="Lead Report" sub={`${WINDOW_LABELS[win]}, ${fmtRange(range.start, range.end)}. Everything that came in, from every source, counted by ${by === 'updated' ? 'its last update' : 'the day it came in'}, and how far it got by today.${IS_MOCK ? ' Mock data.' : ''}`} />
        {/* Tiles */}
        <div style={grid(170)}>
          <Tile label="In" value={num(t.in, 'in', 'all', 'all')} help="Every lead in the view." sub={t.rejected ? `${t.rejected} failed QC` : undefined} />
          <Tile label="Set" value={num(t.set, 'set', 'all', 'all')} sub={`${pctFmt(t.setRate)} of in`} help="An appointment was set. Every pitched lead counts as set." />
          <Tile label="Pitched" value={num(t.pitched, 'pitched', 'all', 'all')} help="The appointment was held and the product pitched. A booking counts as pitched." />
          <Tile label="Booked" value={num(t.booked, 'booked', 'all', 'all')} help="Leads with a booked date. Never compared with the Bookings page, which counts deals differently." />
          <Tile label="Book rate" value={pctFmt(t.bookRate)} help="Booked ÷ Pitched. It can never go over 100%." />
          <Tile label="Website leads" value={webIn ? num(webIn, 'in', 'lead', 'organic') : 0} sub={`Merdeka + Enzy, data through ${new Date([INTAKE_THROUGH, range.end, new Date().toLocaleDateString('en-CA', { timeZone: 'America/Denver' })].sort()[0] + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })}`} help="Every website submission that came in during this view, counted the day it arrived, whether or not it has been handed out yet. Same number as the Website row in Intake." />
        </div>

        {/* Intake */}
        <BBCard title={<Head label="Intake" help="Every lead the day it came in, from every source, before anything else happens to it. QC is the first step: Arbor and Ashborn leads arrive already QC'd, website leads get our scrub. Handed out = given to a group or rep. Waiting = passed QC, nobody has it yet. Always counted by the day in, whatever Count by says. Columns are days for a week, weeks for a month, months for longer." />} titleRight={fmtRange(range.start, range.end)} noPad>
          {inTake.total.total ? (
            <BBTable
              compact
              headers={[{ label: 'Lead source' }, ...inTake.cols.map(c => ({ label: c.label })), { label: 'In' }, { label: 'Passed QC' }, { label: 'Failed QC' }, { label: 'Handed out' }, { label: 'Waiting' }]}
              rows={[...inTake.rows, inTake.total].map(x => ({
                isTotal: x.id === 'all',
                cells: [
                  x.id === 'all' ? 'Total' : <Link key="n" href={href({ src: `lead.${x.id}` })} scroll={false} style={{ color: 'inherit' }}>{x.name}</Link>,
                  ...x.cells.map((n, i) => <span key={i} style={{ color: n ? undefined : BIGBOARD.inkMuted }}>{n || '·'}</span>),
                  <strong key="t">{num(x.total, 'in', x.id === 'all' ? 'all' : 'lead', x.id)}</strong>,
                  num(x.passed, 'clean', x.id === 'all' ? 'all' : 'lead', x.id) || '·',
                  num(x.failed, 'rejected', x.id === 'all' ? 'all' : 'lead', x.id) || '·',
                  x.handedOut || '·',
                  x.waiting ? <span key="w" style={{ color: BIGBOARD.warnAlt, fontWeight: 600 }}>{x.waiting}</span> : '·',
                ],
              }))}
            />
          ) : <Empty>Nothing came in during this view yet.</Empty>}
        </BBCard>
      </section>
      <Divider />
      <section style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        <SectionHeader label="Website handoff" sub={`Website leads come in through Merdeka. Ty's team (Cobalt) calls them, and every appointment they set has to be entered in Enzy so a closer runs it. This follows each website lead through those steps and lists the ones that got stuck. From the handoff check${ho.checked ? ` (${ho.checked.replace(/\.xlsx$/, '')})` : ''}; it covers website leads from Mon 12/21 on. Check row = the row on that workbook's Lead reconciliation tab, where the names are.`} />
        {!ho.covered ? <Empty>The handoff check starts with leads from 12/21. Pick This Week, Last Week or a range after that.</Empty> : (<>
          <div style={grid(160)}>
            <Tile label="Came in" value={ho.steps.cameIn} sub="passed QC" help="Website leads in this view that passed QC. Spam and test leads are left out." />
            <Tile label="Someone has it" value={ho.steps.withSomeone} sub={`${ho.steps.withTy} on Ty's list`} help="Ty's team, a rep, or Enzy has the lead." />
            <Tile label="Appointment set" value={ho.steps.apptSet} help="Scheduled (or further) in Merdeka, or has an appointment in Enzy." />
            <Tile label="In Enzy" value={ho.steps.inEnzy} tone={ho.issueCounts.appt_not_in_enzy ? 'bad' : undefined} sub={ho.issueCounts.appt_not_in_enzy ? `${ho.issueCounts.appt_not_in_enzy} appointment${ho.issueCounts.appt_not_in_enzy === 1 ? '' : 's'} not in Enzy` : undefined} help="Handed to Enzy. Matched on phone or email." />
            <Tile label="Closer assigned" value={ho.steps.withCloser} help="In Enzy with a closer on it." />
          </div>
          <BBCard title={<Head label="Needs a look" help={HANDOFF_ISSUES.map(i => `${i.label}: ${i.help}`).join(' ')} />} titleRight={`${ho.needsLook.length} lead${ho.needsLook.length === 1 ? '' : 's'}`} noPad>
            {ho.needsLook.length ? (
              <BBTable
                compact
                headers={[{ label: 'What is wrong', align: 'left' }, { label: 'Check row' }, { label: 'Lead', mono: true }, { label: 'Came in' }, { label: 'State' }, { label: 'Merdeka status', align: 'left' }, { label: "Ty's list" }, { label: 'Enzy', align: 'left' }]}
                rows={ho.needsLook.map(x => ({
                  cells: [
                    <span key="w" style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap' }}>{x.issues.map(i => { const d = HANDOFF_ISSUES.find(y => y.id === i)!; return <BBChip key={i} variant={d.tone === 'bad' ? 'bad' : d.tone === 'warn' ? 'warn' : 'mute'}>{d.label}</BBChip>; })}</span>,
                    x.row ?? '–', <span key="i" style={{ color: BIGBOARD.inkSubtle }}>{x.id}</span>, mdt(x.received + 'T12:00:00-07:00'), x.state ?? '–', x.merdeka ?? 'Not touched', x.withTy ? 'Yes' : '–',
                    x.enzyStatus ? `${x.enzyStatus}${x.closer ? `, ${x.closer}` : ''}` : 'Not in Enzy',
                  ],
                }))}
              />
            ) : <Empty>Nothing stuck in this view.</Empty>}
          </BBCard>
          <BBCard title={<Head label="Handed to Enzy" help="Website leads entered in Enzy, soonest appointment first." />} titleRight={`${ho.handedOff.length} lead${ho.handedOff.length === 1 ? '' : 's'}`} noPad>
            {ho.handedOff.length ? (
              <BBTable
                compact
                headers={[{ label: 'Check row' }, { label: 'Lead', mono: true }, { label: 'Came in' }, { label: 'State' }, { label: 'In Enzy' }, { label: 'Enzy status', align: 'left' }, { label: 'Closer', align: 'left' }, { label: 'Appointment' }]}
                rows={ho.handedOff.map(x => ({ cells: [x.row ?? '–', <span key="i" style={{ color: BIGBOARD.inkSubtle }}>{x.id}</span>, mdt(x.received + 'T12:00:00-07:00'), x.state ?? '–', mdt(x.enzyAt, true), x.enzyStatus ?? '–', x.closer ?? 'No closer yet', mdt(x.appt, true)] }))}
              />
            ) : <Empty>No website lead in this view has been entered in Enzy yet.</Empty>}
          </BBCard>
        </>)}
      </section>
      <Divider />
      <section style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        <SectionHeader label="By source" sub="Which lead sources and setters turn leads into appointments and bookings. Click a source name to see who is working it." />
        {/* By lead source / by appointment source */}
        <BBCard title={<Head label="By lead source" help={SOURCE_HELP} />} titleRight={fmtRange(range.start, range.end)} noPad>
          {sourceTable(r.byLead, 'Lead source', t.in ? { id: 'all', name: 'Total', code: null, status: null, ...t } : null, id => href({ src: `lead.${id}` }), num, 'lead')}
        </BBCard>
        <BBCard title={<Head label="By appointment source" help={`The appointment source is also the setter: a group, not a person. "Not assigned" = not handed to anyone yet. ${SOURCE_HELP}`} />} titleRight={fmtRange(range.start, range.end)} noPad>
          {sourceTable(r.byAppt, 'Appointment source', t.in ? { id: 'all', name: 'Total', code: null, status: null, ...t } : null, id => href({ src: `appt.${id}` }), num, 'appt')}
        </BBCard>

        {/* By state */}
        <BBCard title={<Head label="By state" help={`The lead's own state. A lead with no state, or one we can't be sure of from its ZIP and address, is Undetermined. Follows every filter above. ${SOURCE_HELP}`} />} titleRight={fmtRange(range.start, range.end)} noPad>
          {r.byState.length
            ? sourceTable(r.byState, 'State', t.in ? { id: 'all', name: 'Total', code: null, status: null, ...t } : null, id => href({ st: id }), num, 'state')
            : <Empty>No leads in this view.</Empty>}
        </BBCard>

        {/* Lead source x appointment source grid */}
        <BBCard title={<Head label="Lead source × appointment source" help="Which pairs produce appointments and bookings. Each cell: appointments set, then booked." />} noPad>
          <BBTable
            compact
            headers={[{ label: 'Lead source' }, ...gridAppt.map(a => ({ label: programName(a) }))]}
            rows={r.grid.lead.filter(l => l.in).map(l => ({
              cells: [l.name, ...gridAppt.map(a => {
                const c = r.grid.cells[`${l.id}|${a}`];
                return c ? <span key={a}>{c.set} set <span style={{ color: BIGBOARD.inkSubtle }}>·</span> <strong>{c.booked}</strong> booked</span> : <span key={a} style={{ color: BIGBOARD.inkMuted }}>–</span>;
              })],
            }))}
          />
        </BBCard>

        {/* Closers */}
        <BBCard title={<Head label="Closers" help="Lead-program appointments each closer had in this view." />} noPad>
          {r.closers.length ? (
            <BBTable
              compact
              headers={[{ label: 'Closer' }, { label: 'Appts' }, { label: 'Pitched' }, { label: 'Booked' }, { label: 'Book rate' }, { label: 'No shows' }]}
              rows={r.closers.map(c => ({ cells: [c.name, num(c.appts, 'appts', 'closer', c.name), num(c.pitched, 'pitched', 'closer', c.name), num(c.booked, 'booked', 'closer', c.name), pctFmt(c.bookRate), num(c.noShows, 'noshow', 'closer', c.name)] }))}
            />
          ) : <Empty>No closer on any lead in this view.</Empty>}
        </BBCard>
      </section>
      <Divider />
      <section style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        <SectionHeader label="Where leads end up" sub="Every lead lands in one of six places. These show where they stop and why." />
        <DispositionsCard view={r.dispositions.view.all} qtd={r.dispositions.qtd.all} qtdRange={r.qtdRange} countBy={by} />

        {/* Dispositions by program */}
        <BBCard title={<Head label="Dispositions by program" help="Rolled up from outcome. The six always add up to In. Appt ratio = Set ÷ In. Book ratio = Booked ÷ Pitched." />} titleRight={periodPills} noPad>
          <BBTable
            compact
            headers={[{ label: periodLabel }, ...DISPOSITIONS.map(x => ({ label: x.label })), { label: 'In' }, { label: 'Appt ratio' }, { label: 'Book ratio' }]}
            rows={grouped<DispositionRow>(d.byLead, d.byAppt, (x, dim) => [...DISPOSITIONS.map(y => num(x.counts[y.id], `disp:${y.id}`, dim, x.id, period)), num(x.total, 'in', dim, x.id, period), pctFmt(x.apptRatio), pctFmt(x.bookRatio)], DISPOSITIONS.length + 4, d.all)}
          />
        </BBCard>

        {/* Unqualified drill */}
        <BBCard title={<Head label="Unqualified: why" help="Leads that passed QC but turned out unqualified, usually found while working them. A bad number caught at QC is Failed QC; one found while calling is Unqualified with that reason. The reasons always add up to Unqualified." />} titleRight={periodPills} noPad>
          {dq.all.total ? (
            <BBTable
              compact
              headers={[{ label: periodLabel }, ...DQ_REASONS.map(x => ({ label: x.label })), { label: 'Unqualified' }]}
              rows={grouped<DqRow>(dq.byLead, dq.byAppt, (x, dim) => [...DQ_REASONS.map(y => num(x.counts[y.id], `dq:${y.id}`, dim, x.id, period)), x.total], DQ_REASONS.length + 2, dq.all)}
            />
          ) : <Empty>No unqualified leads in {period === 'qtd' ? 'the quarter to date' : 'this view'}.</Empty>}
        </BBCard>

        {/* Pitched not booked: why */}
        <BBCard title={<Head label="Pitched not booked: why" help="Why a pitched lead did not book. The reason list comes once that data starts." />} titleRight={fmtRange(range.start, range.end)} noPad>
          {r.pnb.reasons.length ? (
            <BBTable
              compact
              headers={[{ label: 'Program' }, ...r.pnb.reasons.map(x => ({ label: x })), { label: 'No reason given' }, { label: 'Pitched not booked' }]}
              rows={grouped<PnbRow>(r.pnb.byLead, r.pnb.byAppt, x => {
                const given = r.pnb.reasons.reduce((n, k) => n + (x.counts[k] ?? 0), 0);
                return [...r.pnb.reasons.map(k => x.counts[k] ?? 0), x.total - given, x.total];
              }, r.pnb.reasons.length + 3, r.pnb.all)}
            />
          ) : <Empty>No data yet. {r.pnb.all.total} pitched not booked in this view.</Empty>}
        </BBCard>

        {/* Needs attention: right now, not the view */}
        <div>
          <SectionLabel label="Needs attention, last 30 days" help="Live counts right now, for leads that came in (or had an appointment) in the last 30 days. Not affected by the view." />
          <div style={grid(200)}>
            <Tile label="Waiting on QC" value={r.attention.awaitingScrub} tone={r.attention.awaitingScrub ? 'warn' : undefined} help="Leads that have not been through QC yet. Arbor and Ashborn leads arrive already QC'd." />
            <Tile label="Waiting on a call" value={r.attention.awaitingCall} tone={r.attention.awaitingCall ? 'warn' : undefined} help="Clean leads still open with no first call and no appointment." />
            <Tile label="Past appt, no result" value={r.attention.pastNoResult} tone={r.attention.pastNoResult ? 'bad' : undefined} help="Appointments past their date with no disposition." />
          </div>
        </div>
      </section>
      <Divider />
      <section style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        <SectionHeader label="Website leads by state" sub="New website leads per state and what they booked, straight from Merdeka. Plus the program list." />
        <OrganicIntakeCard range={range} rangeLabel={fmtRange(range.start, range.end)} />
        <OrganicBookedCard range={range} rangeLabel={fmtRange(range.start, range.end)} />

        {/* Programs reference */}
        <BBCard title={<Head label="Programs" help="Anything that brings us leads or appointments. Each is a lead source, an appointment source or both. Code, name and type never change; only the status does." />} noPad>
          <BBTable
            compact
            headers={[{ label: 'Code', mono: true }, { label: 'Program', align: 'left' }, { label: 'Type', align: 'left' }, { label: 'Status', align: 'left' }, { label: 'QC done by', align: 'left' }, { label: 'Notes', align: 'left' }]}
            rows={PROGRAMS.map(s => ({
              cells: [s.code, s.name, ROLE_LABEL[s.role], <BBChip key="s" variant={STATUS_CHIP[s.status] ?? 'mute'}>{cap(s.status)}</BBChip>, s.role === 'appointment' ? <span key="q" style={{ color: BIGBOARD.inkSubtle }}>Follows the lead source</span> : <span key="q" style={{ whiteSpace: 'normal' }}>{qcBy(s.id)}</span>, <span key="r" style={{ whiteSpace: 'normal' }}>{s.routing}</span>],
            }))}
          />
        </BBCard>
      </section>
      <div style={{ fontSize: 12, color: BIGBOARD.inkSubtle }}>
        Data: {LEAD_DATA_NOTE}. Quarter = calendar quarter.
      </div>
      {sd && (() => {
        const st = sd.totals;
        const srcNum: Num = (v, metric, dim, id) => v
          ? <Link key={`${metric}.${dim}.${id}`} href={href({ drill: drillKey({ metric, dim, id, scope: 'view' }) })} scroll={false} style={{ color: 'inherit', textDecoration: 'underline', textDecorationColor: BIGBOARD.lineHi, textUnderlineOffset: 3 }}>{v}</Link>
          : '';
        const close = href({ src: undefined });
        const filterTo = href({ src: undefined, ...(sd.dim === 'lead' ? { ls: sd.id } : { as: sd.id }) });
        return (
          <div style={{ position: 'fixed', inset: 0, zIndex: 55, background: 'rgba(15,23,42,0.35)', display: 'flex', justifyContent: 'center', alignItems: 'flex-start', padding: '6vh 16px', overflowY: 'auto' }}>
            <div style={{ width: 'min(1180px, 100%)', display: 'flex', flexDirection: 'column', gap: 16 }}>
              <BBCard
                title={<span style={{ fontWeight: 700 }}>{sd.name} <span style={{ color: BIGBOARD.inkSubtle, fontWeight: 500 }}>{sd.dim === 'lead' ? 'lead source' : 'appointment source'}</span></span>}
                titleRight={<span style={{ display: 'inline-flex', gap: 12, alignItems: 'center' }}><span style={{ fontSize: 12, color: BIGBOARD.inkSubtle }}>{fmtRange(range.start, range.end)}</span><Pill href={filterTo} active={false}>Filter page to this</Pill><Pill href={close} active={false}>Close</Pill></span>}
              >
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <div style={grid(130)}>
                    <Tile label="In" value={srcNum(st.in, 'in', sd.dim, sd.id) || 0} sub={st.rejected ? `${st.rejected} failed QC` : undefined} />
                    <Tile label="Passed QC" value={srcNum(st.clean, 'clean', sd.dim, sd.id) || 0} />
                    <Tile label="Set" value={srcNum(st.set, 'set', sd.dim, sd.id) || 0} sub={`${pctFmt(st.setRate)} of in`} />
                    <Tile label="Sat" value={srcNum(st.pitched, 'pitched', sd.dim, sd.id) || 0} help="Appointment held and pitched." />
                    <Tile label="Booked" value={srcNum(st.booked, 'booked', sd.dim, sd.id) || 0} sub={`${pctFmt(st.bookRate)} of sat`} />
                  </div>
                  <div style={{ fontSize: 12, color: BIGBOARD.inkSubtle }}>
                    QC: {sd.qc}.{sd.manual ? ` ${sd.manual} hand-entered (not in the exports yet).` : ''}
                  </div>
                </div>
              </BBCard>
              <BBCard title={<Head label="Who's working it" help="Each person (or group) the leads were handed to, in this view. A lead counts for its closer once there is one, before that its setter. Click a number for the leads behind it." />} noPad>
                {sd.reps.length ? (
                  <BBTable
                    compact
                    headers={[{ label: 'Worked by', align: 'left' }, { label: 'Leads' }, { label: 'Contacted' }, { label: 'Set' }, { label: 'Upcoming' }, { label: 'Sat' }, { label: 'No shows' }, { label: 'Booked' }, { label: 'Still open' }, { label: 'Set rate' }, { label: 'Book rate' }, { label: 'Next appt' }, { label: 'Last update' }]}
                    rows={sd.reps.map(x => ({ cells: [
                      <span key="n" style={{ fontWeight: 600, color: x.name === NO_REP ? BIGBOARD.inkSubtle : BIGBOARD.ink }}>{x.name}</span>,
                      srcNum(x.leads, 'in', 'rep', x.name), x.contacted || '', srcNum(x.set, 'set', 'rep', x.name), x.upcoming || '',
                      srcNum(x.sat, 'pitched', 'rep', x.name), srcNum(x.noShows, 'noshow', 'rep', x.name), srcNum(x.booked, 'booked', 'rep', x.name),
                      srcNum(x.open, 'open', 'rep', x.name), pctFmt(x.setRate), pctFmt(x.bookRate), x.nextAppt ?? '–', x.lastUpdate,
                    ] }))}
                  />
                ) : <Empty>No leads from {sd.name} in this view.</Empty>}
              </BBCard>
            </div>
          </div>
        );
      })()}
      {drill && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(15,23,42,0.35)', display: 'flex', justifyContent: 'center', alignItems: 'flex-start', padding: '6vh 16px', overflowY: 'auto' }}>
          <div style={{ width: 'min(1100px, 100%)' }}>
            <BBCard
              title={<span style={{ fontWeight: 700 }}>{drillTitle(drill)} <span style={{ color: BIGBOARD.inkSubtle, fontWeight: 500 }}>({drillRows.length})</span></span>}
              titleRight={<span style={{ display: 'inline-flex', gap: 12, alignItems: 'center' }}><span style={{ fontSize: 12, color: BIGBOARD.inkSubtle }}>{drill.scope === 'qtd' ? `Quarter to date, ${fmtRange(r.qtdRange.start, r.qtdRange.end)}` : fmtRange(range.start, range.end)}</span><Pill href={href({})} active={false}>Close</Pill></span>}
              noPad
            >
              {drillRows.length ? (
                <BBTable
                  compact
                  headers={[{ label: 'Lead' }, { label: 'Lead source' }, { label: 'Appt source' }, { label: 'Worked by' }, { label: 'In' }, { label: 'Set' }, { label: 'Appt' }, { label: 'Result' }, { label: 'Reason' }, { label: 'Closer' }, { label: 'Booked' }, { label: 'State' }]}
                  rows={drillRows.map(x => ({ cells: [
                    <span key="i" style={{ fontFamily: BIGBOARD.fontMono, fontSize: 12 }}>{x.id}</span>,
                    x.leadSource, x.apptSource, x.rep, x.received, x.setDay ?? '–', x.apptDay ?? '–', x.disposition, x.reason ?? '–', x.closer ?? '–', x.booked ?? '–', x.state ?? '–',
                  ] }))}
                />
              ) : <Empty>No leads.</Empty>}
            </BBCard>
          </div>
        </div>
      )}
    </div>
  );
}
