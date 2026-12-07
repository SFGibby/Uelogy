'use client';

// EpcInstallsPanel -- Big Board skin
// Weekly scoreboard for 3rd party EPC installs. Two columns:
//   Left:  per-EPC table (scheduled / actual / projected / revenue) +
//          push-add row group below. Edit mode allows projection and push
//          overrides; scheduled + actual are read-only (from Merdeka).
//   Right: summary panel (scheduled $, installed $, push adds, potential,
//          run rate) plus the ASP editor for the week.
// Week picker in the header lets Ashley switch between current / next /
// previous weeks. Projection defaults to scheduled when no override set.

import { useMemo, useState } from 'react';
import { BIGBOARD } from '../../../lib/sales-ops/reporting-design';
import { BBCard, BBButton, BBChip } from '../reporting/primitives';
import {
  deriveRows,
  totalsFor,
  EPC_WEEK_OPTIONS,
  getEpcWeek,
  type EpcWeek,
  type EpcProductType,
} from '../../../lib/sales-ops/fake-epc-installs-data';

function fmtUSD(n: number): string {
  if (n === 0) return '$0';
  const abs = Math.abs(Math.round(n));
  const sign = n < 0 ? '-' : '';
  return `${sign}$${abs.toLocaleString()}`;
}

function fmtDelta(n: number): string {
  if (n === 0) return '0';
  return n > 0 ? `+${n}` : String(n);
}

const TH: React.CSSProperties = {
  textAlign: 'right',
  padding: '6px 10px',
  borderBottom: `1.5px solid ${BIGBOARD.ink}`,
  fontFamily: BIGBOARD.fontSans,
  fontSize: 11,
  fontWeight: 700,
  color: BIGBOARD.inkBody,
  textTransform: 'uppercase',
  letterSpacing: '0.06em',
  whiteSpace: 'nowrap',
};

const TD: React.CSSProperties = {
  textAlign: 'right',
  padding: '7px 10px',
  borderBottom: `1px solid ${BIGBOARD.line}`,
  fontFamily: BIGBOARD.fontMono,
  fontSize: 13,
  color: BIGBOARD.ink,
  whiteSpace: 'nowrap',
};

interface Props {
  initialWeek: EpcWeek;
}

