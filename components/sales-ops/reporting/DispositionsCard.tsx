// Lead dispositions: where every lead in the view ended up, next to quarter to
// date, plus appointment and close ratios for both. Server component.

import type { ReactNode } from 'react';
import { BBCard, BBHelpIcon } from './primitives';
import { BIGBOARD } from '../../../lib/sales-ops/reporting-design';
import { DISPOSITIONS } from '../../../lib/sales-ops/lead-tracker';
import { fmtRange } from '../../../lib/sales-ops/windows';
import type { Disposition, DispositionRow, Range } from '../../../lib/sales-ops/lead-tracker';

const COLOR: Record<Disposition, string> = {
  Booked: BIGBOARD.good,
  Scheduled: BIGBOARD.accent,
  Interested: BIGBOARD.accentAlt,
  'Not interested': BIGBOARD.warnAlt,
  Unqualified: BIGBOARD.lnHvac,
  Other: BIGBOARD.lineHi,
};
const pctFmt = (v: number | null) => (v == null ? '–' : `${Math.round(v * 100)}%`);
const share = (n: number, total: number) => (total ? n / total : null);

function MixBar({ set }: { set: DispositionRow }) {
  if (!set.total) return <div style={{ height: 14, borderRadius: 3, background: BIGBOARD.surfaceSub }} />;
  return (
    <div style={{ display: 'flex', height: 14, borderRadius: 3, overflow: 'hidden', background: BIGBOARD.surfaceSub }} role="img"
      aria-label={DISPOSITIONS.map(d => `${d.id} ${set.counts[d.id]}`).join(', ')}>
      {DISPOSITIONS.map(d => set.counts[d.id] > 0 && (
        <div key={d.id} title={`${d.id}: ${set.counts[d.id]}`} style={{ width: `${(set.counts[d.id] / set.total) * 100}%`, background: COLOR[d.id] }} />
      ))}
    </div>
  );
}

function Ratio({ label, help, view, qtd }: { label: string; help: string; view: number | null; qtd: number | null }) {
  const diff = view != null && qtd != null ? Math.round((view - qtd) * 100) : null;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 150 }}>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, color: BIGBOARD.inkBody }}>
        {label}<BBHelpIcon tooltip={help} />
      </span>
      <span style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
        <span style={{ fontFamily: BIGBOARD.fontMono, fontSize: 26, fontWeight: 700, color: BIGBOARD.ink }}>{pctFmt(view)}</span>
        <span style={{ fontSize: 12, color: BIGBOARD.inkSubtle }}>
          {pctFmt(qtd)} QTD
          {diff !== null && diff !== 0 && (
            <span style={{ marginLeft: 6, fontWeight: 700, color: diff > 0 ? BIGBOARD.good : BIGBOARD.bad }}>
              {diff > 0 ? `+${diff}` : diff} pts
            </span>
          )}
        </span>
      </span>
    </div>
  );
}

// Count with its share of all leads underneath.
function Count({ n, total, bold, link }: { n: number; total: number; bold?: boolean; link: ReactNode }) {
  return (
    <span style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'flex-end', lineHeight: 1.2 }}>
      <span style={{ fontWeight: bold ? 700 : 400 }}>{link}</span>
      <span style={{ fontSize: 11, color: BIGBOARD.inkSubtle }}>{pctFmt(share(n, total))}</span>
    </span>
  );
}

function Col({ children, w }: { children?: ReactNode; w?: number }) {
  return <span style={{ width: w ?? 64, textAlign: 'right', fontFamily: BIGBOARD.fontMono, fontSize: 13, flexShrink: 0 }}>{children}</span>;
}

// Makes a count a link to the leads behind it (the page's drill), or a muted 0.
type Num = (v: number, metric: string, dim: 'all', id: string, scope?: 'view' | 'qtd') => ReactNode;

export default function DispositionsCard({ view, qtd, qtdRange, countBy, num }: { view: DispositionRow; qtd: DispositionRow; qtdRange: Range; countBy: 'received' | 'updated'; num: Num }) {
  return (
    <BBCard
      title={
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          Dispositions
          <BBHelpIcon tooltip={`Where every lead landed (the six always add up to In), counted by ${countBy === 'updated' ? 'the last time anything happened to it' : 'the day it came in'}. Quarter to date runs from the start of the quarter to the end of this view.`} />
        </span>
      }
      titleRight={`QTD = ${fmtRange(qtdRange.start, qtdRange.end)}`}
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 32, alignItems: 'flex-start' }}>
        {/* Mix: one line per disposition, view vs QTD */}
        <div style={{ flex: '1 1 420px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '84px 1fr', gap: '6px 10px', alignItems: 'center', fontSize: 12, color: BIGBOARD.inkSubtle }}>
            <span>This view</span><MixBar set={view} />
            <span>QTD</span><MixBar set={qtd} />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', marginTop: 4 }}>
            <div style={{ display: 'flex', gap: 8, padding: '0 0 6px', fontSize: 12, color: BIGBOARD.inkSubtle, borderBottom: `1px solid ${BIGBOARD.line}` }}>
              <span style={{ flex: 1 }} />
              <Col w={76}>This view</Col><Col w={76}>QTD</Col>
            </div>
            {DISPOSITIONS.map(d => (
              <div key={d.id} style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '6px 0', borderBottom: `1px solid ${BIGBOARD.lineLight}`, color: BIGBOARD.ink }}>
                <span style={{ flex: 1, display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 14, minWidth: 0 }}>
                  <span aria-hidden style={{ width: 10, height: 10, borderRadius: 2, background: COLOR[d.id], flexShrink: 0 }} />
                  <span>{d.label}</span>
                  <BBHelpIcon tooltip={d.help} />
                </span>
                <Col w={76}><Count n={view.counts[d.id]} total={view.total} bold link={num(view.counts[d.id], `disp:${d.id}`, 'all', 'all')} /></Col>
                <Col w={76}><Count n={qtd.counts[d.id]} total={qtd.total} link={num(qtd.counts[d.id], `disp:${d.id}`, 'all', 'all', 'qtd')} /></Col>
              </div>
            ))}
            <div style={{ display: 'flex', gap: 8, padding: '8px 0 0', fontWeight: 700, color: BIGBOARD.ink }}>
              <span style={{ flex: 1, fontSize: 14 }}>All leads</span>
              <Col w={76}>{num(view.total, 'in', 'all', 'all')}</Col><Col w={76}>{num(qtd.total, 'in', 'all', 'all', 'qtd')}</Col>
            </div>
          </div>
        </div>

        {/* Ratios */}
        <div style={{ flex: '0 1 220px', display: 'flex', flexDirection: 'column', gap: 18, paddingTop: 4 }}>
          <Ratio label="Set rate" help="Appointment set ÷ In." view={view.apptRatio} qtd={qtd.apptRatio} />
          <Ratio label="Book rate" help="Booked ÷ Pitched." view={view.bookRatio} qtd={qtd.bookRatio} />
        </div>
      </div>
    </BBCard>
  );
}
