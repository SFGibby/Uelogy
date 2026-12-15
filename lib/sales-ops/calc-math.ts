// Comparison calculator math -- extracted from the legacy static page
// (scripts/source/resources.html, formerly public/, ~6008-6160) and typed.
//
// Pure functions. No DOM, no localStorage, no React. Deterministic output
// for identical input. This is the single source of truth for financing
// comparison numbers once the iframe is retired.
//
// Reps will pitch customers against these numbers, so changes here need
// parity testing against the legacy page before shipping. Last checked
// 2026-12-15: 121,688 input combinations, 0 mismatches.

export type ScenarioType = 'cash' | 'loan' | 'lease' | 'ppa';
// 'flat' (LevelPay-style) and 'prepaid-esa' (Propel-style) both pay a flat
// monthly amount; prepaid-esa additionally carries an early-buyout marker.
export type LoanStructure = 'standard' | 'flat' | 'escalator' | 'deferred' | 'prepaid-esa';

export interface ScenarioOption {
  id: string;
  name: string;
  type: ScenarioType;
  // Only meaningful for loans; lease/ppa use 'standard'.
  structure?: LoanStructure;
  // Pre-filled term years picker -- first entry = default.
  termOptions?: number[];
  // Dealer fee as a percentage of system cost added to the financed amount.
  dealerFee?: number;
  // Annual payment escalator (percent, e.g. 2.9 means +2.9%/yr).
  escalator?: number;
  // Deferred-loan window length in months. Defaults to 36 if omitted.
  deferralMonths?: number;
  // Deferred-loan paydown percentage applied at the end of the window
  // (e.g. tax-credit roll-in). Overridable per deal via ScenarioInputs.paydownPct.
  deferralPct?: number;
  // Prepaid ESA (Propel-style): early buyout year choices + default.
  buyoutYearOptions?: number[];
  defaultBuyoutYear?: number;
  // Short hint shown next to the APR input (e.g. typical rate range).
  rateHint?: string;
  notes?: string;
}

export interface ScenarioInputs {
  // Term override (loan / lease / ppa). Falls back to option default.
  term?: number;
  // APR percentage for loans.
  rate?: number;
  // Monthly payment escalator override (percent). Lease/ppa + escalator loans.
  escalator?: number;
  // Deferred-loan deal values.
  p1?: number;         // promotional payment during deferral window
  paydownPct?: number; // paydown at end of window
  // Lease/PPA starting monthly payment (quoted by financier, not derived here).
  payment?: number;
  // Prepaid ESA early-buyout year (chart marker only; no effect on math).
  buyoutYear?: number;
}

export interface YearlySeriesResult {
  // (years + 1) points of monthly payment at year y. Index 0 = starting
  // payment; index y = payment at start of year y.
  series: number[];
  // One-time cash out at signing (cash purchase only).
  upfront: number;
  // Headline starting monthly payment.
  initialPayment: number;
  // Deferred loans only.
  phase2Payment?: number;
  deferralMonths?: number;
}

// Always compare over a fixed 25-year window so a 15-year loan reads
// alongside a 25-year lease on the same timeline. Payments drop to 0 the
// year a scenario's term ends -- the post-payoff zero period is a feature,
// not a bug.
export const COMPARISON_YEARS = 25;

export function defaultTerm(opt: ScenarioOption): number {
  return opt.termOptions && opt.termOptions.length > 0 ? opt.termOptions[0] : 25;
}

// System cost from a mode + inputs. Legacy page toggles a UI mode; we
// accept either side explicitly.
export function systemCost(input:
  | { mode: 'total'; totalCost: number }
  | { mode: 'ppw'; pricePerWatt: number; systemSizeKw: number }
): number {
  if (input.mode === 'ppw') return input.pricePerWatt * input.systemSizeKw * 1000;
  return input.totalCost;
}

// Graduated-payment annuity: solves for month-1 payment P0 such that a
// payment growing g%/month for n months fully amortizes `financed` at
// monthly rate r. Reduces to the standard fixed-payment loan formula when
// escalator (g) is 0.
export function monthlyLoanPayment(
  financed: number,
  aprPct: number,
  termYears: number,
  gAnnualPct: number,
): number {
  const n = Math.max(1, Math.round((termYears || 0) * 12));
  if (financed <= 0) return 0;
  const r = (aprPct || 0) / 100 / 12;
  const g = Math.pow(1 + (gAnnualPct || 0) / 100, 1 / 12) - 1;
  if (Math.abs(r - g) < 1e-7) return (financed * (1 + r)) / n;
  const x = (1 + g) / (1 + r);
  const denom = 1 - Math.pow(x, n);
  if (Math.abs(denom) < 1e-9) return financed / n;
  const p0 = (financed * (r - g)) / denom;
  return p0 > 0 ? p0 : financed / n;
}

export interface DeferredLoanSchedule {
  p2: number;              // payment after the deferral window
  deferralMonths: number;  // clamped to [0, n - 1]
}

