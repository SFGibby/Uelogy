'use client';

// Native financing comparison calculator for the Resources page. Replaces the
// legacy iframe (old public/sales-ops/resources.html calc tab). All math comes
// from lib/sales-ops/calc-math.ts, which is parity-tested against the legacy
// page. Financier rows come from lib/sales-ops/calc-financiers.json
// (node scripts/extract-resources.mjs --calc).

import { useMemo, useState } from 'react';
import { BIGBOARD, FIELD, GIBSON } from '../../lib/sales-ops/reporting-design';
import {
  CASH_OPTION,
  COMPARISON_YEARS,
  defaultTerm,
  systemCost as computeSystemCost,
  totalOverPeriod,
  utilitySeries as computeUtilitySeries,
  yearlySeries,
  type ScenarioInputs,
  type ScenarioOption,
} from '../../lib/sales-ops/calc-math';
import calcFinanciers from '../../lib/sales-ops/calc-financiers.json';
import { useIsNarrow } from './useBreakpoint';

const { ink: INK, surface: SURFACE, surfaceHi: SURFACE_HI, line: LINE, lineHi: LINE_HI, text: TEXT, subtle: SUBTLE, muted: MUTED, sun: SUN } = GIBSON;
const SANS = GIBSON.fontSans;
const DISPLAY = GIBSON.fontDisplay;
const MONO = GIBSON.fontMono;

// Series colors, all from the shared tokens. Utility is sun (dashed), cash is
// muted, financiers take these in list order. Status green and red stay
// reserved for savings and extra cost, so they are not series colors.
const SERIES = [FIELD.accentAlt, FIELD.warnAlt, FIELD.chipText.bad, BIGBOARD.lnSunder, FIELD.chipText.good, BIGBOARD.lnSolrite, FIELD.chipText.acc, GIBSON.subtle];
const UTILITY_COLOR = SUN;
const CASH_COLOR = MUTED;

interface CalcGuide {
  financiers: ScenarioOption[];
  settings?: { utilityEscalator?: number; utilityEscalatorMax?: number };
}
const guide = calcFinanciers as unknown as CalcGuide;
const OPTIONS: ScenarioOption[] = [CASH_OPTION, ...guide.financiers];
const ESC_MAX = guide.settings?.utilityEscalatorMax || 5;
const ESC_DEFAULT = Math.min(guide.settings?.utilityEscalator ?? 3.5, ESC_MAX);

const TYPE_LABEL: Record<string, string> = { cash: 'Cash', loan: 'Loan', lease: 'Lease', ppa: 'PPA' };
const STRUCTURE_LABEL: Record<string, string> = {
  flat: 'same payment every month',
  escalator: 'payment rises each year',
  deferred: 'lower payment up front',
  'prepaid-esa': 'prepaid lease plus loan',
};

type RawField = 'rate' | 'term' | 'escalator' | 'payment' | 'p1' | 'paydownPct' | 'buyoutYear';
type RawInputs = Partial<Record<RawField, string>>;

const usd = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;
const num = (s: string | undefined) => parseFloat(s ?? '') || 0;

// Same parsing the legacy page did on each input event: parseFloat || 0,
// term falls back to 25, buyout year to 5. Untouched fields stay undefined so
// calc-math applies the financier's defaults.
function toScenarioInputs(raw: RawInputs | undefined): ScenarioInputs {
  const out: ScenarioInputs = {};
  if (!raw) return out;
  if (raw.rate != null) out.rate = num(raw.rate);
  if (raw.payment != null) out.payment = num(raw.payment);
  if (raw.escalator != null) out.escalator = num(raw.escalator);
  if (raw.term != null) out.term = parseFloat(raw.term) || 25;
  if (raw.p1 != null) out.p1 = num(raw.p1);
  if (raw.paydownPct != null) out.paydownPct = num(raw.paydownPct);
  if (raw.buyoutYear != null) out.buyoutYear = parseFloat(raw.buyoutYear) || 5;
  return out;
}

