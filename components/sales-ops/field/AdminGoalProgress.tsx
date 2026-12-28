'use client';

// Plot / this week's progress against the company goals. Shown on Today and,
// in big type, on the office wallboard. Numbers come from useField().stats
// through companyTotals so every screen agrees.

import { FIELD } from '../../../lib/sales-ops/reporting-design';
import { useField } from './FieldStore';
import { companyTotals, fmtGoal, goalLines, rangeBounds, weekPace } from './AdminShared';
import { Empty } from './ui';

export default function AdminGoalProgress({ big = false }: { big?: boolean }) {
  const { state, stats, today } = useField();
  const [from, to] = rangeBounds('week', today);
  const done = companyTotals(stats, state.users, from, to);
  const pace = weekPace(today);
  const lines = goalLines(state.goals.company, done, pace);

  if (lines.length === 0) return <Empty>No weekly goals set yet. Add them in Admin, Goals.</Empty>;

  return (
    <div style={{ display: 'grid', gridTemplateColumns: big ? 'repeat(auto-fit, minmax(min(100%, 170px), 1fr))' : 'repeat(auto-fill, minmax(min(100%, 200px), 1fr))', gap: big ? 'clamp(16px, 2vw, 40px)' : 10 }}>
      {lines.map(l => {
        const pct = Math.min(1, l.pct);
        const behind = l.pct < l.pace * 0.85;
        const color = l.pct >= 1 ? FIELD.good : behind ? FIELD.warn : FIELD.accent;
        return (
          <div key={l.key} style={{ background: big ? 'transparent' : FIELD.surface, border: big ? 'none' : `1px solid ${FIELD.line}`, borderRadius: FIELD.radiusCard, padding: big ? 0 : '12px 14px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
              <span style={{ fontSize: big ? 'clamp(16px, 1.5vw, 30px)' : 13, color: FIELD.inkBody }}>{l.label}</span>
              <span style={{ fontSize: big ? 'clamp(13px, 1.1vw, 22px)' : 12, color: FIELD.inkMuted, fontFamily: FIELD.fontMono }}>{Math.round(l.pct * 100)}%</span>
            </div>
            <div style={{ fontFamily: FIELD.fontMono, fontVariantNumeric: 'tabular-nums', fontSize: big ? 'clamp(30px, 3.2vw, 68px)' : 22, lineHeight: 1.1, whiteSpace: 'nowrap', margin: big ? '6px 0 12px' : '4px 0 8px', color: FIELD.ink }}>
              {fmtGoal(l.key, l.done)}<span style={{ fontSize: big ? 'clamp(15px, 1.4vw, 28px)' : 13, color: FIELD.inkMuted }}> / {fmtGoal(l.key, l.goal)}</span>
            </div>
            <div style={{ position: 'relative', height: big ? 14 : 6, background: FIELD.surfaceSub }} aria-hidden>
              <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${pct * 100}%`, background: color }} />
              <div title="Where we should be by today" style={{ position: 'absolute', top: big ? -6 : -3, bottom: big ? -6 : -3, left: `calc(${l.pace * 100}% - 1px)`, width: 2, background: FIELD.ink, opacity: 0.6 }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}