export default function EpcInstallsPanel({ initialWeek }: Props) {
  const [week, setWeek] = useState<EpcWeek>(initialWeek);
  const [editMode, setEditMode] = useState(false);
  const [combinePushIntoProjected, setCombinePushIntoProjected] = useState(false);

  // Local draft so edits can be previewed before commit.
  const [draftRows, setDraftRows] = useState(week.rows);
  const [draftAsp, setDraftAsp] = useState(week.asp);

  function onWeekChange(iso: string) {
    const w = getEpcWeek(iso);
    if (!w) return;
    setWeek(w);
    setDraftRows(w.rows);
    setDraftAsp(w.asp);
    setEditMode(false);
  }

  function updateRow(epc: string, patch: Partial<typeof draftRows[number]>) {
    setDraftRows(prev => prev.map(r => r.epc === epc ? { ...r, ...patch } : r));
  }

  function commitEdits() {
    setWeek({ ...week, rows: draftRows, asp: draftAsp });
    setEditMode(false);
    // TODO: POST to /api/sales-ops/epc-week when backend wires up.
  }

  function cancelEdits() {
    setDraftRows(week.rows);
    setDraftAsp(week.asp);
    setEditMode(false);
  }

  const activeWeek: EpcWeek = editMode
    ? { ...week, rows: draftRows, asp: draftAsp }
    : week;

  const rows = useMemo(() => deriveRows(activeWeek), [activeWeek]);
  const totals = useMemo(() => totalsFor(activeWeek), [activeWeek]);

  // Simple run-rate: projected revenue * (4.33 weeks / month) — illustrative.
  const monthlyRunRate = (totals.projected_revenue + totals.push_add_revenue) * 4.33;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20, padding: '24px 32px' }}>
      {/* Header row */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontFamily: BIGBOARD.fontSans, fontSize: 15, fontWeight: 700, letterSpacing: '0.04em', textTransform: 'uppercase', color: BIGBOARD.ink }}>
            Weekly Installs by EPC
          </div>
          <div style={{ fontFamily: BIGBOARD.fontSans, fontSize: 12, color: BIGBOARD.inkSubtle, marginTop: 4 }}>
            3rd party EPC schedule vs installed, plus push adds and projection for the week.
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontFamily: BIGBOARD.fontSans, fontSize: 12, color: BIGBOARD.inkBody }}>
            <span style={{ fontFamily: BIGBOARD.fontMono, fontSize: 11, color: BIGBOARD.inkSubtle, letterSpacing: '0.08em', textTransform: 'uppercase' }}>Week</span>
            <select
              value={activeWeek.iso_week}
              onChange={e => onWeekChange(e.target.value)}
              style={{
                padding: '5px 8px',
                background: BIGBOARD.surface,
                border: `1px solid ${BIGBOARD.lineHi}`,
                borderRadius: BIGBOARD.radius,
                fontFamily: BIGBOARD.fontMono,
                fontSize: 13,
                color: BIGBOARD.ink,
              }}
            >
              {EPC_WEEK_OPTIONS.map(opt => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </label>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontFamily: BIGBOARD.fontSans, fontSize: 12, color: BIGBOARD.inkBody, cursor: 'pointer', userSelect: 'none' }}>
            <input
              type="checkbox"
              checked={combinePushIntoProjected}
              onChange={e => setCombinePushIntoProjected(e.target.checked)}
            />
            Combine push into projected
          </label>
          {editMode ? (
            <>
              <BBButton variant="ghost" onClick={cancelEdits}>Cancel</BBButton>
              <BBButton variant="primary" onClick={commitEdits}>Save</BBButton>
            </>
          ) : (
            <BBButton variant="ghost" onClick={() => setEditMode(true)}>Edit</BBButton>
          )}
        </div>
      </div>

      {/* Two-column layout */}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 2fr) minmax(280px, 1fr)', gap: 16 }}>
        {/* ---- LEFT: schedule table + push adds ---- */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <BBCard title={`${activeWeek.week_label}  ${activeWeek.date_range}`} titleRight={<span style={{ fontFamily: BIGBOARD.fontMono, fontSize: 11, color: BIGBOARD.inkSubtle, letterSpacing: '0.08em', textTransform: 'uppercase' }}>Scheduled / Actual / Projected</span>} noPad>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  <th style={{ ...TH, textAlign: 'left' }}>EPC</th>
                  <th style={TH}>Scheduled</th>
                  <th style={TH}>Actual</th>
                  <th style={TH}>Projected</th>
                  <th style={TH}>Scheduled $</th>
                  <th style={TH}>Actual $</th>
                  <th style={TH}>Projected $</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(r => {
                  const draftRow = draftRows.find(d => d.epc === r.epc) ?? r;
                  const projectedDisplay = combinePushIntoProjected ? (r.projected + r.push_add) : r.projected;
                  const projectedRevDisplay = combinePushIntoProjected ? (r.projected_revenue + r.push_add_revenue) : r.projected_revenue;
                  return (
                    <tr key={r.epc}>
                      <td style={{ ...TD, textAlign: 'left', fontFamily: BIGBOARD.fontSans, color: BIGBOARD.ink, fontWeight: 500 }}>
                        <span>{r.epc}</span>
                        <BBChip variant={r.product_type === 'HVAC' ? 'warn' : 'mute'} style={{ marginLeft: 6, fontSize: 9 }}>{r.product_type}</BBChip>
                      </td>
                      <td style={TD}>{r.scheduled}</td>
                      <td style={{ ...TD, color: r.actual_installed > 0 ? BIGBOARD.good : BIGBOARD.inkMuted, fontWeight: r.actual_installed > 0 ? 600 : 400 }}>
                        {r.actual_installed}
                      </td>
                      <td style={{ ...TD, color: BIGBOARD.inkBody }}>
                        {editMode ? (
                          <input
                            type="number"
                            value={draftRow.projected_override ?? ''}
                            placeholder={String(r.scheduled)}
                            onChange={e => {
                              const v = e.target.value.trim();
                              updateRow(r.epc, { projected_override: v === '' ? null : Number(v) });
                            }}
                            style={{ width: 60, textAlign: 'right', padding: '3px 6px', background: BIGBOARD.surface, border: `1px solid ${BIGBOARD.lineHi}`, borderRadius: BIGBOARD.radius, fontFamily: BIGBOARD.fontMono, fontSize: 13 }}
                          />
                        ) : projectedDisplay}
                      </td>
                      <td style={{ ...TD, color: BIGBOARD.inkBody }}>{fmtUSD(r.scheduled_revenue)}</td>
                      <td style={{ ...TD, color: r.actual_revenue > 0 ? BIGBOARD.good : BIGBOARD.inkMuted }}>{fmtUSD(r.actual_revenue)}</td>
                      <td style={{ ...TD, color: BIGBOARD.inkBody, fontWeight: 600 }}>{fmtUSD(projectedRevDisplay)}</td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr style={{ background: BIGBOARD.surfaceSub }}>
                  <td style={{ ...TD, textAlign: 'left', fontFamily: BIGBOARD.fontSans, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none' }}>Total</td>
                  <td style={{ ...TD, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none' }}>{totals.scheduled}</td>
                  <td style={{ ...TD, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none', color: BIGBOARD.good }}>{totals.actual}</td>
                  <td style={{ ...TD, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none' }}>{combinePushIntoProjected ? totals.potential : totals.projected}</td>
                  <td style={{ ...TD, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none' }}>{fmtUSD(totals.scheduled_revenue)}</td>
                  <td style={{ ...TD, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none', color: BIGBOARD.good }}>{fmtUSD(totals.actual_revenue)}</td>
                  <td style={{ ...TD, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none' }}>
                    {fmtUSD(combinePushIntoProjected ? totals.potential_revenue : totals.projected_revenue)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </BBCard>

          {!combinePushIntoProjected && (
            <BBCard title="Push Adds (post-week start)" titleRight={<span style={{ fontFamily: BIGBOARD.fontMono, fontSize: 11, color: BIGBOARD.inkSubtle, letterSpacing: '0.08em', textTransform: 'uppercase' }}>+/− after Monday</span>} noPad>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr>
                    <th style={{ ...TH, textAlign: 'left' }}>EPC</th>
                    <th style={TH}>Push Δ</th>
                    <th style={TH}>Push $</th>
                    <th style={TH}>Potential</th>
                    <th style={TH}>Potential $</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.filter(r => editMode || r.push_add !== 0).map(r => {
                    const draftRow = draftRows.find(d => d.epc === r.epc) ?? r;
                    const pushColor = r.push_add > 0 ? BIGBOARD.good : r.push_add < 0 ? BIGBOARD.bad : BIGBOARD.inkMuted;
                    return (
                      <tr key={r.epc}>
                        <td style={{ ...TD, textAlign: 'left', fontFamily: BIGBOARD.fontSans, color: BIGBOARD.ink, fontWeight: 500 }}>{r.epc}</td>
                        <td style={{ ...TD, color: pushColor, fontWeight: r.push_add !== 0 ? 600 : 400 }}>
                          {editMode ? (
                            <input
                              type="number"
                              value={draftRow.push_add}
                              onChange={e => updateRow(r.epc, { push_add: Number(e.target.value || 0) })}
                              style={{ width: 60, textAlign: 'right', padding: '3px 6px', background: BIGBOARD.surface, border: `1px solid ${BIGBOARD.lineHi}`, borderRadius: BIGBOARD.radius, fontFamily: BIGBOARD.fontMono, fontSize: 13 }}
                            />
                          ) : fmtDelta(r.push_add)}
                        </td>
                        <td style={{ ...TD, color: pushColor }}>{fmtUSD(r.push_add_revenue)}</td>
                        <td style={TD}>{r.potential}</td>
                        <td style={{ ...TD, color: BIGBOARD.inkBody, fontWeight: 600 }}>{fmtUSD(r.potential_revenue)}</td>
                      </tr>
                    );
                  })}
                  {(!editMode && rows.every(r => r.push_add === 0)) && (
                    <tr>
                      <td colSpan={5} style={{ ...TD, textAlign: 'center', color: BIGBOARD.inkSubtle, fontFamily: BIGBOARD.fontSans, padding: '14px 10px' }}>
                        No push adds or drops yet this week.
                      </td>
                    </tr>
                  )}
                </tbody>
                <tfoot>
                  <tr style={{ background: BIGBOARD.surfaceSub }}>
                    <td style={{ ...TD, textAlign: 'left', fontFamily: BIGBOARD.fontSans, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none' }}>Total</td>
                    <td style={{ ...TD, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none', color: totals.push_add > 0 ? BIGBOARD.good : totals.push_add < 0 ? BIGBOARD.bad : BIGBOARD.inkMuted }}>{fmtDelta(totals.push_add)}</td>
                    <td style={{ ...TD, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none', color: totals.push_add_revenue > 0 ? BIGBOARD.good : totals.push_add_revenue < 0 ? BIGBOARD.bad : BIGBOARD.inkMuted }}>{fmtUSD(totals.push_add_revenue)}</td>
                    <td style={{ ...TD, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none' }}>{totals.potential}</td>
                    <td style={{ ...TD, fontWeight: 700, borderTop: `1.5px solid ${BIGBOARD.ink}`, borderBottom: 'none' }}>{fmtUSD(totals.potential_revenue)}</td>
                  </tr>
                </tfoot>
              </table>
            </BBCard>
          )}
        </div>

        {/* ---- RIGHT: summary + ASP editor ---- */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <BBCard title="This Week" noPad>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <tbody>
                <SummaryRow label="Scheduled"       count={totals.scheduled} value={totals.scheduled_revenue} />
                <SummaryRow label="Installed"       count={totals.actual}    value={totals.actual_revenue} accent={BIGBOARD.good} />
                <SummaryRow label="Push Adds"       count={totals.push_add}  value={totals.push_add_revenue} accent={totals.push_add > 0 ? BIGBOARD.good : totals.push_add < 0 ? BIGBOARD.bad : undefined} delta />
                <SummaryRow label="Projected"       count={totals.projected} value={totals.projected_revenue} strong />
                <SummaryRow label="Potential"       count={totals.potential} value={totals.potential_revenue} strong accent={BIGBOARD.accent} />
              </tbody>
            </table>
          </BBCard>

          <BBCard title="Monthly Run Rate" noPad>
            <div style={{ padding: '12px 16px', fontFamily: BIGBOARD.fontMono, fontSize: 24, fontWeight: 700, color: BIGBOARD.accent }}>
              {fmtUSD(monthlyRunRate).replace(/,000$/, 'k').replace(/(\d{3})$/, 'k')}
            </div>
            <div style={{ padding: '0 16px 12px', fontFamily: BIGBOARD.fontSans, fontSize: 11, color: BIGBOARD.inkSubtle }}>
              (Projected + push) × 4.33 wk/mo
            </div>
          </BBCard>

          <BBCard title="ASP per Product Type" noPad>
            <AspEditor
              editMode={editMode}
              asp={activeWeek.asp}
              presets={activeWeek.asp_presets}
              onChange={(pt, v) => setDraftAsp(prev => ({ ...prev, [pt]: v }))}
            />
          </BBCard>

          <BBCard title="By Product Type" noPad>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <tbody>
                {(['EPC', 'HVAC'] as const).map(pt => (
                  <SummaryRow
                    key={pt}
                    label={`${pt} scheduled`}
                    count={totals.by_product[pt].scheduled}
                    value={totals.by_product[pt].scheduled_revenue}
                  />
                ))}
                {(['EPC', 'HVAC'] as const).map(pt => (
                  <SummaryRow
                    key={pt + '_a'}
                    label={`${pt} installed`}
                    count={totals.by_product[pt].actual}
                    value={totals.by_product[pt].actual_revenue}
                    accent={BIGBOARD.good}
                  />
                ))}
              </tbody>
            </table>
          </BBCard>
        </div>
      </div>
    </div>
  );
}

function SummaryRow({
  label, count, value, accent, strong, delta,
}: { label: string; count: number; value: number; accent?: string; strong?: boolean; delta?: boolean }) {
  const color = accent ?? (strong ? BIGBOARD.ink : BIGBOARD.inkBody);
  return (
    <tr>
      <td style={{ padding: '7px 14px', borderBottom: `1px solid ${BIGBOARD.line}`, fontFamily: BIGBOARD.fontSans, fontSize: 13, color: BIGBOARD.inkBody, fontWeight: strong ? 700 : 400 }}>
        {label}
      </td>
      <td style={{ padding: '7px 10px', borderBottom: `1px solid ${BIGBOARD.line}`, textAlign: 'right', fontFamily: BIGBOARD.fontMono, fontSize: 13, color, fontWeight: strong ? 700 : 500 }}>
        {delta ? (count === 0 ? '0' : count > 0 ? `+${count}` : String(count)) : count}
      </td>
      <td style={{ padding: '7px 14px 7px 10px', borderBottom: `1px solid ${BIGBOARD.line}`, textAlign: 'right', fontFamily: BIGBOARD.fontMono, fontSize: 13, color, fontWeight: strong ? 700 : 500 }}>
        {fmtUSD(value)}
      </td>
    </tr>
  );
}

function AspEditor({
  editMode,
  asp,
  presets,
  onChange,
}: {
  editMode: boolean;
  asp: Record<EpcProductType, number>;
  presets: Record<EpcProductType, Array<{ label: string; value: number }>>;
  onChange: (pt: EpcProductType, v: number) => void;
}) {
  return (
    <div style={{ padding: '10px 14px', display: 'flex', flexDirection: 'column', gap: 10 }}>
      {(['EPC', 'HVAC'] as const).map(pt => (
        <div key={pt} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <div style={{ fontFamily: BIGBOARD.fontSans, fontSize: 13, color: BIGBOARD.inkBody, fontWeight: 500 }}>{pt}</div>
          {editMode ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <select
                value=""
                onChange={e => {
                  if (!e.target.value) return;
                  onChange(pt, Number(e.target.value));
                  e.target.value = '';
                }}
                style={{ padding: '3px 6px', background: BIGBOARD.surface, border: `1px solid ${BIGBOARD.lineHi}`, borderRadius: BIGBOARD.radius, fontFamily: BIGBOARD.fontSans, fontSize: 11, color: BIGBOARD.inkSubtle }}
              >
                <option value="">preset…</option>
                {presets[pt].map(p => (
                  <option key={p.label} value={p.value}>{p.label}</option>
                ))}
              </select>
              <input
                type="number"
                value={asp[pt]}
                onChange={e => onChange(pt, Number(e.target.value || 0))}
                style={{ width: 90, padding: '3px 8px', background: BIGBOARD.surface, border: `1px solid ${BIGBOARD.lineHi}`, borderRadius: BIGBOARD.radius, fontFamily: BIGBOARD.fontMono, fontSize: 13, textAlign: 'right' }}
              />
            </div>
          ) : (
            <div style={{ fontFamily: BIGBOARD.fontMono, fontSize: 14, color: BIGBOARD.ink, fontWeight: 600 }}>
              {fmtUSD(asp[pt])}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