interface Scenario {
  opt: ScenarioOption;
  color: string;
  term: number;
  series: number[];
  upfront: number;
  initialPayment: number;
  phase2Payment?: number;
  deferralMonths?: number;
  total: number;
  savings: number;
  buyoutYear?: number;
}

export default function Calculator() {
  const narrow = useIsNarrow();
  const [costMode, setCostMode] = useState<'total' | 'ppw'>('total');
  const [totalCost, setTotalCost] = useState('28000');
  const [ppw, setPpw] = useState('3.20');
  const [sizeKw, setSizeKw] = useState('8.5');
  const [bill, setBill] = useState('182');
  const [utilEsc, setUtilEsc] = useState(ESC_DEFAULT);
  const [selected, setSelected] = useState<Set<string>>(() => new Set(['cash']));
  const [raw, setRaw] = useState<Record<string, RawInputs>>({});

  const colorFor = useMemo(() => {
    const map = new Map<string, string>();
    OPTIONS.forEach((o, i) => map.set(o.id, o.id === 'cash' ? CASH_COLOR : SERIES[(i - 1) % SERIES.length]));
    return map;
  }, []);

  const years = COMPARISON_YEARS;
  const cost = costMode === 'ppw'
    ? computeSystemCost({ mode: 'ppw', pricePerWatt: num(ppw), systemSizeKw: num(sizeKw) })
    : computeSystemCost({ mode: 'total', totalCost: num(totalCost) });
  const utility = computeUtilitySeries(num(bill), utilEsc, years);
  const utilityTotal = totalOverPeriod(utility, 0, years);

  const scenarios: Scenario[] = OPTIONS.filter(o => selected.has(o.id)).map(opt => {
    const inputs = toScenarioInputs(raw[opt.id]);
    const built = yearlySeries(opt, cost, inputs, years);
    const total = totalOverPeriod(built.series, built.upfront, years);
    return {
      opt,
      color: colorFor.get(opt.id) ?? MUTED,
      term: opt.type === 'cash' ? 0 : (inputs.term != null ? inputs.term : defaultTerm(opt)),
      series: built.series,
      upfront: built.upfront,
      initialPayment: built.initialPayment,
      phase2Payment: built.phase2Payment,
      deferralMonths: built.deferralMonths,
      total,
      savings: utilityTotal - total,
      buyoutYear: opt.structure === 'prepaid-esa'
        ? (inputs.buyoutYear != null ? inputs.buyoutYear : (opt.defaultBuyoutYear || 5))
        : undefined,
    };
  });
  const best = scenarios.length
    ? scenarios.reduce((a, b) => (b.savings > a.savings ? b : a), scenarios[0])
    : null;

  const toggle = (id: string) => setSelected(prev => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const setField = (id: string, field: RawField, value: string) =>
    setRaw(prev => ({ ...prev, [id]: { ...prev[id], [field]: value } }));

  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 20 }} aria-label="Financing comparison calculator">
      <style>{calcStyles}</style>
      <header>
        <h2 style={{ margin: '0 0 6px', fontFamily: DISPLAY, fontSize: 20, letterSpacing: '-0.01em', textTransform: 'uppercase' }}>
          Comparison calculator
        </h2>
        <p style={{ margin: 0, color: SUBTLE, fontSize: 13, lineHeight: 1.55, maxWidth: 720 }}>
          Cash, loan, lease and PPA {`side by side over ${years} years.`} Enter the system price and the homeowner&apos;s bill, then pick the options to compare.
        </p>
      </header>

      <div className="calc-two-col">
        {/* ---- System and homeowner ---- */}
        <Panel title="System and homeowner" note="These drive every option at once.">
          <Label>System price</Label>
          <div role="group" aria-label="How to enter the system price" style={{ display: 'inline-flex', gap: 6, marginBottom: 12, flexWrap: 'wrap' }}>
            {([['total', 'Total price'], ['ppw', 'Price per watt']] as const).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                onClick={() => setCostMode(mode)}
                aria-pressed={costMode === mode}
                style={pill(costMode === mode)}
              >
                {label}
              </button>
            ))}
          </div>
          {costMode === 'total' ? (
            <Field label="Total system price ($)">
              <NumInput value={totalCost} onChange={setTotalCost} step="100" />
            </Field>
          ) : (
            <div className="calc-field-row">
              <Field label="Price per watt ($)">
                <NumInput value={ppw} onChange={setPpw} step="0.01" />
              </Field>
              <Field label="System size (kW)">
                <NumInput value={sizeKw} onChange={setSizeKw} step="0.1" />
              </Field>
            </div>
          )}
          <div style={{ fontFamily: MONO, fontSize: 11, color: MUTED, letterSpacing: '0.08em', margin: '2px 0 16px' }}>
            System cost used: <span style={{ color: TEXT }}>{usd(cost)}</span>
          </div>

          <div className="calc-field-row">
            <Field label="Current electric bill ($ per month)">
              <NumInput value={bill} onChange={setBill} step="1" />
            </Field>
            <Field label={`Utility rates go up ${utilEsc.toFixed(1)}% a year`}>
              <input
                type="range"
                min={0}
                max={ESC_MAX}
                step={0.1}
                value={utilEsc}
                onChange={e => setUtilEsc(parseFloat(e.target.value) || 0)}
                aria-label="Utility rate increase per year"
                style={{ width: '100%', accentColor: SUN, height: 36 }}
              />
            </Field>
          </div>
          <p style={{ margin: '10px 0 0', color: MUTED, fontSize: 12, lineHeight: 1.5 }}>
            Always compared over {years} years, even for shorter loans. Payments drop to $0 once a term ends, so the payoff and the savings after it show up.
          </p>
        </Panel>

        {/* ---- Financiers ---- */}
        <Panel
          title="Options to compare"
          note="For loans, enter the approved rate and term. For lease and PPA, enter the starting payment from the proposal. Term and yearly increase default from the financier but can be changed per deal."
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {OPTIONS.map(opt => (
              <FinancierRow
                key={opt.id}
                opt={opt}
                color={colorFor.get(opt.id) ?? MUTED}
                checked={selected.has(opt.id)}
                raw={raw[opt.id] ?? {}}
                onToggle={() => toggle(opt.id)}
                onField={(f, v) => setField(opt.id, f, v)}
              />
            ))}
          </div>
        </Panel>
      </div>

      {/* ---- Results ---- */}
      {best && (
        <div style={{
          display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: 8,
          padding: '14px 18px', background: SURFACE_HI, border: `1px solid ${SUN}`, borderRadius: GIBSON.radiusPanel,
        }}>
          <span style={{ color: SUBTLE, fontSize: 13 }}>
            Best estimated {years}-year outcome: <b style={{ color: TEXT }}>{best.opt.name}</b>
          </span>
          <span style={{ fontFamily: DISPLAY, fontSize: 22, color: best.savings >= 0 ? GIBSON.good : GIBSON.behind }}>
            {best.savings >= 0 ? '+' : '-'}{usd(Math.abs(best.savings))}
          </span>
        </div>
      )}

      {scenarios.length === 0 ? (
        <div style={{ padding: 18, border: `1px dashed ${LINE_HI}`, borderRadius: GIBSON.radiusPanel, color: SUBTLE, fontSize: 13 }}>
          Check at least one option above to see the comparison.
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 12, alignItems: 'start' }}>
          {scenarios.map(s => <ResultCard key={s.opt.id} s={s} years={years} />)}
        </div>
      )}

      <Panel title={`Total cost and savings over ${years} years`}>
        <TotalBars utilityTotal={utilityTotal} scenarios={scenarios} />
      </Panel>

      <Panel title={`Monthly payment vs. electric bill, ${years} years`}>
        <LineChart utility={utility} scenarios={scenarios} years={years} narrow={narrow} />
        <Legend scenarios={scenarios} />
      </Panel>

      <p style={{ margin: 0, color: MUTED, fontSize: 12, lineHeight: 1.6 }}>
        Estimates for a sales conversation, not a financing offer. Never promise a customer anything that is not in their official financing contract.
        Loan and cash figures come from the rate, term and dealer fee above. Lease and PPA figures take the starting payment you entered and raise it by
        the yearly increase shown, which won&apos;t exactly match the financier&apos;s schedule. Lower-payment-up-front loans show an estimated jump after the
        intro period, not the financier&apos;s exact schedule. Final terms, payments and savings depend on underwriting, system production and utility rates.
        Check them against the official proposal before showing a homeowner final numbers.
      </p>
    </section>
  );
}

