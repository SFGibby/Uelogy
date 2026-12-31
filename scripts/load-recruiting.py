"""Load the weekly recruiting export into lib/sales-ops/recruiting-data.json.

Usage:
  python3 -I scripts/load-recruiting.py ~/Downloads/recruiting-mock-data-vNN_YYYY-MM-DD.json
  /usr/local/bin/python3 scripts/load-recruiting.py ~/Downloads/recruiting-mock-data-vNN_YYYY-MM-DD.xlsx

Input: {generated, weekly_recruiting: [...], excluded_bulk_load?, notes?} (xlsx: same tab names).
One row per ISO week per division, counted from Enzy accounts.

Rules (Sam):
- made_first_sale is left off the page for now, so it is not loaded.
- Only rows with counts_toward_big_board (Cobalt, Other and No org drop out).
- Division names follow the org chart (division + leader). Gutschmidt is its own division (Sam 2026-12-30).
"""
import json, sys, datetime as dt
from collections import defaultdict

OUT = 'lib/sales-ops/recruiting-data.json'
DIVISION = {
    'Guzman Division': 'Guzman', 'BRS/Guzman': 'Guzman', 'Virtual': 'Dealer',
    "Solar's Dead": '212 (Stout/Walker)', 'Precision': 'Ganley',
    'Bouknight / Revo': 'Nielsen (Revo, Bouknight)', 'Rising Tide': 'Rising Tide (Shillig/Thakur)',
}
FLOWS = ['new_accounts', 'still_active', 'deactivated', 'bulk_cleanup_deactivated', 'reactivated', 'net_headcount_change']
STOCKS = ['active_headcount_week_end']


def read_xlsx(path):
    import openpyxl
    wb = openpyxl.load_workbook(path, data_only=True)
    def tab(name):
        if name not in wb.sheetnames: return []
        rows = list(wb[name].iter_rows(values_only=True))
        head = [str(h).strip() if h else '' for h in rows[0]]
        return [dict(zip(head, r)) for r in rows[1:] if any(c not in (None, '') for c in r)]
    notes = {r['item']: r['detail'] for r in tab('notes') if r.get('item')}
    return {'generated': f'{dt.date.today()} from {path.split("/")[-1]}', 'weekly_recruiting': tab('weekly_recruiting'),
            'excluded_bulk_load': tab('excluded_bulk_load'), 'notes': notes}


def truthy(v):
    return v is True or str(v).strip().lower() in ('true', 'yes', '1', 'y')


def day(v):
    return v.date().isoformat() if isinstance(v, dt.datetime) else v.isoformat() if isinstance(v, dt.date) else str(v)[:10]


def main(path):
    src = read_xlsx(path) if path.endswith('.xlsx') else json.load(open(path))
    merged, skipped = {}, defaultdict(int)
    for r in src['weekly_recruiting']:
        if not truthy(r.get('counts_toward_big_board')):
            skipped[r.get('region')] += 1
            continue
        div = DIVISION.get(r['region'], r['region'])
        key = (r['iso_week'], div)
        m = merged.setdefault(key, {'iso_week': r['iso_week'], 'week_start': day(r['week_start']), 'week_end': day(r['week_end']),
                                    'division': div, **{f: None for f in FLOWS + STOCKS}})
        for f in FLOWS + STOCKS:
            v = r.get(f)
            if v not in (None, ''): m[f] = (m[f] or 0) + int(v)
    weeks = sorted(merged.values(), key=lambda x: (x['iso_week'], x['division']))
    bulk = src.get('excluded_bulk_load') or []
    data = {
        'generated': f"{src.get('generated') or dt.date.today()} ({path.split('/')[-1]})",
        # Public page: name the system, not the warehouse table.
        'source': 'Counted from Enzy user accounts.',
        'excluded': [f"{b.get('accounts')} accounts bulk-loaded on {str(b.get('created'))[:10]} are left out of New recruits (a bulk load, not recruiting)." for b in bulk],
        'cleanup_note': (src.get('notes') or {}).get('bulk_cleanup_deactivated') and
            'Cleanup = dormant accounts switched off in one Enzy cleanup (none had a deal since Nov 1). Kept out of Deactivated so normal attrition stays readable; headcount and Net change include it.',
        'weeks': weeks,
    }
    json.dump(data, open(OUT, 'w'), indent=1)
    print(f'loaded {len(weeks)} division-weeks ({weeks[0]["iso_week"]} to {weeks[-1]["iso_week"]}) from {path}')
    print('divisions:', sorted({w['division'] for w in weeks}))
    if skipped: print('left out (not on the Big Board):', dict(skipped))


if __name__ == '__main__':
    main(sys.argv[1])
