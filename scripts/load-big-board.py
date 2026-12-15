"""Load a Big Board export into lib/sales-ops/big-board-mock-data.json.

Usage: python3 -I scripts/load-big-board.py ~/Downloads/big-board-mock-data-vNN_YYYY-MM-DD.json

Applies the standing rules Sam has set, in order:
  1. Derive primary_vertical / vertical_tags on every booking.
  2. Keep the Company forecast line (81.75/wk) and ui_rules from the current file.
  3. Gutschmidt is not a region (removed 2026-12-08): drop its rules and forecast,
     roll its weekly history into Guzman Division.
  4. Manual booking fixes in MANUAL_FIXES below, re-applied on every load.
Then rebuilds lib/sales-ops/roster.json (scripts/build-roster.py).
"""
import json, subprocess, sys, datetime as dt

OUT = 'lib/sales-ops/big-board-mock-data.json'

# Sam's one-off corrections. Key = booking_id. Remove an entry once the export
# carries the right value on its own.
MANUAL_FIXES = {
    # 2026-12-09: Direct Solrite deals go off booking date; booked Tue Dec 8, export shows entry date Dec 9.
    'FD_48039': {'booked_date': '2026-12-08'},
    # 2026-12-09: Sierra Guy (IL) counts as a Solrite deal, not Direct, until Sam confirms more.
    'FD_48041': {'primary_vertical': 'Solrite', 'vertical_tags': ['Solrite']},
}


def derive(b):
    tags = []
    ch = b.get('dealer_channel') or ''
    fin = (b.get('financier') or '').lower()
    mix = b.get('product_mix') or ''
    if ch == 'HVAC': tags.append('HVAC')
    if ch == '3rd Party': tags.append('3rd Party')
    if ch == 'Direct':
        tags.append('Direct')
        if fin == 'solrite': tags += ['Solrite', 'Direct Solrite']
    elif fin == 'solrite':
        tags.append('Solrite')
    if b.get('is_battery_only') or mix == 'Storage Only': tags.append('Battery Only')
    p = 'Direct'
    if 'HVAC' in tags: p = 'HVAC'
    elif 'Direct Solrite' in tags: p = 'Direct Solrite'
    elif 'Solrite' in tags: p = 'Solrite'
    elif 'Battery Only' in tags and '3rd Party' not in tags: p = 'Battery Only'
    elif '3rd Party' in tags: p = '3rd Party'
    return p, tags


def set_date(b, day):
    d = dt.date.fromisoformat(day)
    y, w, _ = d.isocalendar()
    b['booked_date'] = day
    b['booked_at'] = f'{day}T00:00:00-07:00'
    b['booked_iso_week'] = f'{y}-W{w:02d}'
    b['booked_iso_year'] = y
    b['fiscal_quarter'] = f'{d.year}-Q{(d.month - 1) // 3 + 1}'
    b['date_basis'] = 'booking_date'


def main(src):
    new = json.load(open(src))
    old = json.load(open(OUT))

    for b in new['bookings_fact']:
        b['primary_vertical'], b['vertical_tags'] = derive(b)

    new['forecast'] = [f for f in new['forecast'] if f['region'] not in ('Company', 'Gutschmidt')] \
        + [f for f in old['forecast'] if f['region'] == 'Company']
    new['ui_rules'] = old.get('ui_rules', new.get('ui_rules'))

    new['region_rules'] = [r for r in new['region_rules'] if r['big_board_region'] != 'Gutschmidt']
    for r in new['region_rules']:
        r['source'] = r['source'].replace(' (when not in the Gutschmidt division)', '')
    key = lambda r: (r['iso_week'], r['dealer_channel'], r['product_mix'], r['is_solrite'], r['date_basis'])
    guz = {key(r): r for r in new['weekly_bookings'] if r['region'] == 'Guzman Division'}
    keep = []
    for r in new['weekly_bookings']:
        if r['region'] != 'Gutschmidt':
            keep.append(r); continue
        t = guz.get(key(r))
        if t:
            for f in ('bookings', 'cancelled_since', 'installed_since', 'contract_value_usd', 'rows_missing_value'):
                t[f] += r[f]
        else:
            r = dict(r, region='Guzman Division'); keep.append(r); guz[key(r)] = r
    new['weekly_bookings'] = keep

    byid = {b['booking_id']: b for b in new['bookings_fact']}
    applied = []
    for bid, fix in MANUAL_FIXES.items():
        b = byid.get(bid)
        if not b: continue
        fix = dict(fix)
        if 'booked_date' in fix: set_date(b, fix.pop('booked_date'))
        b.update(fix)
        applied.append(bid)

    new['generated'] = new['generated'].replace('; Gutschmidt split out as its own region', '') \
        + ' | loaded with verticals, Company 81.75 baseline, Gutschmidt removed' \
        + (f', manual fixes: {", ".join(applied)}' if applied else '')
    # Sam's call 2026-12-10: the region shows as BRS/Guzman.
    def rename(o):
        if isinstance(o, dict): return {k: rename(v) for k, v in o.items()}
        if isinstance(o, list): return [rename(v) for v in o]
        return o.replace('Guzman Division', 'BRS/Guzman') if isinstance(o, str) else o
    new = rename(new)
    json.dump(new, open(OUT, 'w'), indent=2)
    print('loaded', src, '| manual fixes applied:', applied or 'none')
    # The master roster (search, Scorecard, Reporting) comes from this load.
    subprocess.run([sys.executable, '-I', 'scripts/build-roster.py'], check=True)


if __name__ == '__main__':
    main(sys.argv[1])
