// Money snapshot for the EPC Installs section. One place that answers
// "how much money is coming through right now": this week landed vs
// push goal vs company goal vs run rate, last week and month to date vs
// run rate, next week on the calendar, and dollars sitting in workable holds.
//
// Reads the mock week data + Ashley's ops tabs. When Merdeka wires up,
// only the inputs change; the math stays here.

import { MOCK_EPC_INSTALL_WEEKS, totalsFor, type EpcWeek } from './fake-epc-installs-data';
import { PIPELINE_REV_PER_INSTALL, HOLD_TRACKER_SUMMARY } from './fake-epc-ops-data';

// Run Rate: the overarching weekly install revenue target ($615k/wk on
// Ashley's sheet). We won't hit it, but every number is measured against it.
export const RUN_RATE_WEEKLY = 615_000;

// Company install goal per week. Not set yet; changes only by request.
export const COMPANY_INSTALL_GOAL_WEEKLY: number | null = null;

export function isoWeekKey(d: Date): string {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  const wk = Math.ceil(((t.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${t.getUTCFullYear()}-W${String(wk).padStart(2, '0')}`;
}

// Current week by calendar; if we have no data for it, fall back to the
// latest week that has any installs recorded.
export function currentEpcWeek(today = new Date()): EpcWeek {
  const key = isoWeekKey(today);
  const hit = MOCK_EPC_INSTALL_WEEKS.find(w => w.iso_week === key);
  if (hit) return hit;
  const withActuals = MOCK_EPC_INSTALL_WEEKS.filter(w => w.rows.some(r => r.actual_installed > 0));
  return withActuals[withActuals.length - 1] ?? MOCK_EPC_INSTALL_WEEKS[0];
}

export interface EpcMoneySnapshot {
  thisWeek: {
    label: string; range: string; landed: number; scheduled: number; pushAdds: number;
    pushGoal: number; installs: number; pushGoalInstalls: number;
    runRate: number; companyGoal: number | null;
  };
  lastWeek: { label: string; landed: number; runRate: number } | null;
  monthToDate: { landed: number; runRate: number; weeks: string[] };
  nextWeek: { label: string; scheduled: number; installs: number } | null;
  holds: { workableJobs: number; workableValue: number };
}

export function epcMoneySnapshot(today = new Date()): EpcMoneySnapshot {
  const cur = currentEpcWeek(today);
  const idx = MOCK_EPC_INSTALL_WEEKS.indexOf(cur);
  const curT = totalsFor(cur);

  const prev = idx > 0 ? MOCK_EPC_INSTALL_WEEKS[idx - 1] : null;
  const next = idx >= 0 && idx < MOCK_EPC_INSTALL_WEEKS.length - 1 ? MOCK_EPC_INSTALL_WEEKS[idx + 1] : null;

  // Month to date: every week up to and including this one that touches
  // the current month (a week counts if it ends in this month).
  const month = today.getMonth();
  const mtdWeeks = MOCK_EPC_INSTALL_WEEKS.slice(0, idx + 1).filter(w => {
    const end = w.date_range.split('-')[1]?.trim() ?? '';
    const m = Number(end.split('/')[0]) - 1;
    return m === month;
  });
  const mtdLanded = mtdWeeks.reduce((s, w) => s + totalsFor(w).actual_revenue, 0);

  const workable = HOLD_TRACKER_SUMMARY.reduce((s, r) => s + r.workable, 0);

  return {
    thisWeek: {
      label: cur.week_label, range: cur.date_range,
      landed: curT.actual_revenue,
      scheduled: curT.projected_revenue,
      pushAdds: curT.push_add_revenue,
      pushGoal: curT.potential_revenue,
      installs: curT.actual,
      pushGoalInstalls: curT.potential,
      runRate: RUN_RATE_WEEKLY,
      companyGoal: COMPANY_INSTALL_GOAL_WEEKLY,
    },
    lastWeek: prev ? { label: prev.week_label, landed: totalsFor(prev).actual_revenue, runRate: RUN_RATE_WEEKLY } : null,
    monthToDate: { landed: mtdLanded, runRate: RUN_RATE_WEEKLY * mtdWeeks.length, weeks: mtdWeeks.map(w => w.week_label) },
    nextWeek: next ? { label: next.week_label, scheduled: totalsFor(next).potential_revenue, installs: totalsFor(next).potential } : null,
    holds: { workableJobs: workable, workableValue: workable * PIPELINE_REV_PER_INSTALL.EPC },
  };
}
