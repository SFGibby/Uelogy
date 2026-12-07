// Money snapshot for the EPC Installs section. One place that answers
// "how much money is coming through right now": this week landed vs
// projected, last week vs plan, month to date, next week on the calendar,
// pipeline value, and dollars sitting in workable holds.
//
// Reads the mock week data + Ashley's ops tabs. When Merdeka wires up,
// only the inputs change; the math stays here.

import { MOCK_EPC_INSTALL_WEEKS, totalsFor, type EpcWeek } from './fake-epc-installs-data';
import {
  Q4_PLAN, EPC_REMAINING_Q, HVAC_PIPELINE, PIPELINE_REV_PER_INSTALL, HOLD_TRACKER_SUMMARY,
} from './fake-epc-ops-data';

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
  thisWeek: { label: string; range: string; landed: number; projected: number; pushAdds: number; installs: number; projectedInstalls: number };
  lastWeek: { label: string; landed: number; plan: number | null } | null;
  monthToDate: { landed: number; plan: number; weeks: string[] };
  nextWeek: { label: string; scheduled: number; installs: number } | null;
  pipeline: { epc: number; hvac: number; total: number; jobs: number };
  holds: { workableJobs: number; workableValue: number };
}

function planFor(label: string): number | null {
  return Q4_PLAN.find(p => p.work_week === label)?.total_revenue ?? null;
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
  const mtdPlan = mtdWeeks.reduce((s, w) => s + (planFor(w.week_label) ?? 0), 0);

  const icOnwardJobs = EPC_REMAINING_Q.reduce(
    (s, r) => s + r.ic_approved + r.permit_submitted + r.permit_received + r.pending_upgrade + r.rts + r.scheduled, 0);
  const pipeEpc = icOnwardJobs * PIPELINE_REV_PER_INSTALL.EPC;
  const pipeHvac = HVAC_PIPELINE.total * PIPELINE_REV_PER_INSTALL.HVAC;

  const workable = HOLD_TRACKER_SUMMARY.reduce((s, r) => s + r.workable, 0);

  return {
    thisWeek: {
      label: cur.week_label, range: cur.date_range,
      landed: curT.actual_revenue,
      projected: curT.potential_revenue,
      pushAdds: curT.push_add_revenue,
      installs: curT.actual,
      projectedInstalls: curT.potential,
    },
    lastWeek: prev ? { label: prev.week_label, landed: totalsFor(prev).actual_revenue, plan: planFor(prev.week_label) } : null,
    monthToDate: { landed: mtdLanded, plan: mtdPlan, weeks: mtdWeeks.map(w => w.week_label) },
    nextWeek: next ? { label: next.week_label, scheduled: totalsFor(next).potential_revenue, installs: totalsFor(next).potential } : null,
    pipeline: { epc: pipeEpc, hvac: pipeHvac, total: pipeEpc + pipeHvac, jobs: icOnwardJobs + HVAC_PIPELINE.total },
    holds: { workableJobs: workable, workableValue: workable * PIPELINE_REV_PER_INSTALL.EPC },
  };
}
