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
  parseSrc, sourceDetail, qcBy, NO_REP, intake, websiteHandoff,
} from '../../../../lib/sales-ops/lead-tracker';
import type { Drill, CountBy, SourceRow, DispositionRow, DqRow, PnbRow } from '../../../../lib/sales-ops/lead-tracker';
import { parseWindowParams, windowRange, fmtRange, WINDOW_LABELS } from '../../../../lib/sales-ops/windows';
import DispositionsCard from '../../../../components/sales-ops/reporting/DispositionsCard';
import OrganicIntakeCard from '../../../../components/sales-ops/reporting/OrganicIntakeCard';
import OrganicBookedCard from '../../../../components/sales-ops/reporting/OrganicBookedCard';
import StateSelect from '../../../../components/sales-ops/reporting/StateSelect';
import { INTAKE_THROUGH } from '../../../../lib/sales-ops/organic-intake';
import { isSalesOpsAuthed } from '../../../../lib/sales-ops-auth';
import SalesOpsUnlock from '../../../../components/sales-ops/reporting/SalesOpsUnlock';
import { supabaseAdmin, hasSupabaseAdmin } from '../../../../lib/supabase-admin';

type Contact = { lead_id: string; address: string | null; city: string | null; zip: string | null; state: string | null };
/** Addresses live in the private lead_contacts table (never in git). Sales Ops password only; any failure shows no address. */
async function contactsFor(ids: string[]): Promise<Map<string, Contact> | null> {
  if (!ids.length || !hasSupabaseAdmin() || !(await isSalesOpsAuthed())) return null;
  const out = new Map<string, Contact>();
  try {
    for (let i = 0; i < ids.length; i += 200) {
      const { data, error } = await supabaseAdmin.from('lead_contacts').select('lead_id,address,city,zip,state').in('lead_id', ids.slice(i, i + 200));
      if (error) return out;
      for (const c of (data ?? []) as Contact[]) out.set(c.lead_id, c);
    }
  } catch { /* table missing or offline: no addresses */ }
  return out;
}
const fmtAddress = (c?: Contact) => c ? [c.address, [c.city, [c.state, c.zip].filter(Boolean).join(' ')].filter(Boolean).join(', ')].filter(Boolean).join(', ') || '–' : '–';

export const dynamic = 'force-dynamic';

interface PageProps {
  searchParams: Promise<{ window?: string; start?: string; end?: string; by?: string; st?: string; ls?: string; as?: string; period?: string; drill?: string; src?: string }>;
}

const ZERO = <span style={{ color: BIGBOARD.inkMuted }}>0</span>;
const pctFmt = (v: number | null) => (v == null ? '–' : `${Math.round(v * 100)}%`);
const STATUS_CHIP: Record<string, BigBoardChipVariant> = { live: 'good', pilot: 'acc', setup: 'warn', paused: 'mute' };
const ROLE_LABEL = { lead: 'Lead source', appointment: 'Appointment source', both: 'Both' } as const;
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

