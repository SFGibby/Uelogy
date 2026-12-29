// New organic leads per state per day (or per week on long views).
import { BBCard, BBTable } from './primitives';
import { Head, Empty } from './page-bits';
import { BIGBOARD } from '../../../lib/sales-ops/reporting-design';
import { intakeTable, INTAKE_THROUGH } from '../../../lib/sales-ops/organic-intake';

export default function OrganicIntakeCard({ range, rangeLabel }: { range: { start: string; end: string }; rangeLabel: string }) {
  const t = intakeTable(range);
  const zero = <span style={{ color: BIGBOARD.inkMuted }}>·</span>;
  return (
    <BBCard
      title={<Head label="New website leads by state" help="Every organic lead created in Merdeka, by the day it came in. Most website leads have no state on them; for those the state comes from the phone's area code (marked *). Unknown = no state and no usable phone. No workable address = missing a street number and street, or a 5-digit ZIP, so nobody can knock it or design it." />}
      titleRight={rangeLabel}
      noPad
    >
      {t.total === 0 ? (
        <Empty>No new organic leads in this view (data runs through {INTAKE_THROUGH}).</Empty>
      ) : (
        <>
          <BBTable
            compact
            headers={[{ label: 'State' }, ...t.cols.map(c => ({ label: c.label })), { label: 'Total' }, { label: 'No workable address' }]}
            rows={[
              ...t.rows.map(r => ({
                cells: [
                  <span key="s" style={{ fontWeight: 500, color: BIGBOARD.ink }}>{r.state}{r.byPhone ? '*' : ''}</span>,
                  ...r.cells.map((n, i) => <span key={i}>{n || zero}</span>),
                  <span key="t" style={{ fontWeight: 700 }}>{r.total}</span>,
                  <span key="a" style={{ color: r.noAddress ? BIGBOARD.warnAlt : BIGBOARD.inkMuted }}>{r.noAddress ? `${r.noAddress} (${Math.round(r.noAddress / r.total * 100)}%)` : '·'}</span>,
                ],
              })),
              { isTotal: true, cells: ['Total', ...t.colTotals.map(n => n || zero), t.total, t.noAddress ? `${t.noAddress} (${Math.round(t.noAddress / t.total * 100)}%)` : zero] },
            ]}
          />
          <div style={{ padding: '8px 12px', fontSize: 12, color: BIGBOARD.inkSubtle }}>
            * state from phone area code ({t.byPhone} of {t.total}). Data through {INTAKE_THROUGH}.
          </div>
        </>
      )}
    </BBCard>
  );
}