// --- financier row --------------------------------------------------------

function FinancierRow({ opt, color, checked, raw, onToggle, onField }: {
  opt: ScenarioOption;
  color: string;
  checked: boolean;
  raw: RawInputs;
  onToggle: () => void;
  onField: (f: RawField, v: string) => void;
}) {
  const structure = opt.structure ? STRUCTURE_LABEL[opt.structure] : undefined;
  const termNow = raw.term != null ? raw.term : String(defaultTerm(opt));
  const termOptions = opt.termOptions ?? [];
  const termField = termOptions.length > 1 ? (
    <Field label="Term">
      <select value={termNow} onChange={e => onField('term', e.target.value)} style={inputStyle}>
        {termOptions.map(t => <option key={t} value={String(t)}>{t} years</option>)}
      </select>
    </Field>
  ) : (
    <Field label="Term (years)">
      <NumInput value={termNow} onChange={v => onField('term', v)} step="1" />
    </Field>
  );
  const escField = (
    <Field label="Yearly increase (%)" hint={`default ${opt.escalator || 0}%`}>
      <NumInput value={raw.escalator ?? String(opt.escalator || 0)} onChange={v => onField('escalator', v)} step="0.1" />
    </Field>
  );

  let details: React.ReactNode = null;
  if (checked && opt.type === 'loan') {
    const months = opt.deferralMonths || 36;
    const buyoutOptions = opt.buyoutYearOptions || [5, 6.5, 8];
    details = (
      <div className="calc-field-row">
        <Field label="Approved rate (APR %)" hint={opt.rateHint}>
          <NumInput value={raw.rate ?? ''} onChange={v => onField('rate', v)} step="0.01" placeholder="e.g. 6.99" />
        </Field>
        {termField}
        {opt.structure === 'escalator' && escField}
        {opt.structure === 'deferred' && (
          <>
            <Field label={`Payment for the first ${months} months ($)`}>
              <NumInput value={raw.p1 ?? ''} onChange={v => onField('p1', v)} step="1" placeholder="from proposal" />
            </Field>
            <Field label={`Paid down by month ${months} (%)`} hint={`default ${opt.deferralPct || 0}%`}>
              <NumInput value={raw.paydownPct ?? String(opt.deferralPct || 0)} onChange={v => onField('paydownPct', v)} step="1" />
            </Field>
          </>
        )}
        {opt.structure === 'prepaid-esa' && (
          <Field label="Early buyout year">
            <select
              value={raw.buyoutYear ?? String(opt.defaultBuyoutYear || 5)}
              onChange={e => onField('buyoutYear', e.target.value)}
              style={inputStyle}
            >
              {buyoutOptions.map(y => <option key={y} value={String(y)}>Year {y}</option>)}
            </select>
          </Field>
        )}
      </div>
    );
  } else if (checked && (opt.type === 'lease' || opt.type === 'ppa')) {
    details = (
      <div className="calc-field-row">
        <Field label="Starting monthly payment ($)">
          <NumInput value={raw.payment ?? ''} onChange={v => onField('payment', v)} step="1" placeholder="from proposal" />
        </Field>
        {escField}
        {termField}
      </div>
    );
  }

  return (
    <div style={{
      background: checked ? SURFACE_HI : 'transparent',
      border: `1px solid ${checked ? LINE_HI : LINE}`,
      borderRadius: GIBSON.radiusInline,
    }}>
      <label style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '11px 12px', cursor: 'pointer', minHeight: 44 }}>
        <input type="checkbox" checked={checked} onChange={onToggle} style={{ accentColor: SUN, width: 18, height: 18, flex: '0 0 auto' }} />
        <span aria-hidden style={{ width: 12, height: 12, borderRadius: 3, background: color, flex: '0 0 auto' }} />
        <span style={{ flex: 1, minWidth: 0, fontSize: 14, color: TEXT, lineHeight: 1.3 }}>{opt.name}</span>
        <span style={{ fontFamily: MONO, fontSize: 10, letterSpacing: '0.12em', textTransform: 'uppercase', color: MUTED, textAlign: 'right' }}>
          {TYPE_LABEL[opt.type] ?? opt.type}
        </span>
      </label>
      {checked && structure && (
        <div style={{ padding: '0 12px 8px 52px', marginTop: -6, fontSize: 12, color: MUTED }}>{structure}</div>
      )}
      {details && <div style={{ padding: '4px 12px 12px', borderTop: `1px solid ${LINE}` }}>{details}</div>}
    </div>
  );
}

