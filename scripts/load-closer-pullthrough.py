#!/usr/bin/env python3
"""Load WIN's "Closer Pullthrough 2026" HTML into lib/sales-ops/closer-pullthrough.json.

Usage: python3 -I scripts/load-closer-pullthrough.py ~/Downloads/"Closer Pullthrough 2026.html"

The HTML embeds every 2026 signed deal (`const D = {...}`). We keep only rep-level
counts per channel and per signed month: no booking IDs, setters or customer data,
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
reps, months = {}, {}
for d in D['deals']:
    if d.get('inrep') != 'Yes':
        continue
    ch = d['ch']
    r = reps.setdefault(d['rk'], {'rep': d['rep'], 'team': '', 'tl': '', 'by': {}})
    if d.get('team') and d['sold'] >= r['tl']:
        r['tl'], r['team'] = d['sold'], d['team']
    c = r['by'].setdefault(ch, {'s': 0, 'i': 0, 'a': 0, 'c': 0, 'last': '', 'st': {}})
    c['s'] += 1
    b = BUCKET.get(d['out'])
    if b:
        c[b] += 1
    c['last'] = max(c['last'], d['sold'])
    if d.get('st'):
        c['st'][d['st']] = max(c['st'].get(d['st'], ''), d['sold'])
    m = months.setdefault(d['sold'][:7], {}).setdefault(ch, {'s': 0, 'i': 0, 'a': 0, 'c': 0})
    m['s'] += 1
    if b:
        m[b] += 1

out = {
    'asof': D['asof'],
    'channels': ['Direct', '3rd Party', 'SolRite'],
    'reps': sorted(({k: v for k, v in r.items() if k != 'tl'} for r in reps.values()), key=lambda r: r['rep']),
    'months': dict(sorted(months.items())),
}
dest = Path(__file__).resolve().parent.parent / 'lib/sales-ops/closer-pullthrough.json'
dest.write_text(json.dumps(out, separators=(',', ':')))
tot = sum(c['s'] for r in reps.values() for c in r['by'].values())
ins = sum(c['i'] for r in reps.values() for c in r['by'].values())
print(f"wrote {dest.name}: {len(reps)} reps, {tot} signed, {ins} installed, pullthrough {ins/tot:.1%}, {dest.stat().st_size//1024} KB")
