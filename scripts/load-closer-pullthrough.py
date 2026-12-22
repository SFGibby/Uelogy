#!/usr/bin/env python3
"""Load WIN's "Closer Pullthrough 2026" HTML into lib/sales-ops/closer-pullthrough.json.

Usage: python3 -I scripts/load-closer-pullthrough.py ~/Downloads/"Closer Pullthrough 2026.html"

The HTML embeds every 2026 signed deal (`const D = {...}`). We keep only rep-level
counts per channel and state, and per signed month: no booking IDs, setters or customer data,
because Sales Ops pages are public. Rules match the HTML: only deals with
inrep == "Yes" (HVAC and no-rep deals are out), outcome decides the bucket.
"""
import json, re, sys
from pathlib import Path

src = Path(sys.argv[1]).expanduser().read_text()
script = re.findall(r'<script[^>]*>(.*?)</script>', src, flags=re.S)[0]
i = script.index('const D = ') + len('const D = ')
D, _ = json.JSONDecoder().raw_decode(script[i:])

BUCKET = {'Installed': 'i', 'Active, not installed': 'a', 'Cancelled': 'c'}
# Same person under two names in the source; fold the second into the first (Sam, 2026-12-22).
ALIASES = {'Matthew Horton': 'Matt Horton'}
reps, months = {}, {}
for d in D['deals']:
    if d.get('inrep') != 'Yes':
        continue
    ch = d['ch']
    r = reps.setdefault(d['rk'], {'rep': d['rep'], 'team': '', 'tl': '', 'by': {}})
    if d.get('team') and d['sold'] >= r['tl']:
        r['tl'], r['team'] = d['sold'], d['team']
    st = d.get('st') or '??'
    b = BUCKET.get(d['out'])
    # Per rep, per channel, per state: [signed, installed, active, cancelled, last sold]
    c = r['by'].setdefault(ch, {}).setdefault(st, [0, 0, 0, 0, ''])
    c[0] += 1
    if b:
        c['iac'.index(b) + 1] += 1
    c[4] = max(c[4], d['sold'])
    # Per signed month, per channel, per state: [signed, installed, active, cancelled]
    m = months.setdefault(d['sold'][:7], {}).setdefault(ch, {}).setdefault(st, [0, 0, 0, 0])
    m[0] += 1
    if b:
        m['iac'.index(b) + 1] += 1

for k in [k for k, r in reps.items() if r['rep'] in ALIASES]:
    src = reps.pop(k)
    dst = next((r for r in reps.values() if r['rep'] == ALIASES[src['rep']]), None)
    if dst is None:
        src['rep'] = ALIASES[src['rep']]; reps[k] = src; continue
    for ch, by in src['by'].items():
        for st, v in by.items():
            c = dst['by'].setdefault(ch, {}).setdefault(st, [0, 0, 0, 0, ''])
            for i in range(4):
                c[i] += v[i]
            c[4] = max(c[4], v[4])

out = {
    'asof': D['asof'],
    'channels': ['Direct', '3rd Party', 'SolRite'],
    'reps': sorted(({k: v for k, v in r.items() if k != 'tl'} for r in reps.values()), key=lambda r: r['rep']),
    'months': dict(sorted(months.items())),
}
dest = Path(__file__).resolve().parent.parent / 'lib/sales-ops/closer-pullthrough.json'
dest.write_text(json.dumps(out, separators=(',', ':')))
cells = [v for r in reps.values() for by in r['by'].values() for v in by.values()]
tot = sum(v[0] for v in cells)
ins = sum(v[1] for v in cells)
print(f"wrote {dest.name}: {len(reps)} reps, {tot} signed, {ins} installed, pullthrough {ins/tot:.1%}, {dest.stat().st_size//1024} KB")
