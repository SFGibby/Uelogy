// /pullthrough -- closer pullthrough on 2026 signed deals. Standalone: no Sales Ops
// menu or links out, so the link can be sent to someone on its own.
// Data: lib/sales-ops/closer-pullthrough.json (WIN export, rep-level counts only).
// Closers sit in the top box (PullthroughBoard: click-to-sort, min-signed stepper).
// Channel is a URL param so a link or screenshot matches what you see.

import { BBCard, BBTable } from '../../components/sales-ops/reporting/primitives';
import { Head } from '../../components/sales-ops/reporting/page-bits';
import { FilterRow, ParamButton } from '../../components/sales-ops/reporting/WindowBar';
import StateSelect from '../../components/sales-ops/reporting/StateSelect';
import PullthroughBoard from '../../components/sales-ops/reporting/PullthroughBoard';
import AreaUnlock from '../../components/sales-ops/reporting/AreaUnlock';
import { isAreaAuthed } from '../../lib/area-auth';
import { unlockPullthrough } from './actions';
import { BIGBOARD } from '../../lib/sales-ops/reporting-design';
import { PT_ASOF, PT_CHANNELS, repRows, monthRows, stateOptions, topReps } from '../../lib/sales-ops/closer-pullthrough';
import type { Channel } from '../../lib/sales-ops/closer-pullthrough';

export const dynamic = 'force-dynamic';

interface PageProps {
  searchParams: Promise<{ ch?: string; st?: string; inactive?: string }>;
}

const pct = (v: number) => `${(v * 100).toFixed(1)}%`;
const n = (v: number) => v.toLocaleString('en-US');
const md = (iso: string) => (iso ? `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}` : '–');
const monthName = (ym: string) => new Date(`${ym}-15T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC', ...(ym.startsWith('2026') ? {} : { year: 'numeric' }) });
const chName = (c: string) => (c === 'SolRite' ? 'Solrite' : c);

export default async function PullthroughPage({ searchParams }: PageProps) {
  // Locked with its own password (lib/area-auth.ts), separate from the site login.
  if (!(await isAreaAuthed('pullthrough'))) return <AreaUnlock title="Closer pullthrough" action={unlockPullthrough} />;
  const p = await searchParams;
  const ch: Channel | 'all' = (PT_CHANNELS as string[]).includes(p.ch ?? '') ? (p.ch as Channel) : 'all';
  const inactive = p.inactive === '1';
  const states = stateOptions(ch, inactive);
  const st = states.some(o => o.code === p.st) ? p.st! : 'all';
  const top = topReps(ch, st);
  const months = monthRows(ch, st);

  const header = (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16, flexWrap: 'wrap' }}>
      <div>
        <div style={{ fontSize: 17, fontWeight: 700, letterSpacing: '0.04em', textTransform: 'uppercase', color: BIGBOARD.ink }}>Closer pullthrough</div>
        <div style={{ fontSize: 13, color: BIGBOARD.inkSubtle, marginTop: 4 }}>
          Contracts signed in 2026{ch !== 'all' ? `, ${chName(ch)}` : ''}{st !== 'all' ? `, ${st} only` : ''}. Installed in 2026 divided by signed in 2026. Data as of {md(PT_ASOF)}.
        </div>
      </div>
      <FilterRow title="Channel">
        <ParamButton param="ch" value={null} active={ch === 'all'}>All</ParamButton>
        {PT_CHANNELS.map(c => <ParamButton key={c} param="ch" value={c} active={ch === c}>{chName(c)}</ParamButton>)}
        <StateSelect value={st} options={states} />
      </FilterRow>
    </div>
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 28, fontFamily: BIGBOARD.fontSans }}>
      <PullthroughBoard key={`${ch}|${st}`} reps={repRows(ch, st)} header={header} inactive={inactive} />

      <BBCard title={<Head label={`Top ${top.length} active closers${st !== 'all' ? ` in ${st}` : ''}`} help="Reps with 5 or more deals signed in 2026 who sold in the last 60 days and are not deactivated in Enzy, ranked by pullthrough. Numbers follow the channel and state picked above; reps with no deals there drop off. Tap a number to call." />} noPad>
        <BBTable
          compact
          headers={[{ label: '#' }, { label: 'Rep', align: 'left' }, { label: 'Team', align: 'left' }, { label: 'Signed' }, { label: 'Installs' }, { label: 'Pullthrough' }, { label: 'Last sold' }, { label: 'Phone' }]}
          rows={top.map((r, i) => ({
            cells: [
              <span key="i" style={{ color: BIGBOARD.inkSubtle }}>{i + 1}</span>,
              <span key="r" style={{ fontWeight: 600 }}>{r.rep}</span>,
              <span key="t" style={{ color: BIGBOARD.inkSubtle }}>{r.team || '–'}</span>,
              n(r.signed), n(r.installed), <span key="p" style={{ fontWeight: 700 }}>{pct(r.pt)}</span>, md(r.last),
              r.phone
                ? <a key="ph" href={`tel:${r.phone.replace(/[^0-9+]/g, '')}`} style={{ color: BIGBOARD.accent, textDecoration: 'none', whiteSpace: 'nowrap' }}>{r.phone}</a>
                : <span key="ph" style={{ color: BIGBOARD.inkSubtle }}>Not in Enzy</span>,
            ],
          }))}
        />
      </BBCard>

      <BBCard title={<Head label="By month signed" help="Each month's deals and where they are now. Recent months are low because those deals haven't had time to install. Not affected by min signed." />} noPad>
        <BBTable
          compact
          headers={[{ label: 'Signed in' }, { label: 'Signed' }, { label: 'Installed' }, { label: 'Active' }, { label: 'Cancelled' }, { label: 'Pullthrough' }]}
          rows={months.map(m => ({ cells: [monthName(m.month), n(m.signed), n(m.installed), n(m.active), n(m.cancelled), pct(m.pt)] }))}
        />
      </BBCard>

      <div style={{ fontSize: 12, color: BIGBOARD.inkSubtle }}>
        Source: WIN bookings (Direct, 3rd Party, Solrite) as of {md(PT_ASOF)}. Reps are grouped by name across channels. Solrite deals are dated by entry date. HVAC and deals with no rep are left out.
      </div>
    </div>
  );
}
