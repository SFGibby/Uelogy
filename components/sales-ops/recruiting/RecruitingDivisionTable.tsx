'use client';

// Recruiting by division. The Goal column is the weekly recruiting goal each
// Divisional sets, saved per ISO week. It is editable on a single-week view
// (This Week / Last Week); longer views add the weekly goals up.

import { useState } from 'react';
import { BBCard, BBTable, BBHelpIcon } from '../reporting/primitives';
import { ForecastCell } from '../bookings/ForecastTable';
import { BIGBOARD } from '../../../lib/sales-ops/reporting-design';
import { useRole } from '../../../lib/sales-ops/auth';
import type { DivisionRow } from '../../../lib/sales-ops/recruiting';

const round1 = (n: number) => Math.round(n * 10) / 10;
const fmtVar = (v: number) => (v > 0 ? `+${v}` : `${v}`);

export default function RecruitingDivisionTable({
  rows,
  weekKey,
  rangeLabel,
}: {
  rows: DivisionRow[];
  weekKey: string | null; // set only when the view is exactly one week
  rangeLabel: string;
}) {
  const role = useRole();
  const canEdit = role === 'salesops' && !!weekKey;
  const [goals, setGoals] = useState<Map<string, number | null>>(new Map());

  const merged = rows.map(r => {
    const goal = goals.has(r.division) ? goals.get(r.division) ?? null : r.goal;
    return { ...r, goal, variance: goal === null ? null : round1(r.signed - goal) };
  });
  const sum = (k: 'newRecruits' | 'signed' | 'onboarded' | 'inOnboarding') => merged.reduce((s, r) => s + r[k], 0);
  const withGoal = merged.filter(r => r.goal !== null);
  const totalGoal = withGoal.length ? round1(withGoal.reduce((s, r) => s + (r.goal as number), 0)) : null;
  const totalVar = totalGoal === null ? null : round1(sum('signed') - totalGoal);

  const varCell = (v: number | null) =>
    v === null
      ? <span style={{ color: BIGBOARD.inkMuted }}>--</span>
      : <span style={{ color: v >= 0 ? BIGBOARD.good : BIGBOARD.bad, fontWeight: 700 }}>{fmtVar(v)}</span>;

  return (
    <BBCard
      title={
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          Recruiting by Division
          <BBHelpIcon tooltip="New recruits = docs sent in this view. Signed and Onboarded count by the day it happened. Goal is the weekly signed goal each Divisional sets. In onboarding is live right now: signed, not onboarded yet." />
        </span>
      }
      titleRight={rangeLabel}
      noPad
    >
      <div style={{ padding: '8px 16px 6px', borderBottom: `1px solid ${BIGBOARD.line}`, fontFamily: BIGBOARD.fontMono, fontSize: 11, color: BIGBOARD.inkBody, opacity: 0.8 }}>
        Variance = Signed minus Goal.
        {weekKey
          ? (canEdit ? ' Click a goal to set it for this week.' : '')
          : ' Goals add up the weekly goals in this view. Pick This Week or Last Week to edit one.'}
      </div>
      <BBTable
        headers={[
          { label: 'Division' },
          { label: 'New recruits' },
          { label: 'Signed' },
          { label: 'Onboarded' },
          { label: 'Goal' },
          { label: 'Variance' },
          { label: 'In onboarding' },
        ]}
        rows={[
          ...merged.map(r => ({
            cells: [
              <span key="d" style={{ fontWeight: 500, color: BIGBOARD.ink }}>{r.division}</span>,
              r.newRecruits,
              <span key="s" style={{ fontWeight: 600 }}>{r.signed}</span>,
              r.onboarded,
              weekKey ? (
                <ForecastCell
                  key="g"
                  scope="recruiting"
                  region={r.division}
                  windowKey={weekKey}
                  currentValue={r.goal}
                  canEdit={canEdit}
                  onSaved={(division, _w, _v, value) => setGoals(prev => new Map(prev).set(division, value))}
                />
              ) : (
                <span key="g" style={{ fontFamily: BIGBOARD.fontMono, color: r.goal === null ? BIGBOARD.inkMuted : BIGBOARD.inkBody }}>
                  {r.goal ?? '--'}
                </span>
              ),
              varCell(r.variance),
              r.inOnboarding,
            ],
          })),
          {
            isTotal: true,
            cells: ['Total', sum('newRecruits'), sum('signed'), sum('onboarded'), totalGoal ?? '--', varCell(totalVar), sum('inOnboarding')],
          },
        ]}
      />
    </BBCard>
  );
}
