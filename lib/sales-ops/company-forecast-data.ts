// Company sales forecast (bookings) by state x month.
// Source: Revised memo, Exhibit A -- Updated Bookings Forecast Q4'26 + Q1'27.
// Dates are month keys "YYYY-MM"; counts are integer bookings forecasts.
//
// Totals per Samuel's memo (displayed row): Q4'26 = 1,526; Q1'27 = 1,907.
// Our row sums may differ by rounding -- trust the state cells as the source.

export type MonthKey = string; // "2026-10" .. "2027-03"

export interface CompanyForecastRow {
  state: string;        // 2-letter code or 'Unassigned' for "No state reported"
  forecasts: Record<MonthKey, number>;
}

export const COMPANY_FORECAST_MONTHS: MonthKey[] = [
  '2026-10', '2026-11', '2026-12',
  '2027-01', '2027-02', '2027-03',
];

export const COMPANY_FORECAST_BY_STATE: CompanyForecastRow[] = [
  { state: 'PA', forecasts: { '2026-10':  50, '2026-11':  75, '2026-12': 38, '2027-01':  53, '2027-02':  67, '2027-03': 100 } },
  { state: 'CA', forecasts: { '2026-10':  10, '2026-11': 100, '2026-12': 50, '2027-01':  70, '2027-02':  90, '2027-03':  94 } },
  { state: 'OR', forecasts: { '2026-10':  95, '2026-11':  90, '2026-12': 45, '2027-01': 100, '2027-02': 128, '2027-03': 134 } },
  { state: 'VA', forecasts: { '2026-10':  45, '2026-11':  43, '2026-12': 21, '2027-01':  30, '2027-02':  38, '2027-03':  50 } },
  { state: 'GA', forecasts: { '2026-10':   6, '2026-11':   6, '2026-12':  3, '2027-01':   4, '2027-02':   5, '2027-03':   5 } },
  { state: 'OH', forecasts: { '2026-10':  80, '2026-11':  76, '2026-12': 38, '2027-01':  53, '2027-02':  68, '2027-03':  71 } },
  { state: 'MA', forecasts: { '2026-10': 100, '2026-11':  95, '2026-12': 48, '2027-01':  67, '2027-02':  85, '2027-03':  89 } },
  { state: 'IL', forecasts: { '2026-10':  35, '2026-11':  33, '2026-12': 17, '2027-01':  23, '2027-02':  30, '2027-03':  31 } },
  { state: 'CT', forecasts: { '2026-10':   3, '2026-11':   2, '2026-12':  1, '2027-01':   1, '2027-02':   1, '2027-03':   1 } },
  { state: 'MI', forecasts: { '2026-10':  12, '2026-11':  11, '2026-12':  6, '2027-01':   8, '2027-02':  10, '2027-03':  11 } },
  { state: 'NC', forecasts: { '2026-10':  30, '2026-11':  29, '2026-12': 14, '2027-01':  20, '2027-02':  26, '2027-03':  27 } },
  { state: 'AZ', forecasts: { '2026-10':  27, '2026-11':  26, '2026-12': 13, '2027-01':  18, '2027-02':  23, '2027-03':  24 } },
  { state: 'Unassigned', forecasts: { '2026-10': 0, '2026-11': 0, '2026-12': 0, '2027-01': 0, '2027-02': 0, '2027-03': 0 } },
  { state: 'WA', forecasts: { '2026-10':  20, '2026-11':  19, '2026-12': 10, '2027-01':  15, '2027-02':  19, '2027-03':  20 } },
  { state: 'CO', forecasts: { '2026-10':  15, '2026-11':  14, '2026-12':  7, '2027-01':  10, '2027-02':  13, '2027-03':  13 } },
  { state: 'FL', forecasts: { '2026-10':   2, '2026-11':   2, '2026-12':  1, '2027-01':   1, '2027-02':   2, '2027-03':   2 } },
  { state: 'NV', forecasts: { '2026-10':  12, '2026-11':  11, '2026-12':  6, '2027-01':   8, '2027-02':  10, '2027-03':  11 } },
  { state: 'SC', forecasts: { '2026-10':   2, '2026-11':   2, '2026-12':  1, '2027-01':   1, '2027-02':   2, '2027-03':   2 } },
  { state: 'TX', forecasts: { '2026-10':   2, '2026-11':  20, '2026-12': 10, '2027-01':  20, '2027-02':  40, '2027-03':  60 } },
];