// --- results ----------------------------------------------------------------

function ResultCard({ s, years }: { s: Scenario; years: number }) {
  let payment: React.ReactNode;
  if (s.opt.type === 'cash') {
    payment = <>{usd(s.upfront)}<Small> up front</Small></>;
  } else if (s.opt.structure === 'deferred') {
    const yrs = Math.round(((s.deferralMonths ?? 0) / 12) * 10) / 10;
    payment = <>{usd(s.initialPayment)}<Small> a month for {yrs} years, then {usd(s.phase2Payment ?? 0)} a month</Small></>;
  } else {
    payment = <>{usd(s.initialPayment)}<Small> a month to start</Small></>;
  }
  const ahead = s.savings >= 0;
  return (
    <article style={{
      background: SURFACE,
      border: `1px solid ${LINE_HI}`,
      borderTop: `3px solid ${s.color}`,
      borderRadius: GIBSON.radiusInline,
      padding: '14px 16px',
      display: 'flex', flexDirection: 'column', gap: 8,
    }}>
      <div style={{ fontFamily: DISPLAY, fontSize: 14, letterSpacing: '0.02em', textTransform: 'uppercase', lineHeight: 1.2 }}>{s.opt.name}</div>
      <div style={{ fontFamily: MONO, fontSize: 11, color: MUTED, letterSpacing: '0.1em', textTransform: 'uppercase' }}>
        {TYPE_LABEL[s.opt.type] ?? s.opt.type}{s.term ? ` · ${s.term} year term` : ''}
      </div>
      <div style={{ fontFamily: DISPLAY, fontSize: 22, color: TEXT, lineHeight: 1.2 }}>{payment}</div>
      <div style={{ fontSize: 13, fontWeight: 600, color: ahead ? GIBSON.good : GIBSON.behind }}>
        {usd(Math.abs(s.savings))} {ahead ? `saved vs. the utility over ${years} years` : `more than the utility over ${years} years`}
      </div>
      {s.opt.structure === 'prepaid-esa' && (
        <div style={{ fontSize: 12, color: SUBTLE, lineHeight: 1.5 }}>
          Ownership transfers at the early buyout year (marked on the chart) unless the homeowner opts out.
        </div>
      )}
      {s.opt.notes && <div style={{ fontSize: 12, color: SUBTLE, lineHeight: 1.5 }}>{s.opt.notes}</div>}
    </article>
  );
}

