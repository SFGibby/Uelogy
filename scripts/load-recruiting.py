"""Load a recruiting export into lib/sales-ops/recruiting-data.json.

Usage:
  python3 -I scripts/load-recruiting.py ~/Downloads/recruiting-data-vNN_YYYY-MM-DD.json
  /usr/local/bin/python3 scripts/load-recruiting.py ~/Downloads/recruiting-data-vNN_YYYY-MM-DD.xlsx

JSON shape: {generated, recruits: [...]}.
XLSX: a "Recruits" tab, one row per recruit or dealer, headers = field names
(see the Fields tab of ~/Downloads/Recruiting Template.xlsx).

The page is public, so names, phones, emails and addresses are dropped on load.
Weekly goals are not in this file: Divisionals set them on the page.
"""
import json, sys, datetime as dt

OUT = 'lib/sales-ops/recruiting-data.json'
FIELDS = ['recruit_id', 'type', 'division', 'team', 'docs_sent_at', 'signed_at', 'onboarded_at', 'dropped_at', 'onboarding_step']
TIMES = [f for f in FIELDS if f.endswith('_at')]
PII = ('name', 'phone', 'email', 'address', 'street', 'ssn', 'dob', 'birth')
ALIASES = {'Guzman Division': 'BRS/Guzman', 'Dealers': 'Dealer'}


def norm_time(v):
    if v in (None, ''): return None
    if isinstance(v, dt.datetime):
        return (v if v.tzinfo else v.replace(tzinfo=dt.timezone(dt.timedelta(hours=-7)))).isoformat()
    if isinstance(v, dt.date): return f'{v.isoformat()}T12:00:00-07:00'
    s = str(v).strip()
    if len(s) == 10: return f'{s}T12:00:00-07:00'  # date only: noon MT so it never slips a day
    if 'T' not in s: s = s.replace(' ', 'T', 1)
    if not (s.endswith('Z') or '+' in s[10:] or '-' in s[10:]): s += '-07:00'
    return s


def read_xlsx(path):
    import openpyxl
    wb = openpyxl.load_workbook(path, data_only=True)
    ws = wb['Recruits'] if 'Recruits' in wb.sheetnames else wb.worksheets[0]
    rows = list(ws.iter_rows(values_only=True))
    head = [str(h).strip().lower().replace(' ', '_') if h else '' for h in rows[0]]
    recs = [dict(zip(head, r)) for r in rows[1:] if any(c not in (None, '') for c in r)]
    return {'recruits': recs, 'generated': f'{dt.date.today()} from {path.split("/")[-1]}'}


def main(path):
    new = read_xlsx(path) if path.endswith('.xlsx') else json.load(open(path))
    divisions = sorted({f['region'] for f in json.load(open('lib/sales-ops/big-board-mock-data.json'))['forecast']
                        if f.get('region') and f['region'] not in ('Company', 'Unassigned')})
    dropped, problems, out = set(), [], []
    for i, raw in enumerate(new['recruits']):
        for k in raw:
            if k not in FIELDS and any(p in k.lower() for p in PII): dropped.add(k)
        r = {f: raw.get(f) for f in FIELDS}
        for f in TIMES: r[f] = norm_time(r[f])
        for f in ('recruit_id', 'division', 'team', 'onboarding_step'):
            r[f] = None if r[f] in (None, '') else str(r[f]).strip()
        r['division'] = ALIASES.get(r['division'], r['division'])
        r['type'] = (str(r['type'] or '').strip().lower() or ('dealer' if r['division'] == 'Dealer' else 'rep'))
        if r['type'] == 'dealer': r['division'] = 'Dealer'  # dealers are their own division for now
        if not r['recruit_id'] or not r['docs_sent_at']: problems.append(f'row {i + 2}: missing recruit_id or docs_sent_at'); continue
        if r['type'] not in ('rep', 'dealer'): problems.append(f'{r["recruit_id"]}: type must be rep or dealer'); continue
        if r['division'] not in divisions: problems.append(f'{r["recruit_id"]}: unknown division {r["division"]!r} (use one of {divisions})'); continue
        out.append(r)
    dupes = len(out) - len({r['recruit_id'] for r in out})
    json.dump({'generated': new.get('generated') or f'{dt.date.today()} from {path.split("/")[-1]}', 'recruits': out},
              open(OUT, 'w'), indent=1)
    print(f'loaded {len(out)} recruits from {path}')
    if dupes: print(f'WARNING: {dupes} duplicate recruit_id(s)')
    if dropped: print('dropped personal columns:', sorted(dropped))
    if problems: print(f'skipped {len(problems)}:', *problems[:20], sep='\n  ')


if __name__ == '__main__':
    main(sys.argv[1])
