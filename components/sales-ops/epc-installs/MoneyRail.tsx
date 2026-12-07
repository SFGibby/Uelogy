// Money rail: sits above every EPC Installs sub-tab so the dollar picture
// is the first thing you see no matter which tab you're on.
//   Hero:  this week landed vs projected, with a fill bar.
//   Tiles: last week vs plan, month to date vs plan, next week on the
//          calendar, IC-onward pipeline value, dollars in workable holds.

import { BIGBOARD } from '../../../lib/sales-ops/reporting-design';
import { epcMoneySnapshot } from '../../../lib/sales-ops/epc-money';

function money(n: number): string {
  const abs = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000) return `${sign}$${(abs / 1_000).toFixed(abs >= 100_000 ? 0 : 1)}K`;
  return `${sign}$${Math.round(abs)}`;
}

function pct(a: number, b: number): number {
  return b > 0 ? Math.round((a / b) * 100) : 0;
}

const LABEL: React.CSSProperties = {
  fontFamily: BIGBOARD.fontSans, fontSize: 10.5, fontWeight: 700, letterSpacing: '0.08em',
  textTransform: 'uppercase', color: BIGBOARD.inkSubtle,
};
const SUB: React.CSSProperties = {
  fontFamily: BIGBOARD.fontSans, fontSize: 11.5, color: BIGBOARD.inkBody, marginTop: 4,
};

function Tile({ label, value, sub, tone }: { label: string; value: string; sub: React.ReactNode; tone?: 'good' | 'bad' | 'warn' }) {
  const color = tone === 'good' ? BIGBOARD.good : tone === 'bad' ? BIGBOARD.bad : tone === 'warn' ? BIGBOARD.warnAlt : BIGBOARD.ink;
  return (
    <div style={{ padding: '14px 18px', borderLeft: `1px solid ${BIGBOARD.line}`, minWidth: 0 }}>
      <div style={LABEL}>{label}</div>
      <div style={{ fontFamily: BIGBOARD.fontMono, fontSize: 22, fontWeight: 700, color, marginTop: 6, letterSpacing: '-0.01em' }}>{value}</div>
      <div style={SUB}>{sub}</div>
    </div>
  );
}

export default function MoneyRail() {
  const s = epcMoneySnapshot();
  const tw = s.thisWeek;
  const fill = Math.min(pct(tw.landed, tw.projected), 100);
  const lwVsPlan = s.lastWeek?.plan ? s.lastWeek.landed - s.lastWeek.plan : null;
  const mtdVsPlan = s.monthToDate.plan > 0 ? s.monthToDate.landed - s.monthToDate.plan : null;

  return (
    <div style={{ padding: '16px 32px 0' }}>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(300px, 1.6fr) repeat(5, minmax(0, 1fr))',
          background: BIGBOARD.surface,
          border: `1px solid ${BIGBOARD.lineHi}`,
          borderTop: `3px solid ${BIGBOARD.accent}`,
          borderRadius: BIGBOARD.radiusCard,
          boxShadow: BIGBOARD.shadowCard,
        }}
      >
        {/* Hero: this week */}
        <div style={{ padding: '14px 20px' }}>
          <div style={LABEL}>This week · {tw.label} · {tw.range}</div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginTop: 6 }}>
            <span style={{ fontFamily: BIGBOARD.fontMono, fontSize: 34, fontWeight: 700, color: BIGBOARD.accent, letterSpacing: '-0.02em' }}>
              {money(tw.landed)}
            </span>
            <span style={{ fontFamily: BIGBOARD.fontSans, fontSize: 13, color: BIGBOARD.inkBody }}>
              landed of <b style={{ fontFamily: BIGBOARD.fontMono, color: BIGBOARD.ink }}>{money(tw.projected)}</b> projected
            </span>
          </div>
          <div style={{ height: 8, background: BIGBOARD.surfaceSub, borderRadius: 4, marginTop: 10, overflow: 'hidden' }}>
            <div style={{ width: `${fill}%`, height: '100%', background: BIGBOARD.accent, borderRadius: 4 }} />
          </div>
          <div style={{ ...SUB, display: 'flex', justifyContent: 'space-between' }}>
            <span>{tw.installs} of {tw.projectedInstalls} installs · {fill}%</span>
            <span style={{ color: tw.pushAdds < 0 ? BIGBOARD.bad : tw.pushAdds > 0 ? BIGBOARD.good : BIGBOARD.inkSubtle }}>
              Push adds {tw.pushAdds >= 0 ? '+' : ''}{money(tw.pushAdds)}
            </span>
          </div>
        </div>

        <Tile
          label={s.lastWeek ? `Last week · ${s.lastWeek.label}` : 'Last week'}
          value={money(s.lastWeek?.landed ?? 0)}
          tone={lwVsPlan === null ? undefined : lwVsPlan >= 0 ? 'good' : 'bad'}
          sub={s.lastWeek?.plan
            ? <>vs plan {money(s.lastWeek.plan)} · <b>{lwVsPlan! >= 0 ? '+' : ''}{money(lwVsPlan!)}</b></>
            : 'no plan on file'}
        />
        <Tile
          label="Month to date"
          value={money(s.monthToDate.landed)}
          tone={mtdVsPlan === null ? undefined : mtdVsPlan >= 0 ? 'good' : 'bad'}
          sub={s.monthToDate.plan > 0
            ? <>{pct(s.monthToDate.landed, s.monthToDate.plan)}% of {money(s.monthToDate.plan)} plan</>
            : s.monthToDate.weeks.join(', ')}
        />
        <Tile
          label={s.nextWeek ? `Next week · ${s.nextWeek.label}` : 'Next week'}
          value={money(s.nextWeek?.scheduled ?? 0)}
          tone={s.nextWeek && s.nextWeek.scheduled === 0 ? 'warn' : undefined}
          sub={s.nextWeek && s.nextWeek.installs > 0 ? `${s.nextWeek.installs} installs on the calendar` : 'nothing scheduled yet'}
        />
        <Tile
          label="Pipeline · IC onward"
          value={money(s.pipeline.total)}
          sub={<>{s.pipeline.jobs} jobs · EPC {money(s.pipeline.epc)} · HVAC {money(s.pipeline.hvac)}</>}
        />
        <Tile
          label="Stuck in holds"
          value={money(s.holds.workableValue)}
          tone="warn"
          sub={`${s.holds.workableJobs} workable jobs to recover`}
        />
      </div>
    </div>
  );
}