function TotalBars({ utilityTotal, scenarios }: { utilityTotal: number; scenarios: Scenario[] }) {
  const rows = [
    { id: 'utility', name: 'Utility only, no solar', total: utilityTotal, color: UTILITY_COLOR, savings: null as number | null },
    ...scenarios.map(s => ({ id: s.opt.id, name: s.opt.name, total: s.total, color: s.color, savings: s.savings as number | null })),
  ];
  const max = Math.max(...rows.map(r => r.total), 1);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {rows.map(r => (
        <div key={r.id}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: 13, marginBottom: 5 }}>
            <span style={{ color: TEXT, fontWeight: 600 }}>{r.name}</span>
            <span style={{ fontFamily: MONO, whiteSpace: 'nowrap', color: SUBTLE }}>
              {usd(r.total)}
              {r.savings != null && (
                <span style={{ marginLeft: 8, color: r.savings >= 0 ? GIBSON.good : GIBSON.behind, fontWeight: 700 }}>
                  {r.savings >= 0 ? '+' : '-'}{usd(Math.abs(r.savings))}
                </span>
              )}
            </span>
          </div>
          <div style={{ height: 12, background: INK, borderRadius: 999, overflow: 'hidden' }}>
            <div style={{ width: `${Math.max(1, (r.total / max) * 100)}%`, height: '100%', background: r.color, borderRadius: 999 }} />
          </div>
        </div>
      ))}
      <div style={{ fontSize: 12, color: MUTED }}>Green and red figures are savings or extra cost compared with staying on the utility.</div>
    </div>
  );
}

