#!/usr/bin/env python3
"""Rebuild the map's install-speed numbers from the daily data pull.

Usage: python3 -I scripts/load-map-from-pull.py "<Sales Reporting Data Pull YYYY-MM-DD.xlsx>"
(needs openpyxl)

Rewrites AGG and META in public/sales-ops/data/map-data.json. DQ and the ZIP3 list
(names, centers) are kept from Ben's tool. Only counts and median days go in: no deal
ids, reps or customer details.

Rows match Ben's install-speed tool, one per (level | window | channel | inc | key | epc):
  [installs, booking->install median, p25, p75, booking->design, design->permit approved,
   permit approved->install, install->PTO, booking->PTO]
Levels: T (all US), S (state), Z3, Z5, ES (EPC in a state), EZ (EPC in a ZIP3).
Window = installed in the last 3 or 6 months before the pull's last signed day.
Channel D = Direct, E = 3rd Party (EPC). inc 1 adds EPCs the pull marks Inactive.

The pull only carries deals signed from 1/1/2026, so a 1 year window would miss every
install from a 2025 deal and read far too fast. Checked against Ben's 10/14 snapshot:
3 and 6 months land within about 5% on installs and 1-4 days on the median; 1 year
came out at half the installs. The 1 yr view stays off until the pull reaches back.
"""
import datetime as dt, json, statistics as S, sys
from collections import defaultdict
import openpyxl

OUT = 'public/sales-ops/data/map-data.json'
WINDOWS = {'3': 91, '6': 182}
SKIP_EPC = {'Tetra', 'Bright Planet Solar'}  # no install milestones in the pull (left blank on purpose)


def day(v):
    return dt.date.fromisoformat(str(v)[:10]) if v else None


def span(a, b):
    return (b - a).days if a and b and b >= a else None


def med(v):
    return round(S.median(v)) if v else None


def row(deals):
    cyc = sorted(d['bi'] for d in deals)
    q = S.quantiles(cyc, n=4) if len(cyc) >= 2 else [cyc[0], cyc[0], cyc[0]]
    col = lambda k: med([d[k] for d in deals if d[k] is not None])
    return [len(deals), med(cyc), round(q[0]), round(q[2]), col('bf'), col('fp'), col('ps'), col('sp'), col('bp')]


def main(pull):
    wb = openpyxl.load_workbook(pull, read_only=True)
    it = wb['EPCs'].iter_rows(values_only=True)
    h = next(it)
    inactive = {r[0] for r in it if r[h.index('status')] == 'Inactive'}
    it = wb['Deals'].iter_rows(values_only=True)
    h = next(it)
    deals, asof = [], None
    for x in (dict(zip(h, r)) for r in it):
        s = day(x['signed_at'])
        asof = max(asof or s, s) if s else asof
        ch = {'Direct': 'D', 'EPC': 'E'}.get(x['channel'])
        i = day(x['installed_at'])
        if not ch or not s or not i or i < s:
            continue
        epc = (x['epc'] or '') if ch == 'E' else ''
        if epc in SKIP_EPC:
            continue
        z = str(x['zip'] or '').split('-')[0].strip()
        z = z.zfill(5) if z.isdigit() and len(z) <= 5 else ''
        dz, pa, pto = day(x['design_complete_at']), day(x['permit_approved_at']), day(x['pto_at'])
        deals.append(dict(ch=ch, st=x['state'] or '', z5=z, z3=z[:3], epc=epc, inactive=epc in inactive, inst=i,
                          bi=span(s, i), bf=span(s, dz), fp=span(dz, pa), ps=span(pa, i), sp=span(i, pto), bp=span(s, pto)))

    groups = defaultdict(list)
    for w, days in WINDOWS.items():
        lo = asof - dt.timedelta(days=days)
        for d in deals:
            if not (lo < d['inst'] <= asof):
                continue
            for inc in ((0, 1) if d['ch'] == 'E' else (0,)):
                if inc == 0 and d['inactive']:
                    continue
                base = (w, d['ch'], inc)
                groups[('T', *base, 'ALL', '')].append(d)
                if d['st']:
                    groups[('S', *base, d['st'], '')].append(d)
                if d['z3']:
                    groups[('Z3', *base, d['z3'], '')].append(d)
                    groups[('Z5', *base, d['z5'], '')].append(d)
                if d['epc']:
                    if d['st']:
                        groups[('ES', *base, d['st'], d['epc'])].append(d)
                    if d['z3']:
                        groups[('EZ', *base, d['z3'], d['epc'])].append(d)

    agg = {'|'.join(map(str, k)): row(v) for k, v in sorted(groups.items())}
    data = json.load(open(OUT))
    data['AGG'] = agg
    data['META'] = {
        'as_of': asof.isoformat(),
        'src': f'Sales Reporting Data Pull {pull.rsplit(" ", 1)[-1][:10]} (Snowflake): signed to installed',
        'inactive_list': 'EPCs tab of the pull (no signed deal in 60 days, SunVena inactive)',
    }
    json.dump(data, open(OUT, 'w'), separators=(',', ':'))
    for w in WINDOWS:
        for ch, inc in (('D', 0), ('E', 0), ('E', 1)):
            print(f'{w} mo {ch} inc{inc}:', agg.get(f'T|{w}|{ch}|{inc}|ALL|'))
    print(len(agg), 'rows, as of', asof)


if __name__ == '__main__':
    main(sys.argv[1])