// Totals as reported in the memo (row "Total" in Exhibit A).
// Our state-level sums may differ by a few due to rounding; the memo totals win.
export const COMPANY_FORECAST_MONTH_TOTALS: Record<MonthKey, number> = {
  '2026-10': 546,
  '2026-11': 653,
  '2026-12': 327,
  '2027-01': 502,
  '2027-02': 658,
  '2027-03': 746,
};

// Quarter totals: Q4'26 = 1,526; Q1'27 = 1,907 per memo summary.
export const COMPANY_FORECAST_QUARTER_TOTALS: Record<string, number> = {
  '2026-Q4': 1526,
  '2027-Q1': 1907,
};

// Returns the month key "YYYY-MM" for a given YYYY-MM-DD date string.
function monthKeyOf(date: string): MonthKey {
  return date.slice(0, 7);
}

// Returns the number of Mon-Sat (workday) days in a given month.
// Month key = "YYYY-MM"; returns 0 if the key is outside our forecast window.
function workdaysInMonth(key: MonthKey): number {
  const [y, m] = key.split('-').map(Number);
  const last = new Date(y, m, 0).getDate();
  let count = 0;
  for (let d = 1; d <= last; d++) {
    const dow = new Date(y, m - 1, d).getDay();
    if (dow !== 0) count++; // Sun = 0 excluded; Mon-Sat count
  }
  return count;
}

// Returns the company forecast total for a given inclusive date range.
// Apportions each month's total across its workdays (Mon-Sat), then sums the
// daily rate for every day in the requested range that falls within a month
// we have forecast data for.
// Dates outside the covered months (Oct-26 .. Mar-27) contribute 0.
export function companyForecastForRange(startDate: string, endDate: string): number {
  if (!startDate || !endDate || startDate > endDate) return 0;
  const start = new Date(startDate + 'T00:00:00');
  const end   = new Date(endDate   + 'T00:00:00');

  // Cache workday counts + daily rates per month we touch
  const dailyRateCache = new Map<MonthKey, number>();
  function dailyRate(mkey: MonthKey): number {
    if (dailyRateCache.has(mkey)) return dailyRateCache.get(mkey)!;
    const total = COMPANY_FORECAST_MONTH_TOTALS[mkey] ?? 0;
    const workdays = workdaysInMonth(mkey);
    const rate = workdays > 0 ? total / workdays : 0;
    dailyRateCache.set(mkey, rate);
    return rate;
  }

  let sum = 0;
  const cur = new Date(start);
  while (cur <= end) {
    const dow = cur.getDay();
    if (dow !== 0) { // skip Sundays
      const ds = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}-${String(cur.getDate()).padStart(2, '0')}`;
      const mkey = monthKeyOf(ds);
      if (COMPANY_FORECAST_MONTH_TOTALS[mkey] != null) {
        sum += dailyRate(mkey);
      }
    }
    cur.setDate(cur.getDate() + 1);
  }
  return sum;
}

// Returns the raw monthly company forecast total for a given month key.
// Zero if the month is outside our coverage.
export function companyForecastForMonth(mkey: MonthKey): number {
  return COMPANY_FORECAST_MONTH_TOTALS[mkey] ?? 0;
}

// Returns the weekly company target for a Mon-start week.
// Uses the month of Wednesday (mid-week) as the week's "home month" so weeks
// that straddle a boundary attach to the month holding most workdays. Weekly
// target = monthly total / 4, so for Dec 26 (327) each week lands at ~82.
export function companyWeeklyTotal(mondayDate: Date): number {
  const wed = new Date(mondayDate);
  wed.setDate(wed.getDate() + 2);
  const mkey: MonthKey = `${wed.getFullYear()}-${String(wed.getMonth() + 1).padStart(2, '0')}`;
  const monthly = COMPANY_FORECAST_MONTH_TOTALS[mkey] ?? 0;
  return monthly / 4;
}

// Returns the raw quarterly company forecast total ("YYYY-QN").
// Zero if outside coverage.
export function companyForecastForQuarter(qkey: string): number {
  return COMPANY_FORECAST_QUARTER_TOTALS[qkey] ?? 0;
}