const SOURCE_HELP = 'Click a source name for who is working it. Set rate = Appointment set ÷ In. Book rate = Booked ÷ Pitched. Qualified = Yes ÷ (Yes + No).';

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
        { label: first }, { label: 'In' }, { label: 'DQ' }, { label: 'Appointment set' },
        { label: 'PNB' }, { label: 'Booked' }, { label: 'Set rate' }, { label: 'Book rate' }, { label: 'Qualified' },
      ]}
      rows={[
        ...rows.filter(f => f.in).map(f => ({
          cells: [
            <Link key="n" href={link(f.id)} scroll={false} style={{ color: BIGBOARD.ink, fontWeight: 600, textDecoration: 'none' }}>{f.name}</Link>,
            num(f.in, 'in', dim, f.id), num(f.dq, 'dqall', dim, f.id), num(f.set, 'set', dim, f.id), num(f.pnb, 'pnb', dim, f.id), num(f.booked, 'booked', dim, f.id), pctFmt(f.setRate), pctFmt(f.bookRate), pctFmt(f.qualifiedRate),
          ],
        })),
        ...(total && rows.filter(f => f.in).length > 1 ? [{
          isTotal: true,
          cells: ['Total', num(total.in, 'in', 'all', 'all'), num(total.dq, 'dqall', 'all', 'all'), num(total.set, 'set', 'all', 'all'), num(total.pnb, 'pnb', 'all', 'all'), num(total.booked, 'booked', 'all', 'all'), pctFmt(total.setRate), pctFmt(total.bookRate), pctFmt(total.qualifiedRate)],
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
    : ZERO;  // never blank: a muted 0
  const drill = parseDrill(p.drill);
  const src = parseSrc(p.src);
  const srcFilter = src ? (src.dim === 'lead' ? { leadSource: src.id } : { apptSource: src.id }) : {};
  // A drill opened inside the source panel stays inside that source.
  const drillRows = drill ? drillLeads(range, { leadSource, apptSource, state, by, ...(drill.dim === 'rep' ? srcFilter : {}) }, drill) : [];
  const sd = src ? sourceDetail(range, { leadSource, apptSource, state, by }, src) : null;
  const inTake = intake(range, { leadSource, apptSource, state });
  // A source filter shows only that source (Sam 2026-12-30): website-only parts show
  // only for All or Website, and follow the appointment source filter.
  const showWebsite = leadSource === 'all' || leadSource === 'organic';
  const ho = websiteHandoff(range, { state, apptSource });
  const showHandoff = showWebsite && (apptSource === 'all' || ho.steps.cameIn > 0);
  const filtered = leadSource !== 'all' || apptSource !== 'all';
  const sourceLabel = [leadSource !== 'all' ? programName(leadSource) : null, apptSource !== 'all' ? programName(apptSource) : null].filter(Boolean).join(' / ');
  const contacts = drill ? await contactsFor(drillRows.map(x => x.id)) : null;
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
        <SectionHeader label="Lead Report" sub={`${WINDOW_LABELS[win]}, ${fmtRange(range.start, range.end)}. ${filtered ? `${sourceLabel} only` : 'All sources'}, counted by ${by === 'updated' ? 'last update' : 'day in'}.${IS_MOCK ? ' Mock data.' : ''}`} />
        <div style={grid(170)}>
          <Tile label="In" value={num(t.in, 'in', 'all', 'all')} sub={t.dq ? `${t.dq} DQ` : undefined} help="Every lead in the view." />
          <Tile label="Appointment set" value={num(t.set, 'set', 'all', 'all')} sub={`${pctFmt(t.setRate)} of in`} help="An appointment was set. Every pitched lead counts." />
          <Tile label="Pitched" value={num(t.pitched, 'pitched', 'all', 'all')} sub={t.set ? `${pctFmt(t.pitched / t.set)} of set` : undefined} help="Appointment held and pitched. A booking counts." />
          <Tile label="Booked" value={num(t.booked, 'booked', 'all', 'all')} sub={t.pitched ? `${pctFmt(t.bookRate)} of pitched` : undefined} help="Has a booked date. Not the same count as the Bookings page." />
          {showWebsite && (!filtered || webIn > 0) && <Tile label="Website leads" value={webIn ? num(webIn, 'in', 'lead', 'organic') : 0} sub={`Data through ${new Date([INTAKE_THROUGH, range.end, new Date().toLocaleDateString('en-CA', { timeZone: 'America/Denver' })].sort()[0] + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })}`} help="Website leads in the view, from Merdeka and Enzy." />}
        </div>

        <BBCard title={<Head label="Intake" help="Every lead by the day it came in. Days for a week, weeks for a month, months for longer." />} titleRight={fmtRange(range.start, range.end)} noPad>
          {inTake.total.total ? (
            <BBTable
              compact
              headers={[{ label: 'Lead source' }, ...inTake.cols.map(c => ({ label: c.label })), { label: 'In' }, { label: 'DQ' }, { label: 'Not interested' }, { label: 'Calling' }, { label: 'Appointment set' }]}
              rows={[...inTake.rows, inTake.total].map(x => {
                const dim = x.id === 'all' ? 'all' : 'lead';
                return {
                  isTotal: x.id === 'all',
                  cells: [
                    x.id === 'all' ? 'Total' : <Link key="n" href={href({ src: `lead.${x.id}` })} scroll={false} style={{ color: 'inherit' }}>{x.name}</Link>,
                    ...x.cells.map((n, i) => <span key={i} style={{ color: n ? undefined : BIGBOARD.inkMuted }}>{n}</span>),
                    <strong key="t">{num(x.total, 'ho:in', dim, x.id)}</strong>,
                    num(x.dq, 'ho:dq', dim, x.id), num(x.ni, 'ho:ni', dim, x.id),
                    num(x.calling, 'ho:calling', dim, x.id), num(x.set, 'ho:set', dim, x.id),
                  ],
                };
              })}
            />
          ) : <Empty>Nothing came in yet.</Empty>}
        </BBCard>
      </section>
      {showHandoff && (<>
      <Divider />
      <section style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        <SectionHeader label="Website" sub="Where each website lead stands today, by the day it came in. Click a number to see the leads." />
        {(<>
          <div style={grid(170)}>
            <Tile label="In" value={num(ho.steps.cameIn, 'ho:in', 'lead', 'organic') || 0} help="Every website lead in the view." />
            <Tile label="DQ" value={num(ho.steps.dq, 'ho:dq', 'lead', 'organic') || 0} tone={ho.steps.dq ? 'warn' : undefined} sub={ho.dqReasons.length ? ho.dqReasons.map(x => `${x.n} ${x.label}`).join(', ') : undefined} help="No workable address or contact info, spam, or unqualified by Ty. Never a lead with an appointment." />
            <Tile label="Not interested" value={num(ho.steps.ni, 'ho:ni', 'lead', 'organic') || 0} help="Ty reached them and they said no." />
            <Tile label="Calling" value={num(ho.steps.calling, 'ho:calling', 'lead', 'organic') || 0} sub={ho.steps.cameIn ? `${pctFmt(ho.steps.calling / ho.steps.cameIn)} of in` : undefined} help="Still being called, or not called yet." />
            <Tile label="Appointment set" value={num(ho.steps.apptSet, 'ho:set', 'lead', 'organic') || 0} sub={ho.steps.cameIn ? `${pctFmt(ho.steps.apptSet / ho.steps.cameIn)} of in` : undefined} help="Click to see who set it and where." />
          </div>
          {/* Needs a look: hidden for now (Sam 2026-12-29). Rows come from websiteHandoff().needsLook. */}
          <BBCard title={<Head label="In Enzy" help="Website leads entered in Enzy, soonest appointment first." />} titleRight={`${ho.handedOff.length} lead${ho.handedOff.length === 1 ? '' : 's'}`} noPad>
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
      </>)}
      <Divider />
      <section style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        <SectionHeader label="By source" sub="Which sources, setters and closers turn leads into bookings." />
        {/* By lead source / by appointment source */}
        <BBCard title={<Head label="By lead source" help={SOURCE_HELP} />} titleRight={fmtRange(range.start, range.end)} noPad>
          {sourceTable(r.byLead, 'Lead source', t.in ? { id: 'all', name: 'Total', code: null, status: null, ...t } : null, id => href({ src: `lead.${id}` }), num, 'lead')}
        </BBCard>
        <BBCard title={<Head label="By appointment source" help={`The group that sets the appointment. ${SOURCE_HELP}`} />} titleRight={fmtRange(range.start, range.end)} noPad>
          {sourceTable(r.byAppt, 'Appointment source', t.in ? { id: 'all', name: 'Total', code: null, status: null, ...t } : null, id => href({ src: `appt.${id}` }), num, 'appt')}
        </BBCard>

        {/* By state */}
        <BBCard title={<Head label="By state" help={`The lead's own state. Undetermined = no state we can trust. ${SOURCE_HELP}`} />} titleRight={fmtRange(range.start, range.end)} noPad>
          {r.byState.length
            ? sourceTable(r.byState, 'State', t.in ? { id: 'all', name: 'Total', code: null, status: null, ...t } : null, id => href({ st: id }), num, 'state')
            : <Empty>No leads in this view.</Empty>}
        </BBCard>

        {/* Lead source x appointment source grid */}
        <BBCard title={<Head label="Lead source × appointment source" help="Each cell: appointments set, then booked." />} noPad>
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
        <BBCard title={<Head label="Closers" help="Appointments each closer had in the view." />} noPad>
          {r.closers.length ? (
            <BBTable
              compact
              headers={[{ label: 'Closer' }, { label: 'Appts' }, { label: 'PNB' }, { label: 'Booked' }, { label: 'Book rate' }, { label: 'No shows' }]}
              rows={r.closers.map(c => ({ cells: [c.name, num(c.appts, 'appts', 'closer', c.name), num(c.pitched - c.booked, 'pnb', 'closer', c.name), num(c.booked, 'booked', 'closer', c.name), pctFmt(c.bookRate), num(c.noShows, 'noshow', 'closer', c.name)] }))}
            />
          ) : <Empty>No closer on any lead in this view.</Empty>}
        </BBCard>
      </section>
      <Divider />
      <section style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        <SectionHeader label="Where leads end up" sub="Where every lead stopped, and why." />
        <DispositionsCard view={r.dispositions.view.all} qtd={r.dispositions.qtd.all} qtdRange={r.qtdRange} countBy={by} />

        {/* Dispositions by program */}
        <BBCard title={<Head label="Dispositions by program" help="The six add up to In. Set rate = Appointment set ÷ In. Book rate = Booked ÷ Pitched." />} titleRight={periodPills} noPad>
          <BBTable
            compact
            headers={[{ label: periodLabel }, ...DISPOSITIONS.map(x => ({ label: x.label })), { label: 'In' }, { label: 'Set rate' }, { label: 'Book rate' }]}
            rows={grouped<DispositionRow>(d.byLead, d.byAppt, (x, dim) => [...DISPOSITIONS.map(y => num(x.counts[y.id], `disp:${y.id}`, dim, x.id, period)), num(x.total, 'in', dim, x.id, period), pctFmt(x.apptRatio), pctFmt(x.bookRatio)], DISPOSITIONS.length + 4, d.all)}
          />
        </BBCard>

        <BBCard title={<Head label="DQ" help="Why each lead was DQ'd." />} titleRight={periodPills} noPad>
          {dq.all.total ? (() => {
            const cols = DQ_REASONS.filter(y => dq.all.counts[y.id]);
            return (
              <BBTable
                compact
                headers={[{ label: periodLabel }, ...cols.map(x => ({ label: x.label })), { label: 'DQ' }]}
                rows={grouped<DqRow>(dq.byLead, dq.byAppt, (x, dim) => [...cols.map(y => num(x.counts[y.id], `dq:${y.id}`, dim, x.id, period)), num(x.total, 'dqall', dim, x.id, period)], cols.length + 2, dq.all)}
              />
            );
          })() : <Empty>No DQ leads.</Empty>}
        </BBCard>

        <BBCard title={<Head label="PNB" help="Why a pitched lead did not book." />} titleRight={fmtRange(range.start, range.end)} noPad>
          {r.pnb.reasons.length ? (
            <BBTable
              compact
              headers={[{ label: 'Program' }, ...r.pnb.reasons.map(x => ({ label: x })), { label: 'Not noted' }, { label: 'PNB' }]}
              rows={grouped<PnbRow>(r.pnb.byLead, r.pnb.byAppt, x => {
                const given = r.pnb.reasons.reduce((n, k) => n + (x.counts[k] ?? 0), 0);
                return [...r.pnb.reasons.map(k => x.counts[k] ?? 0), x.total - given, x.total];
              }, r.pnb.reasons.length + 3, r.pnb.all)}
            />
          ) : <Empty>{r.pnb.all.total} PNB, nothing noted yet.</Empty>}
        </BBCard>

        {/* Needs attention: right now, not the view */}
        <div>
          <SectionLabel label="Needs attention, last 30 days" help="Right now, for the last 30 days. Ignores the view." />
          <div style={grid(200)}>
            <Tile label="Waiting on QC" value={r.attention.awaitingScrub} tone={r.attention.awaitingScrub ? 'warn' : undefined} help="Not through QC yet." />
            <Tile label="Waiting on a call" value={r.attention.awaitingCall} tone={r.attention.awaitingCall ? 'warn' : undefined} help="Open, never called, no appointment." />
            <Tile label="Past appointment, no result" value={r.attention.pastNoResult} tone={r.attention.pastNoResult ? 'bad' : undefined} help="Appointment date passed, no result." />
          </div>
        </div>
      </section>
      <Divider />
      <section style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        {showWebsite && apptSource === 'all' ? (<>
          <SectionHeader label="Website leads by state" sub="Website leads per state from Merdeka, and the program list." />
          <OrganicIntakeCard range={range} rangeLabel={fmtRange(range.start, range.end)} />
          <OrganicBookedCard range={range} rangeLabel={fmtRange(range.start, range.end)} />
        </>) : <SectionHeader label="Program" sub={`${sourceLabel}: who it is and how it reaches us.`} />}

        {/* Programs reference */}
        <BBCard title={<Head label="Programs" help="Everything that brings us leads or appointments." />} noPad>
          <BBTable
            compact
            headers={[{ label: 'Code', mono: true }, { label: 'Program', align: 'left' }, { label: 'Type', align: 'left' }, { label: 'Status', align: 'left' }, { label: 'QC done by', align: 'left' }, { label: 'Notes', align: 'left' }]}
            rows={PROGRAMS.filter(s => !filtered || s.id === leadSource || s.id === apptSource).map(s => ({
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
          : ZERO;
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
                    <Tile label="In" value={srcNum(st.in, 'in', sd.dim, sd.id) || 0} />
                    <Tile label="DQ" value={srcNum(st.dq, 'dqall', sd.dim, sd.id) || 0} />
                    <Tile label="Appointment set" value={srcNum(st.set, 'set', sd.dim, sd.id) || 0} sub={`${pctFmt(st.setRate)} of in`} />
                    <Tile label="Pitched" value={srcNum(st.pitched, 'pitched', sd.dim, sd.id) || 0} />
                    <Tile label="Booked" value={srcNum(st.booked, 'booked', sd.dim, sd.id) || 0} sub={`${pctFmt(st.bookRate)} of pitched`} />
                  </div>
                  <div style={{ fontSize: 12, color: BIGBOARD.inkSubtle }}>
                    QC: {sd.qc}.{sd.manual ? ` ${sd.manual} hand-entered (not in the exports yet).` : ''}
                  </div>
                </div>
              </BBCard>
              <BBCard title={<Head label="Who's working it" help="The closer once there is one, before that the setter." />} noPad>
                {sd.reps.length ? (
                  <BBTable
                    compact
                    headers={[{ label: 'Worked by', align: 'left' }, { label: 'Leads' }, { label: 'Contacted' }, { label: 'Appointment set' }, { label: 'Upcoming' }, { label: 'PNB' }, { label: 'No shows' }, { label: 'Booked' }, { label: 'Still open' }, { label: 'Set rate' }, { label: 'Book rate' }, { label: 'Next appt' }, { label: 'Last update' }]}
                    rows={sd.reps.map(x => ({ cells: [
                      <span key="n" style={{ fontWeight: 600, color: x.name === NO_REP ? BIGBOARD.inkSubtle : BIGBOARD.ink }}>{x.name}</span>,
                      srcNum(x.leads, 'in', 'rep', x.name), x.contacted, srcNum(x.set, 'set', 'rep', x.name), x.upcoming,
                      srcNum(x.sat - x.booked, 'pnb', 'rep', x.name), srcNum(x.noShows, 'noshow', 'rep', x.name), srcNum(x.booked, 'booked', 'rep', x.name),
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
          <div style={{ width: 'min(1500px, 100%)' }}>
            <BBCard
              title={<span style={{ fontWeight: 700 }}>{drillTitle(drill)} <span style={{ color: BIGBOARD.inkSubtle, fontWeight: 500 }}>({drillRows.length})</span></span>}
              titleRight={<span style={{ display: 'inline-flex', gap: 12, alignItems: 'center' }}><SalesOpsUnlock unlocked={!!contacts} /><span style={{ fontSize: 12, color: BIGBOARD.inkSubtle }}>{drill.scope === 'qtd' ? `Quarter to date, ${fmtRange(r.qtdRange.start, r.qtdRange.end)}` : fmtRange(range.start, range.end)}</span><Pill href={href({})} active={false}>Close</Pill></span>}
              noPad
            >
              {drillRows.length ? (
                <BBTable
                  compact
                  headers={[...(drillRows.some(x => x.row) ? [{ label: 'Check row' }] : []), { label: 'Lead' }, ...(contacts ? [{ label: 'Address', align: 'left' as const }] : []), { label: 'Lead source' }, { label: 'Appt source' }, { label: 'Set by' }, { label: 'Worked by' }, { label: 'Came in' }, { label: 'Last activity' }, { label: 'Set' }, { label: 'Appointment' }, { label: 'Result' }, { label: 'Notes' }, { label: 'Closer' }, { label: 'Booked' }, { label: 'State' }]}
                  rows={drillRows.map(x => ({ cells: [
                    ...(drillRows.some(y => y.row) ? [x.row ?? '–'] : []),
                    <span key="i" style={{ fontFamily: BIGBOARD.fontMono, fontSize: 12 }}>{x.id}</span>,
                    ...(contacts ? [<span key="a" style={{ whiteSpace: 'normal', display: 'inline-block', minWidth: 180 }}>{fmtAddress(contacts.get(x.id))}</span>] : []),
                    x.leadSource, x.apptSource, x.setter ?? "–", x.rep, x.received, x.lastTouch ?? '–', x.setDay ?? '–', x.apptAt ? mdt(x.apptAt, true) : x.apptDay ?? '–', x.disposition, x.reason ?? '–', x.closer ?? '–', x.booked ?? '–', x.state ?? '–',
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
