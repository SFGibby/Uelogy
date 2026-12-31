"""Add bookings from the daily data pull that the Big Board file doesn't have yet.

Usage: python3 -I scripts/add-pull-bookings.py "<Sales Reporting Data Pull YYYY-MM-DD.xlsx>"

Run after load-big-board.py. Any deal in the pull's Deals tab signed on or after the
first day in bookings_fact, and not already there (booking, deal or partner id), is
added to lib/sales-ops/big-board-mock-data.json in the same shape. Only deal facts go
in: date, channel, product, financier, EPC, state, division, rep, value. No customer
details. Then rebuilds the roster.
"""
import datetime as dt, json, subprocess, sys
import openpyxl

OUT = 'lib/sales-ops/big-board-mock-data.json'
DIV = {'212': '212 (Stout/Walker)', 'Guzman': 'Guzman', 'Ganley': 'Ganley',
       'C Nielsen': 'Nielsen (Revo, Bouknight)', 'D Nielsen': 'Nielsen (Revo, Bouknight)',
       'Gutschmidt': 'Gutschmidt', 'Corporate': 'Rising Tide (Shillig/Thakur)'}
CHANNEL = {'Direct': 'Direct', 'EPC': '3rd Party', 'HVAC': 'HVAC'}

sys.path.insert(0, 'scripts')
from importlib import import_module
bb = import_module('load-big-board')  # derive() and set_date(): same rules as the main load


def main(pull):
    data = json.load(open(OUT))
    facts = data['bookings_fact']
    have = {str(b.get(k)) for b in facts for k in ('booking_id', 'deal_id', 'partner_deal_id') if b.get(k)}
    start = min(b['booked_date'] for b in facts)
    wb = openpyxl.load_workbook(pull, read_only=True)
    it = wb['Deals'].iter_rows(values_only=True)
    h = next(it)
    added = []
    for r in it:
        x = dict(zip(h, r))
        day = str(x['signed_at'] or '')[:10]
        ids = {str(x['booking_id']), str(x['deal_id']), str(x['partner_deal_id'])}
        if not day or day < start or ids & have:
            continue
        div = x['bookings_division'] or x['division']
        b = dict(
            booking_id=x['booking_id'], deal_id=x['deal_id'],
            region=DIV.get(div, div or 'Unassigned'), source_region=div or 'Unassigned',
            team=x['bookings_team'] or x['team'], rep_id=None, rep_name=x['closer_name_bookings'],
            dealer_channel=CHANNEL.get(x['channel'], x['channel']), product_mix=x['product_mix'],
            is_battery_only=x['battery_only'] in ('Y', True), financier=x['financier'], epc=x['epc'],
            state=x['state'], template_id=None, signed_at=day,
            installed_at=(str(x['installed_at'])[:10] if x['installed_at'] else None),
            cancelled_at=(str(x['cancelled_at'])[:10] if x['cancelled_at'] else None),
            status_current='cancelled' if x['cancelled_at'] else 'booked',
            current_contract_value_usd=x['contract_value_usd'], sales_partner=None,
            partner_deal_id=x['partner_deal_id'], rep_match=None, rep_candidates=None,
            source='daily data pull (not in the Big Board file yet)',
        )
        bb.set_date(b, day)
        b['date_basis'] = 'signed_at (data pull)'
        b['primary_vertical'], b['vertical_tags'] = bb.derive(b)
        facts.append(b)
        have |= ids
        added.append((day, b['dealer_channel'], b['state'], b['region']))
    if added:
        data['generated'] += f' | +{len(added)} from the data pull of {pull.rsplit("/", 1)[-1][-15:-5]}'
    json.dump(data, open(OUT, 'w'), indent=2)
    for a in sorted(added):
        print('added', *a)
    print(len(added), 'added;', len(facts), 'bookings')
    subprocess.run([sys.executable, '-I', 'scripts/build-roster.py'], check=True)


if __name__ == '__main__':
    main(sys.argv[1])
