"""Count every website submission on the Lead page the day it comes in.

Usage: python3 -I scripts/merdeka-website-intake.py ~/Downloads

The Merdeka loader (merdeka-campaigns-to-lead-tracker.py) only brings in the
website leads that went to a campaign (Cobalt, Guiding Light). Intake counts
everything at the first step, so this adds every other row of the latest
"All Time Organic*.csv" (Merdeka Organic Leads card) as a Website lead:
  - owner tyw@cobaltpower.com, or on the latest "Ty Organics*.csv": Cobalt (CB-,
    same ID the Merdeka loader gives it, so a later full load matches up)
  - any other owner: In-house, worked by that rep (WS-)
  - no owner: Not assigned yet (WS-)
Leads already on the page (CB-, GL-) are left alone. Re-running replaces the WS-
leads and the CB- leads this script added. Run it after the Merdeka loader and
before or after the Enzy loader. A Merdeka row whose customer is also an Enzy
Web Lead is skipped (Enzy has that lead). Test rows are skipped.

QC: Spam fails QC (bot); everything else passes the scrub on arrival.
Names, emails, phones and addresses are only used to match rows. Never written.
"""
import csv, glob, hashlib, importlib.util, json, os, re, sys

OUT = 'lib/sales-ops/lead-tracker-data.json'
TY_OWNER = 'tyw@cobaltpower.com'
HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('mk', os.path.join(HERE, 'merdeka-campaigns-to-lead-tracker.py'))
mk = importlib.util.module_from_spec(spec); spec.loader.exec_module(mk)
spec = importlib.util.spec_from_file_location('ez', os.path.join(HERE, 'enzy-organic-to-lead-tracker.py'))
ez = importlib.util.module_from_spec(spec); spec.loader.exec_module(ez)

# Merdeka lead status -> (outcome, appointment set?, booked?)
STATUS = {
    '': ('open', False, False), 'New': ('open', False, False),
    'Attempting - No Connection': ('open', False, False),
    'Attempting - Connected': ('follow_up', False, False),
    'FDC': ('open', False, False),
    'Scheduled': ('open', True, False),
    'Pitched': ('follow_up', True, False),
    'Booked': ('closed', True, True), 'Sale Verified': ('closed', True, True), 'Installed': ('closed', True, True),
    'Unqualified': ('not_qualified', False, False),
    'Not interested': ('not_interested', False, False),
    'Spam': ('not_qualified', False, False),
}


def latest(pattern, folder):
    files = sorted(glob.glob(os.path.join(folder, pattern)), key=os.path.getmtime)
    return files[-1] if files else None


def read(path):
    if not path: return []
    with open(path, encoding='utf-8-sig') as f:
        return list(csv.DictReader(f))


def is_test(r):
    e = (r.get('Email') or '').lower()
    n = f"{r.get('First Name', '')} {r.get('Last Name', '')} {r.get('Account City', '')}".lower()
    return e.endswith('@sunpower.com') or bool(re.search(r'\b(test|fake|notreal)\b', n))


def main(folder):
    allorg_f, ty_f = latest('All Time Organic*.csv', folder), latest('Ty Organics*.csv', folder)
    if not allorg_f: sys.exit('no All Time Organic*.csv in ' + folder)
    ty = {mk.key(r): r for r in read(ty_f) if mk.key(r)}
    enzy_f = latest('organic-website-leads-enzy_*.xlsx', folder)
    enzy_web = set()
    if enzy_f:
        for r in ez.read_sheet(enzy_f, 'all_organic_leads'):
            if r.get('source') == 'Web Lead': enzy_web.add((r.get('customer') or '').strip().lower())
    data = json.load(open(OUT))
    added_before = set(data.get('intake_added', []))
    data['leads'] = [l for l in data['leads'] if not l['lead_id'].startswith('WS-') and l['lead_id'] not in added_before]
    have = {l['lead_id'] for l in data['leads']}
    leads, added_cb, skipped, seen = [], [], {'test': 0, 'enzy': 0, 'on page': 0, 'dupe': 0}, set()
    for r in read(allorg_f):
        k = mk.key(r)
        if not k: continue
        if k in seen: skipped['dupe'] += 1; continue
        seen.add(k)
        if is_test(r): skipped['test'] += 1; continue
        h = hashlib.sha1(k.encode()).hexdigest()[:8].upper()
        if f'CB-{h}' in have or f'GL-{h}' in have: skipped['on page'] += 1; continue
        if f"{r.get('First Name', '')} {r.get('Last Name', '')}".strip().lower() in enzy_web: skipped['enzy'] += 1; continue
        owner = (r.get('Lead Owner') or '').strip().lower()
        t = ty.get(k)
        cobalt = owner == TY_OWNER or t is not None
        src = t or r
        status = (src.get('Lead Status') or r.get('Lead Status') or '').strip()
        outcome, has_appt, booked = STATUS.get(status, ('open', False, False))
        received = mk.t(r.get('Lead Created At'))
        if not received: continue
        updated = mk.t(src.get('Lead Updated At')) or received
        first = mk.t(r.get('First Attempted Date')) or (updated if status not in ('', 'New') else None)
        lid = f'CB-{h}' if cobalt else f'WS-{h}'
        setter = 'Cobalt' if cobalt else ez.rep_name(owner) if owner else None
        leads.append({
            'lead_id': lid, 'source': 'merdeka', 'lead_source': 'organic',
            'appt_source': 'cobalt' if cobalt else ('in_house' if owner else None),
            'dq_reason': 'other' if outcome == 'not_qualified' and status != 'Spam' else None, 'pnb_reason': None,
            'received_at': received, 'state': (r.get('State Code') or '').upper() or None, 'region': None,
            'scrub_result': 'bot' if status == 'Spam' else 'clean', 'scrubbed_at': received,
            'assigned_at': received if (cobalt or owner) else None, 'setter': setter,
            'first_call_at': first, 'call_attempts': 1 if first else 0,
            'approval': None, 'approved_by': None, 'approved_at': None,
            'appt_set_at': updated if has_appt else None, 'appt_at': None, 'closer': None,
            'outcome': outcome, 'qualified': None,
            'deal_id': None, 'booked_at': updated if booked else None, 'revenue': None, 'self_gen_match_deal_id': None,
        })
        if cobalt: added_cb.append(lid)
    data['leads'] += leads
    data['leads'].sort(key=lambda l: (l['received_at'], l['lead_id']))
    data['intake_added'] = sorted(added_cb)
    g = data['generated'].split(' + Merdeka website intake')[0]
    data['generated'] = f'{g} + Merdeka website intake {os.path.basename(allorg_f)}'
    json.dump(data, open(OUT, 'w'), indent=1)
    print(f'added {len(leads)} website leads ({len(added_cb)} Cobalt), skipped {skipped}, total {len(data["leads"])}')


if __name__ == '__main__':
    main(os.path.expanduser(sys.argv[1] if len(sys.argv) > 1 else '~/Downloads'))
