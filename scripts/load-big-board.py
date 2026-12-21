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

# 3rd Party deals signed in the EPC's own CRM that never reached Merdeka (found
# 2026-12-18 by checking Amplify, Insightly and AMPS against Merdeka). Added by
# hand until Merdeka carries them; drop an entry once the export has the deal.
# Region/team copy the rep's other bookings. No customer names (public repo).
MANUAL_ADDS = [
    dict(booking_id='MANUAL_PLUGPV_20261213', booked_date='2026-12-13', epc='PlugPV', rep_name='Joshua Abreu',
         region='Precision', source_region='Precision', team='The Marathon', state='MA',
         financier=None, current_contract_value_usd=26100.0),
    dict(booking_id='MANUAL_PLUGPV_20261217', booked_date='2026-12-17', epc='PlugPV', rep_name='Joshua Abreu',
         region='Precision', source_region='Precision', team='The Marathon', state='MA',
         financier=None, current_contract_value_usd=26100.0),
    dict(booking_id='MANUAL_SUNSOLAR_20261216', booked_date='2026-12-16', epc='SunSolar', rep_name='Jonathan Ortega',
         region='Guzman Division', source_region='Movement', team='VGS Elite-NV', state='NV',
         financier='LightReach', current_contract_value_usd=None),
    dict(booking_id='MANUAL_EMPWR_20261218', booked_date='2026-12-18', epc='EMPWR', rep_name='Ashley Salmo',
         region='Bouknight / Revo', source_region='Bouknight', team='Bouknight', state='OH',
         financier='IGS', current_contract_value_usd=42588.0),
    # 2026-12-21 check (Amplify, Insightly, AMPS vs Merdeka, W50+W51): one more SunSolar deal.
    dict(booking_id='MANUAL_SUNSOLAR_20261218', booked_date='2026-12-18', epc='SunSolar', rep_name='Tayten Babb',
         region='Precision', source_region='Precision', team=None, state=None,
         financier=None, current_contract_value_usd=None),
]


def manual_row(a):
    b = dict(deal_id=a['booking_id'], rep_id=None, dealer_channel='3rd Party', product_mix='Solar',
             is_battery_only=False, template_id=None, installed_at=None, cancelled_at=None,
             status_current='booked', sales_partner=None, partner_deal_id=None, rep_match=None,
             rep_candidates=None, source='manual: EPC CRM, not in Merdeka yet')
    b.update({k: v for k, v in a.items() if k != 'booked_date'})
    set_date(b, a['booked_date'])
    b['signed_at'] = a['booked_date']
    b['date_basis'] = 'booked_date'
    return b


def derive(b):
    tags = []
    ch = b.get('dealer_channel') or ''
    fin = (b.get('financier') or '').lower()
    mix = b.get('product_mix') or ''
    if ch == 'HVAC': tags.append('HVAC')
    if ch == '3rd Party': tags.append('3rd Party')
    # Solrite = Solrite gave us the deal. Direct Solrite = one of our reps sold a
    # Solrite deal (sales partner SunPower). The export calls every Solrite deal
    # channel Direct, so go by sales partner, not channel (Sam, 2026-12-21).
    if ch == 'Direct' and fin == 'solrite':
        if (b.get('sales_partner') or '').lower() == 'sunpower':
            tags += ['Direct', 'Solrite', 'Direct Solrite']
        else:
            tags.append('Solrite')
    elif ch == 'Direct':
        tags.append('Direct')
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

    have = {b['booking_id'] for b in new['bookings_fact']}
    added = [a['booking_id'] for a in MANUAL_ADDS if a['booking_id'] not in have]
    new['bookings_fact'] += [manual_row(a) for a in MANUAL_ADDS if a['booking_id'] in added]

    for b in new['bookings_fact']:
        # Cobalt's Salesforce deals (v38+) spell this lender four ways.
        if (b.get('financier') or '').lower().replace('.', ' ').startswith('participate'):
            b['financier'] = 'Participate Energy'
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
        + (f', manual fixes: {", ".join(applied)}' if applied else '') \
        + (f', {len(added)} 3rd Party deals added by hand from EPC CRMs' if added else '')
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
