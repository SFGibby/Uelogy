// Money rail: sits above every EPC Installs sub-tab so the dollar picture
// is the first thing you see no matter which tab you're on.
//   Hero:  this week landed, on one bar with markers for Scheduled, Push
//          Goal (scheduled + push adds), Company Goal and Run Rate.
//   Tiles: last week vs run rate, month to date vs run rate, next week on
//          the calendar, dollars in workable holds.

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
      <div style={{ fontFamily: BIGBOARD.fontMono, fontSize: 22, fontWeight: 700, color, marginTop: 6, letterSpacing: '-0.01em', fontVariantNumeric: 'tabular-nums' }}>{value}</div>
      <div style={SUB}>{sub}</div>
    </div>
  );
}

function Marker({ at, max, label, value, color, dashed }: { at: number; max: number; label: string; value: string; color: string; dashed?: boolean }) {
  const left = Math.min((at / max) * 100, 100);
  return (
    <div
      title={`${label}: ${value}`}
      style={{ position: 'absolute', left: `${left}%`, top: -4, bottom: -4, width: 0, borderLeft: `2px ${dashed ? 'dashed' : 'solid'} ${color}` }}
    />
  );
}

function Legend({ color, label, value, dashed }: { color: string; label: string; value: string; dashed?: boolean }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, whiteSpace: 'nowrap' }}>
      <span style={{ width: 0, height: 10, borderLeft: `2px ${dashed ? 'dashed' : 'solid'} ${color}` }} />
      <span style={{ color: BIGBOARD.inkSubtle }}>{label}</span>
      <b style={{ fontFamily: BIGBOARD.fontMono, color: BIGBOARD.ink, fontVariantNumeric: 'tabular-nums' }}>{value}</b>
    </span>
  );
}

export default function MoneyRail() {
  const s = epcMoneySnapshot();
  const tw = s.thisWeek;
  const max = Math.max(tw.runRate, tw.pushGoal, tw.companyGoal ?? 0, tw.landed, 1) * 1.04;
  const gapWithPush = tw.pushGoal - tw.runRate;
  const lwGap = s.lastWeek ? s.lastWeek.landed - s.lastWeek.runRate : null;
  const mtdGap = s.monthToDate.landed - s.monthToDate.runRate;

  return (
    <div style={{ padding: '16px 32px 0' }}>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(380px, 2fr) repeat(4, minmax(0, 1fr))',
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
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginTop: 6, flexWrap: 'wrap' }}>
            <span style={{ fontFamily: BIGBOARD.fontMono, fontSize: 34, fontWeight: 700, color: BIGBOARD.accent, letterSpacing: '-0.02em', fontVariantNumeric: 'tabular-nums' }}>
              {money(tw.landed)}
            </span>
            <span style={{ fontFamily: BIGBOARD.fontSans, fontSize: 13, color: BIGBOARD.inkBody }}>
              landed · {tw.installs} of {tw.pushGoalInstalls} installs
            </span>
          </div>

          {/* One bar, every target on it */}
          <div style={{ position: 'relative', height: 10, background: BIGBOARD.surfaceSub, borderRadius: 5, marginTop: 12 }}>
            <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${Math.min((tw.pushGoal / max) * 100, 100)}%`, background: BIGBOARD.chipBg.acc, borderRadius: 5 }} />
            <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${Math.min((tw.landed / max) * 100, 100)}%`, background: BIGBOARD.accent, borderRadius: 5 }} />
            <Marker at={tw.pushGoal} max={max} label="Push goal" value={money(tw.pushGoal)} color={BIGBOARD.accentHi} />
            {tw.companyGoal !== null && <Marker at={tw.companyGoal} max={max} label="Company goal" value={money(tw.companyGoal)} color={BIGBOARD.good} />}
            <Marker at={tw.runRate} max={max} label="Run rate" value={money(tw.runRate)} color={BIGBOARD.ink} dashed />
          </div>

          <div style={{ ...SUB, display: 'flex', gap: 14, flexWrap: 'wrap', marginTop: 9 }}>
            <Legend color={BIGBOARD.accentHi} label="Push goal" value={money(tw.pushGoal)} />
            <Legend color={BIGBOARD.good} label="Company goal" value={tw.companyGoal === null ? 'not set' : money(tw.companyGoal)} />
            <Legend color={BIGBOARD.ink} label="Run rate" value={money(tw.runRate)} dashed />
          </div>
          <div style={{ ...SUB, marginTop: 6 }}>
            Scheduled {money(tw.scheduled)}
            <span style={{ color: tw.pushAdds < 0 ? BIGBOARD.bad : tw.pushAdds > 0 ? BIGBOARD.good : BIGBOARD.inkSubtle }}>
              {' '}{tw.pushAdds >= 0 ? '+' : ''}{money(tw.pushAdds)} push adds
            </span>
            {' · '}
            <b style={{ color: gapWithPush >= 0 ? BIGBOARD.good : BIGBOARD.bad }}>
              {gapWithPush >= 0 ? '+' : ''}{money(gapWithPush)} vs run rate with push
            </b>
          </div>
        </div>

        <Tile
          label={s.lastWeek ? `Last week · ${s.lastWeek.label}` : 'Last week'}
          value={money(s.lastWeek?.landed ?? 0)}
          tone={lwGap === null ? undefined : lwGap >= 0 ? 'good' : 'bad'}
          sub={s.lastWeek
            ? <>{pct(s.lastWeek.landed, s.lastWeek.runRate)}% of run rate · <b>{lwGap! >= 0 ? '+' : ''}{money(lwGap!)}</b></>
            : 'no data'}
        />
        <Tile
          label="Month to date"
          value={money(s.monthToDate.landed)}
          tone={mtdGap >= 0 ? 'good' : 'bad'}
          sub={<>{pct(s.monthToDate.landed, s.monthToDate.runRate)}% of {money(s.monthToDate.runRate)} run rate ({s.monthToDate.weeks.join(', ')})</>}
        />
        <Tile
          label={s.nextWeek ? `Next week · ${s.nextWeek.label}` : 'Next week'}
          value={money(s.nextWeek?.scheduled ?? 0)}
          tone={s.nextWeek && s.nextWeek.scheduled === 0 ? 'warn' : undefined}
          sub={s.nextWeek && s.nextWeek.installs > 0 ? `${s.nextWeek.installs} installs on the calendar` : 'nothing scheduled yet'}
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