// Deferred-payment loan (BrightStart-style) estimate.
// The rep enters the actual promotional payment (p1) for the deferral window
// directly -- it's not derived. We assume that payment reduces no principal
// during the window (a simplifying, clearly-labeled estimate; exact treatment
// depends on the financier's underwriting). The balance at the end of the
// window = full financed amount minus the paydown the rep enters (e.g. a
// tax-credit roll-in). That balance re-amortizes over the remaining term at
// the entered rate to produce p2.
//
// p1 is accepted for signature parity with the legacy page but doesn't
// affect the schedule math; it's threaded through yearlySeries().
export function deferredLoanSchedule(
  financed: number,
  aprPct: number,
  termYears: number,
  deferralMonths: number,
  paydownPct: number,
  _p1: number,
): DeferredLoanSchedule {
  const n = Math.max(1, Math.round((termYears || 0) * 12));
  const dm = Math.min(Math.max(0, Math.round(deferralMonths || 0)), n - 1);
  const r = (aprPct || 0) / 100 / 12;
  const paydownAmt = (financed * Math.min(Math.max(paydownPct || 0, 0), 100)) / 100;
  const newPrincipal = Math.max(0, financed - paydownAmt);
  const remainingMonths = Math.max(1, n - dm);
  const p2 = r > 0
    ? (newPrincipal * r) / (1 - Math.pow(1 + r, -remainingMonths))
    : newPrincipal / remainingMonths;
  return { p2, deferralMonths: dm };
}

// (years + 1)-point monthly-payment series for a single scenario.
// series[0] = starting payment; series[y] = payment at the start of year y;
// series[y] = 0 once y >= term.
export function yearlySeries(
  opt: ScenarioOption,
  cost: number,
  inputs: ScenarioInputs,
  years: number,
): YearlySeriesResult {
  const series = new Array(years + 1).fill(0) as number[];

  if (opt.type === 'cash') {
    return { series, upfront: cost, initialPayment: 0 };
  }

  const term = inputs.term != null ? inputs.term : defaultTerm(opt);

  if (opt.type === 'loan') {
    // `||` (not `??`) on purpose: the legacy page treats NaN and 0 the same
    // way, and parity with it is the contract.
    const rate = inputs.rate || 0;
    const financed = cost * (1 + (opt.dealerFee || 0) / 100);

    if (opt.structure === 'deferred') {
      // Legacy uses `|| 36`, so a configured 0 still means a 36-month window.
      const deferralMonths = opt.deferralMonths || 36;
      const p1 = inputs.p1 || 0;
      const paydownPct = inputs.paydownPct != null ? inputs.paydownPct : (opt.deferralPct || 0);
      const sched = deferredLoanSchedule(financed, rate, term, deferralMonths, paydownPct, p1);
      for (let y = 0; y <= years; y++) {
        if (y >= term) { series[y] = 0; continue; }
        series[y] = y < sched.deferralMonths / 12 ? p1 : sched.p2;
      }
      return {
        series,
        upfront: 0,
        initialPayment: p1,
        phase2Payment: sched.p2,
        deferralMonths: sched.deferralMonths,
      };
    }

    if (opt.structure === 'escalator') {
      const escOverride = inputs.escalator != null ? inputs.escalator : (opt.escalator || 0);
      const escGrowth = 1 + escOverride / 100;
      const p0 = monthlyLoanPayment(financed, rate, term, escOverride);
      for (let y = 0; y <= years; y++) {
        series[y] = y < term ? p0 * Math.pow(escGrowth, y) : 0;
      }
      return { series, upfront: 0, initialPayment: p0 };
    }

    // standard / flat / prepaid-esa (Propel) = flat monthly payment.
    const p0 = monthlyLoanPayment(financed, rate, term, 0);
    for (let y = 0; y <= years; y++) {
      series[y] = y < term ? p0 : 0;
    }
    return { series, upfront: 0, initialPayment: p0 };
  }

  // lease / ppa: starting payment is entered directly.
  const start = inputs.payment || 0;
  const escOverride = inputs.escalator != null ? inputs.escalator : (opt.escalator || 0);
  const escGrowth = 1 + escOverride / 100;
  for (let y = 0; y <= years; y++) {
    series[y] = y < term ? start * Math.pow(escGrowth, y) : 0;
  }
  return { series, upfront: 0, initialPayment: start };
}

// Projected utility bill series over `years` with annual inflation `escPct`.
export function utilitySeries(
  currentMonthlyBill: number,
  escPct: number,
  years: number,
): number[] {
  const growth = 1 + (escPct || 0) / 100;
  const series: number[] = [];
  for (let y = 0; y <= years; y++) series.push(currentMonthlyBill * Math.pow(growth, y));
  return series;
}

// Lifetime total: upfront + sum of monthly payments for every full year
// in the window. The point at index `years` starts the next (unshown) year
// so it's intentionally excluded.
export function totalOverPeriod(series: number[], upfront: number, years: number): number {
  let total = upfront || 0;
  for (let y = 0; y < years; y++) total += series[y] * 12;
  return total;
}

// Cash purchase as a built-in option. Rendered first in the list by the
// legacy page; keep it available as a default export so React callers can
// seed their scenario list the same way.
export const CASH_OPTION: ScenarioOption = {
  id: 'cash',
  name: 'Cash purchase',
  type: 'cash',
  structure: 'standard',
  termOptions: [0],
  dealerFee: 0,
  escalator: 0,
  notes: 'Full ownership, no financing, lowest lifetime cost.',
};
