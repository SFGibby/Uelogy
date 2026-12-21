"""Which organic leads booked a deal, for the Lead page.

Usage: python3 -I scripts/load-organic-bookings.py matches.txt [states.txt]

states.txt: "merdeka_no:ST,..." from each project's homeowner state (detail API).

matches.txt is built in the Merdeka back office (browser console, signed in):
every lead on the Organic Leads > All Time Organic card is matched to Merdeka
projects (Project Management, all 39k) on first + last name, then kept only if
the project's homeowner also matches on email, phone, or ZIP + house number,
and the project came in on or after the lead. One line per match:

  lead_hash~lead_created~lead_status~lead_owner~merdeka_no~submitted~status~type~rep~matched_on

lead_hash is the same 8-char SHA-1 of the lead key that
merdeka-campaigns-to-lead-tracker.py uses for lead IDs, so a booked lead can
be tied to its Cobalt / Guiding Light campaign. No customer details are stored.
"""
import json, sys, datetime as dt

OUT = 'lib/sales-ops/organic-bookings.json'
LT = 'lib/sales-ops/lead-tracker-data.json'
STATUS = {'ACTIVE': 'Active', 'COMPLETED': 'Completed', 'PENDING_CANCELATION': 'Pending cancel',
          'CANCELLED': 'Cancelled', 'ONHOLD': 'On hold'}
# Guiding Light deals signed in Sunder Enerflo (team "Convoy - Guiding Light",
# legacy office 12507, agreement Completed). Checked 2026-12-21. These came
# through Convoy, not Merdeka, so the name match above can't find them.
ENERFLO_GL = [
    {'deal': 'Enerflo W64Y8RFTM', 'booked_date': '2026-12-04', 'lead_date': None, 'status': 'Active', 'product': 'Solar',
     'rep': 'Jeremy Brackett', 'campaign': 'guiding_light', 'matched_on': 'enerflo', 'lead_ids': [], 'state': 'CA'},
    {'deal': 'Enerflo 6P9763GWC', 'booked_date': '2026-12-15', 'lead_date': None, 'status': 'Active', 'product': 'Solar',
     'rep': 'Jeremy Brackett', 'campaign': 'guiding_light', 'matched_on': 'enerflo', 'lead_ids': [], 'state': 'CA'},
]
PRODUCT = {'SOLAR': 'Solar', 'BATTERY_ONLY': 'Battery only', 'HVAC_TETRA': 'HVAC', 'ROOFING': 'Roofing'}


def main(src, states=None):
    st_of = dict(x.split(':') for x in open(states).read().strip().split(',')) if states else {}
    camp = {}
    for l in json.load(open(LT))['leads']:
        camp[l['lead_id'].split('-', 1)[1]] = l['source']
    deals = {}
    for line in open(src).read().strip().splitlines():
        h, lead, _ls, _own, no, sub, st, typ, rep, by = line.split('~')
        d = deals.get(no)
        c = camp.get(h)
        if d:  # same deal matched from a second lead row: keep the earliest lead, any campaign
            d['lead_ids'] = sorted(set(d['lead_ids'] + [h]))
            d['lead_date'] = min(d['lead_date'], lead)
            d['campaign'] = d['campaign'] or c
            continue
        deals[no] = {'deal': no, 'booked_date': sub, 'lead_date': lead, 'status': STATUS.get(st, st.title()),
                     'product': PRODUCT.get(typ, typ.title()), 'rep': rep.title() if rep.isupper() else rep,
                     'campaign': c, 'matched_on': by, 'lead_ids': [h], 'state': st_of.get(no)}
    for d in ENERFLO_GL: deals[d['deal']] = d
    rows = sorted(deals.values(), key=lambda d: (d['booked_date'], d['deal']), reverse=True)
    json.dump({'generated': f'{dt.datetime.now():%Y-%m-%d %H:%M} from Merdeka All Time Organic matched to Merdeka projects',
               'deals': rows}, open(OUT, 'w'), indent=1)
    by = {}
    for d in rows: by[d['campaign'] or 'none'] = by.get(d['campaign'] or 'none', 0) + 1
    print(f'{len(rows)} booked deals from organic leads; by campaign {by} -> {OUT}')


if __name__ == '__main__':
    main(*sys.argv[1:3])
