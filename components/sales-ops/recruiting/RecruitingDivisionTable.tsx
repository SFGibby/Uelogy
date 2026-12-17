'use client';

// Recruiting by division. The Goal column is the weekly new-recruit goal each
// Divisional sets, saved per ISO week. It is editable on a single-week view
// (This Week / Last Week); longer views add the weekly goals up.

import { useState } from 'react';
import { BBCard, BBTable, BBHelpIcon } from '../reporting/primitives';
import { ForecastCell } from '../bookings/ForecastTable';
import { BIGBOARD } from '../../../lib/sales-ops/reporting-design';
import type { DivisionRow } from '../../../lib/sales-ops/recruiting';

const signed = (v: number) => (v > 0 ? `+${v}` : `${v}`);
const dash = <span style={{ color: BIGBOARD.inkMuted }}>--</span>;

export default function RecruitingDivisionTable({
  rows,
  weekKey,
  rangeLabel,
}: {
  rows: DivisionRow[];
  weekKey: string | null; // set only when the view is exactly one week
  rangeLabel: string;
}) {
  const canEdit = !!weekKey;
  const [goals, setGoals] = useState<Map<string, number | null>>(new Map());

  const merged = rows.map(r => {
    const goal = goals.has(r.division) ? goals.get(r.division) ?? null : r.goal;
    return { ...r, goal, variance: goal === null ? null : r.newRecruits - goal };
  });
  const sum = (k: 'newRecruits' | 'stillActive') => merged.reduce((s, r) => s + r[k], 0);
  const sumN = (k: 'deactivated' | 'cleanup' | 'reactivated' | 'netChange' | 'headcount') => {
    const v = merged.map(r => r[k]).filter((x): x is number => x !== null);
    return v.length ? v.reduce((s, x) => s + x, 0) : null;
  };
  const hasCleanup = merged.some(r => r.cleanup);
  const withGoal = merged.filter(r => r.goal !== null);
  const totalGoal = withGoal.length ? withGoal.reduce((s, r) => s + (r.goal as number), 0) : null;
  const totalVar = totalGoal === null ? null : sum('newRecruits') - totalGoal;

  const tone = (v: number | null) =>
    v === null ? dash : <span style={{ color: v >= 0 ? BIGBOARD.good : BIGBOARD.bad, fontWeight: 700 }}>{signed(v)}</span>;
  const num = (v: number | null) => (v === null ? dash : v);

  return (
    <BBCard
      title={
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          Recruiting by Division
          <BBHelpIcon tooltip="New recruits = Enzy accounts created in the view. Still active = how many of those are active today. Goal is the weekly new-recruit goal each Divisional sets. Deactivated, Cleanup, Reactivated and Net change cover everyone in the division, not just new recruits. Active headcount is at the end of the last week in the view. Cleanup is a one-time Enzy cleanup of dormant accounts, kept out of Deactivated." />
        </span>
      }
      titleRight={rangeLabel}
      noPad
    >
      <div style={{ padding: '8px 16px 6px', borderBottom: `1px solid ${BIGBOARD.line}`, fontFamily: BIGBOARD.fontMono, fontSize: 11, color: BIGBOARD.inkBody, opacity: 0.8 }}>
        Variance = New recruits minus Goal.
        {weekKey
          ? (canEdit ? ' Click a goal to set it for this week.' : '')
          : ' Goals add up the weekly goals in this view. Pick This Week or Last Week to edit one.'}
      </div>
      <BBTable
        headers={[
          { label: 'Division' },
          { label: 'New recruits' },
          { label: 'Still active' },
          { label: 'Goal' },
          { label: 'Variance' },
          { label: 'Deactivated' },
          ...(hasCleanup ? [{ label: 'Cleanup' }] : []),
          { label: 'Reactivated' },
          { label: 'Net change' },
          { label: 'Active headcount' },
        ]}
        rows={[
          ...merged.map(r => ({
            cells: [
              <span key="d" style={{ fontWeight: 500, color: BIGBOARD.ink }}>{r.division}</span>,
              <span key="n" style={{ fontWeight: 700 }}>{r.newRecruits}</span>,
              r.stillActive,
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
                <span key="g" style={{ fontFamily: BIGBOARD.fontMono }}>{num(r.goal)}</span>
              ),
              tone(r.variance),
              num(r.deactivated),
              ...(hasCleanup ? [num(r.cleanup)] : []),
              num(r.reactivated),
              tone(r.netChange),
              num(r.headcount),
            ],
          })),
          {
            isTotal: true,
            cells: ['Total', sum('newRecruits'), sum('stillActive'), totalGoal ?? '--', tone(totalVar),
              num(sumN('deactivated')), ...(hasCleanup ? [num(sumN('cleanup'))] : []), num(sumN('reactivated')), tone(sumN('netChange')), num(sumN('headcount'))],
          },
        ]}
      />
    </BBCard>
  );
}
