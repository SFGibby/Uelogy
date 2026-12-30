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
Web Lead (full pull or the latest leads-weekly file) is skipped (Enzy has that lead). Test rows are skipped.

Handoff check: the latest "*handoff-check*.xlsx" in the folder ("Lead
reconciliation" tab: every website lead since 12/21, whether Ty has it, whether
it dropped off the Merdeka export, and whether it was handed to Enzy, with the
Enzy status, closer and appointment). A lead on it that is missing from the
export is added; each matched lead gets a "handoff" record, and an Enzy handoff
fills in the closer and the appointment. The Enzy copy of a handed-off lead
(an EZ- Website lead set by Ty the same day) is dropped so it is not counted
twice. Run this last, after the Merdeka and Enzy loaders.

QC: Spam fails QC (bot); everything else passes the scrub on arrival.
DQ (Sam 2026-12-29): a website lead with no workable address (street number and
street plus a 5-digit ZIP) or no way to reach it (a real phone number or email) is
DQ the day it comes in (outcome not_qualified, dq_reason no_address / no_contact),
unless it already has an appointment. Ty's Unqualified is DQ with dq_reason
ty_unqualified. Every Merdeka website lead also gets merdeka_status.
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
    weekly_f = latest('leads-weekly_*.xlsx', folder)  # newer Enzy leads than the full pull
    if weekly_f:
        for r in ez.weekly_rows(weekly_f):
            if r['source'] == 'Web Lead': enzy_web.add(r['customer'].strip().lower())
    data = json.load(open(OUT))
    added_before = set(data.get('intake_added', []))
    data['leads'] = [l for l in data['leads'] if not l['lead_id'].startswith('WS-') and l['lead_id'] not in added_before]
    have = {l['lead_id'] for l in data['leads']}
    leads, added_cb, skipped, seen = [], [], {'test': 0, 'enzy': 0, 'on page': 0, 'dupe': 0}, set()
    rowmap = {}  # hash -> (row, status) for the DQ pass
    for r in read(allorg_f):
        k = mk.key(r)
        if not k: continue
        if k in seen: skipped['dupe'] += 1; continue
        seen.add(k)
        if is_test(r): skipped['test'] += 1; continue
        h = hashlib.sha1(k.encode()).hexdigest()[:8].upper()
        tr = ty.get(k)
        rowmap[h] = (r, ((tr or r).get('Lead Status') or r.get('Lead Status') or '').strip())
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
        setter = 'Tyw' if cobalt else ez.rep_name(owner) if owner else None  # Ty's leads: In-house, set by Tyw (Sam 2026-12-30)
        leads.append({
            'lead_id': lid, 'source': 'merdeka', 'lead_source': 'organic',
            'appt_source': 'in_house' if (cobalt or owner) else None,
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
    handoff(folder, data, ty_keys={k for k in ty}, rowmap=rowmap)
    dq_pass(data, rowmap)
    g = data['generated'].split(' + Merdeka website intake')[0]
    data['generated'] = f'{g} + Merdeka website intake {os.path.basename(allorg_f)}'
    json.dump(data, open(OUT, 'w'), indent=1)
    print(f'added {len(leads)} website leads ({len(added_cb)} Cobalt), skipped {skipped}, total {len(data["leads"])}')


def at_mt(v):
    v = (v or '').strip()
    if not v: return None
    if len(v) == 10: return mk.t(v)
    return v.replace(' ', 'T', 1)[:16] + ':00-07:00'


def handoff(folder, data, ty_keys, rowmap):
    f = latest('*handoff-check*.xlsx', folder)
    if not f: return
    rows = ez.read_sheet(f, 'Lead reconciliation')
    by_id = {l['lead_id']: l for l in data['leads']}
    added, matched, dropped_ez = 0, 0, 0
    for i, r in enumerate(rows):
        m = {'Email': r.get('Email'), 'Phone': r.get('Phone'), 'Account Address': r.get('Address'), 'Account Zip Code': r.get('Zip'),
             'First Name': r.get('Name'), 'Last Name': '', 'Account City': r.get('City')}
        k = mk.key(m)
        if not k or is_test(m): continue
        h = hashlib.sha1(k.encode()).hexdigest()[:8].upper()
        l = next((by_id[x] for x in (f'CB-{h}', f'WS-{h}', f'GL-{h}') if x in by_id), None)
        on_ty = (r.get("On Ty's list") or '').upper() == 'Y' or k in ty_keys or (r.get('Merdeka owner') or '').lower() == TY_OWNER \
            or (r.get('Enzy setter') or '').lower() == TY_OWNER
        if l is None:  # dropped off the export: build it from the check
            received = mk.t(r.get('Lead created (Merdeka)'))
            if not received: continue
            status = (r.get('Latest Merdeka status') or '').strip()
            outcome, has_appt, booked = STATUS.get(status, ('open', False, False))
            l = {
                'lead_id': f'CB-{h}' if on_ty else f'WS-{h}', 'source': 'merdeka', 'lead_source': 'organic',
                'appt_source': 'in_house' if on_ty else None, 'dq_reason': 'other' if outcome == 'not_qualified' else None, 'pnb_reason': None,
                'received_at': received, 'state': (r.get('State') or '').upper() or None, 'region': None,
                'scrub_result': 'clean', 'scrubbed_at': received, 'assigned_at': received if on_ty else None,
                'setter': 'Tyw' if on_ty else None, 'first_call_at': received if status else None, 'call_attempts': 1 if status else 0,
                'approval': None, 'approved_by': None, 'approved_at': None, 'appt_set_at': received if has_appt else None, 'appt_at': None,
                'closer': None, 'outcome': outcome, 'qualified': None, 'deal_id': None, 'booked_at': None, 'revenue': None, 'self_gen_match_deal_id': None,
            }
            data['leads'].append(l); by_id[l['lead_id']] = l; added += 1
            if on_ty: data.setdefault('intake_added', []).append(l['lead_id'])
        matched += 1
        rowmap.setdefault(h, (m | {'Account Zip Code': r.get('Zip')}, (r.get('Latest Merdeka status') or '').strip()))
        enzy = (r.get('In Enzy') or '').strip().lower()
        enzy = 'yes' if enzy == 'yes' else 'phone_only' if enzy.startswith('phone') else 'no'
        e_at, e_status, appt = at_mt(r.get('Enzy created (MT)')), (r.get('Enzy status') or '').strip() or None, at_mt(r.get('Enzy appt (local)'))
        status = (r.get('Latest Merdeka status') or '').strip()
        l['handoff'] = {
            'on_ty': on_ty, 'dropped': (r.get('Dropped off export') or '').upper().startswith('Y'),
            'merdeka_status': status or None, 'enzy': enzy,
            'enzy_at': e_at if enzy == 'yes' else None, 'enzy_status': e_status if enzy == 'yes' else None,
            'appt_at': appt if enzy == 'yes' else None, 'checked': os.path.basename(f)[-15:-5], 'row': i + 2,
        }
        if enzy == 'yes':
            closer = ez.rep_name(r.get('Enzy closer'))
            if closer and closer != 'Tyw': l['closer'] = closer
            if e_status == 'Appointment Scheduled' or appt:
                l['appt_set_at'] = l['appt_set_at'] or e_at
                l['appt_at'] = appt
            if e_status == 'Following Up': l['outcome'] = 'follow_up'
            # The Enzy copy of this lead: an EZ- Website lead Ty set the same day.
            d = (e_at or '')[:10]
            dup = [x for x in data['leads'] if x['lead_id'].startswith('EZ-') and x['lead_source'] == 'organic'
                   and (x.get('setter') or '').lower() in ('tyw', 'ty whittaker') and x['received_at'][:10] == d]
            for x in dup: data['leads'].remove(x); by_id.pop(x['lead_id'], None); dropped_ez += 1
    data['leads'].sort(key=lambda l: (l['received_at'], l['lead_id']))
    data['intake_added'] = sorted(set(data.get('intake_added', [])))
    data['handoff_check'] = os.path.basename(f)
    print(f'handoff check {os.path.basename(f)}: {matched} matched, {added} added (off the export), {dropped_ez} Enzy duplicates dropped')


def workable_address(r):
    street = re.match(r'\s*\d+[A-Za-z]?\s+\S+', r.get('Account Address') or '')
    zip5 = re.match(r'\s*\d{5}', r.get('Account Zip Code') or '') or re.search(r'\b\d{5}\b', r.get('Account Address') or '')
    return bool(street and zip5)


def reachable(r):
    p = re.sub(r'\D', '', r.get('Phone') or '')[-10:]
    if len(p) == 10 and len(set(p)) > 2 and p[0] not in '01': return True
    e = (r.get('Email') or '').strip().lower()
    return bool(re.match(r'^[^@\s]+@[^@\s]+\.[a-z]{2,}$', e)) and not mk.PLACEHOLDER.search(e)


def dq_pass(data, rowmap):
    n = {'no_contact': 0, 'no_address': 0, 'ty_unqualified': 0}
    for l in data['leads']:
        if l['lead_source'] != 'organic' or l['lead_id'][:3] not in ('CB-', 'WS-'): continue
        got = rowmap.get(l['lead_id'][3:])
        if not got: continue
        r, status = got
        l['merdeka_status'] = status or None
        if status == 'Unqualified':
            l['outcome'], l['dq_reason'] = 'not_qualified', 'ty_unqualified'; n['ty_unqualified'] += 1
            continue
        if l.get('appt_set_at') or l.get('appt_at') or l.get('booked_at') or l.get('scrub_result') == 'bot': continue
        why = 'no_contact' if not reachable(r) else 'no_address' if not workable_address(r) else None
        if why:
            l['outcome'], l['dq_reason'] = 'not_qualified', why; n[why] += 1
    print(f'DQ: {n}')


if __name__ == '__main__':
    main(os.path.expanduser(sys.argv[1] if len(sys.argv) > 1 else '~/Downloads'))
