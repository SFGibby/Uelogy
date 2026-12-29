"""Count new organic leads per day per state from Merdeka's "All Time Organic" export.

Usage:
  python3 -I scripts/load-organic-intake.py ~/Downloads            (newest All Time Organic*.csv)
  python3 -I scripts/load-organic-intake.py path/to/file.csv

Merdeka: Reports > Organic Leads shared dashboard > All Time Organic card > CSV.

State comes from the lead's State Code. Most website submissions only carry a
street line, so when State Code is blank the state is taken from the phone's
area code (basis "phone"); with neither it is "Unknown". Only counts are
written: no names, emails, phones or addresses.

Each row also counts the leads with no workable address: a lead needs a street
number and street name plus a 5-digit ZIP to be knocked or designed. Rows are
[day, state, basis, leads, no workable address].
"""
import csv, glob, json, os, re, sys, datetime as dt
from collections import Counter

OUT = 'lib/sales-ops/organic-intake.json'
AREA = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'us-area-codes.json')))


def pick(path):
    if os.path.isdir(path):
        files = sorted(glob.glob(os.path.join(path, 'All Time Organic*.csv')), key=os.path.getmtime)
        if not files: sys.exit(f'no All Time Organic*.csv in {path}')
        return files[-1]
    return path


def state_of(r):
    s = (r.get('State Code') or '').strip().upper()
    if len(s) == 2: return s, 'address'
    m = re.search(r',\s*([A-Z]{2})\s+\d{5}', r.get('Account Address') or '')
    if m: return m.group(1), 'address'
    ph = re.sub(r'\D', '', r.get('Phone') or '')[-10:]
    if len(ph) == 10 and ph[:3] in AREA: return AREA[ph[:3]], 'phone'
    return 'Unknown', 'none'


def workable(r):
    street = re.match(r'\s*\d+[A-Za-z]?\s+\S+', r.get('Account Address') or '')
    zip5 = re.match(r'\s*\d{5}', r.get('Account Zip Code') or '') or re.search(r'\b\d{5}\b', r.get('Account Address') or '')
    return bool(street and zip5)


def main(path):
    path = pick(path)
    with open(path, encoding='utf-8-sig') as f:
        rows = list(csv.DictReader(f))
    c, bad = Counter(), Counter()
    for r in rows:
        d = (r.get('Lead Created At') or '')[:10]
        if not re.match(r'\d{4}-\d{2}-\d{2}$', d): continue
        st, basis = state_of(r)
        c[(d, st, basis)] += 1
        if not workable(r): bad[(d, st, basis)] += 1
    days = sorted({k[0] for k in c})
    data = {
        'generated': f"{dt.datetime.now():%Y-%m-%d %H:%M} from Merdeka All Time Organic ({os.path.basename(path)})",
        'through': days[-1],
        'counts': [[d, s, b, n, bad[(d, s, b)]] for (d, s, b), n in sorted(c.items())],
    }
    json.dump(data, open(OUT, 'w'), separators=(',', ':'))
    tot = sum(c.values()); ph = sum(n for (d, s, b), n in c.items() if b == 'phone')
    print(f'{sum(bad.values())} with no workable address')
    print(f'{tot} leads, {days[0]} to {days[-1]}; state from phone area code on {ph}; -> {OUT}')


if __name__ == '__main__':
    main(os.path.expanduser(sys.argv[1] if len(sys.argv) > 1 else '~/Downloads'))