function LineChart({ utility, scenarios, years, narrow }: { utility: number[]; scenarios: Scenario[]; years: number; narrow: boolean }) {
  // Narrow screens get a narrower viewBox so the axis text stays readable.
  const width = narrow ? 360 : 720;
  const height = narrow ? 240 : 280;
  const padL = 48, padR = 24, padT = 22, padB = 28;
  let maxVal = Math.max(...utility, 1);
  scenarios.forEach(s => { maxVal = Math.max(maxVal, ...s.series); });
  maxVal = Math.ceil((maxVal * 1.15) / 50) * 50 || 50;
  const x = (y: number) => padL + (y / years) * (width - padL - padR);
  const yv = (v: number) => (height - padB) - (v / maxVal) * (height - padT - padB);
  const path = (arr: number[]) => arr.map((v, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${yv(v).toFixed(1)}`).join(' ');
  const ticks: number[] = [];
  for (let t = 0; t <= years; t += 5) ticks.push(t);
  if (ticks[ticks.length - 1] !== years) ticks.push(years);

  return (
    <svg viewBox={`0 0 ${width} ${height}`} style={{ width: '100%', height: 'auto', display: 'block' }} role="img"
      aria-label="Monthly payment for each option compared with the projected electric bill by year">
      {[0, 1, 2, 3, 4].map(i => {
        const v = (maxVal * i) / 4;
        return (
          <g key={i}>
            <line x1={padL} x2={width - padR} y1={yv(v)} y2={yv(v)} stroke={LINE} />
            <text x={padL - 8} y={yv(v) + 4} textAnchor="end" fontSize={11} fill={MUTED} fontFamily={MONO}>${Math.round(v)}</text>
          </g>
        );
      })}
      {ticks.map(t => (
        <text key={t} x={x(t)} y={height - 8} textAnchor="middle" fontSize={11} fill={MUTED} fontFamily={MONO}>Yr {t}</text>
      ))}
      <line x1={padL} x2={padL} y1={padT} y2={height - padB} stroke={LINE_HI} />
      <line x1={padL} x2={width - padR} y1={height - padB} y2={height - padB} stroke={LINE_HI} />
      <path d={path(utility)} fill="none" stroke={UTILITY_COLOR} strokeWidth={2.5} strokeDasharray="5 4" />
      {scenarios.map(s => (
        <path key={s.opt.id} d={path(s.series)} fill="none" stroke={s.color} strokeWidth={2.5} />
      ))}
      {scenarios.filter(s => s.buyoutYear != null && s.buyoutYear >= 0 && s.buyoutYear <= years).map(s => (
        <g key={`m-${s.opt.id}`}>
          <line x1={x(s.buyoutYear!)} x2={x(s.buyoutYear!)} y1={padT} y2={height - padB} stroke={s.color} strokeDasharray="3 3" opacity={0.85} />
          <text x={x(s.buyoutYear!)} y={padT - 6} textAnchor="middle" fontSize={10} fontWeight={700} fill={s.color}>Buyout</text>
        </g>
      ))}
    </svg>
  );
}

function Legend({ scenarios }: { scenarios: Scenario[] }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 16px', marginTop: 12, fontSize: 12, color: SUBTLE }}>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
        <span aria-hidden style={{ width: 16, borderTop: `2px dashed ${UTILITY_COLOR}` }} />Electric bill, no solar
      </span>
      {scenarios.map(s => (
        <span key={s.opt.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <span aria-hidden style={{ width: 16, height: 3, background: s.color, borderRadius: 2 }} />{s.opt.name}
        </span>
      ))}
    </div>
  );
}

// --- small pieces -------------------------------------------------------------

function Panel({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <div style={{ background: SURFACE, border: `1px solid ${LINE_HI}`, borderRadius: GIBSON.radiusPanel, padding: '18px 18px 20px', minWidth: 0 }}>
      <h3 style={{ margin: '0 0 6px', fontFamily: DISPLAY, fontSize: 14, letterSpacing: '0.06em', textTransform: 'uppercase' }}>{title}</h3>
      {note && <p style={{ margin: '0 0 14px', color: SUBTLE, fontSize: 12.5, lineHeight: 1.5 }}>{note}</p>}
      {!note && <div style={{ height: 8 }} />}
      {children}
    </div>
  );
}

function Label({ children }: { children: React.ReactNode }) {
  return <div style={labelStyle}>{children}</div>;
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0, marginBottom: 10 }}>
      <span style={labelStyle}>
        {label}
        {hint && <span style={{ color: MUTED, textTransform: 'none', letterSpacing: 0, marginLeft: 6 }}>{hint}</span>}
      </span>
      {children}
    </label>
  );
}

function NumInput({ value, onChange, step, placeholder }: { value: string; onChange: (v: string) => void; step?: string; placeholder?: string }) {
  return (
    <input
      type="number"
      inputMode="decimal"
      min={0}
      step={step}
      value={value}
      placeholder={placeholder}
      onChange={e => onChange(e.target.value)}
      style={inputStyle}
    />
  );
}

function Small({ children }: { children: React.ReactNode }) {
  return <small style={{ fontFamily: SANS, fontSize: 13, color: SUBTLE, fontWeight: 400 }}>{children}</small>;
}

const labelStyle: React.CSSProperties = {
  fontFamily: MONO, fontSize: 10.5, letterSpacing: '0.12em', textTransform: 'uppercase', color: SUBTLE, lineHeight: 1.4,
};

const inputStyle: React.CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  padding: '10px 12px',
  minHeight: 42,
  background: INK,
  color: TEXT,
  border: `1px solid ${LINE_HI}`,
  borderRadius: GIBSON.radiusInline,
  fontFamily: SANS,
  fontSize: 16,
  outline: 'none',
  colorScheme: 'dark',
};

function pill(active: boolean): React.CSSProperties {
  return {
    padding: '8px 14px',
    background: active ? SUN : 'transparent',
    color: active ? INK : TEXT,
    border: `1px solid ${active ? SUN : LINE_HI}`,
    borderRadius: GIBSON.radiusChip,
    fontFamily: SANS,
    fontSize: 12,
    fontWeight: active ? 700 : 600,
    cursor: 'pointer',
  };
}

const calcStyles = `
.calc-two-col { display: grid; grid-template-columns: minmax(0, 5fr) minmax(0, 7fr); gap: 16px; align-items: start; }
.calc-field-row { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 0 12px; align-items: end; }
@media (max-width: 900px) { .calc-two-col { grid-template-columns: minmax(0, 1fr); } }
`;
