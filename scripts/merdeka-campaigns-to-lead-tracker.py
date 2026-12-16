"""Turn Merdeka back-office CSV exports into a Lead Tracker JSON (campaign view).

Usage:
  python3 -I scripts/merdeka-campaigns-to-lead-tracker.py ~/Downloads [out.json]
  python3 -I scripts/load-lead-tracker.py out.json

Reads from the folder (Merdeka "Ty Leads", "Guiding Light" and "Organic Leads"
shared dashboards, CSV button on each card):
  All Time Organic*.csv               status, first attempt and owner for every organic lead
  Ty Dispositions.csv                 Ty's worked leads
  Ty Leads 10_19 - 11_18.csv          Ty group 2
  Ty Leads (Live)*.csv                Ty live feed
  Guiding Light 5_9*.csv              leads sent to Guiding Light
  Enzy Ty Whittaker setter leads.csv  Enzy Sell > Leads filtered to Setter = Ty Whittaker
                                      (Ty group 1 lives in Enzy; matched to Merdeka by address)

Campaigns: Cobalt (Ty Whittaker: Merdeka owner tyw@cobaltpower.com, a Ty card,
or setter Ty in Enzy), Guiding Light (on the Guiding Light card), Energy Pal
(listed with no submissions until someone marks which went to them). A Ty
submission outside CA that is also on the Guiding Light list goes to Guiding Light.

Names, emails, phones and addresses are only used to match rows across files.
They are never written out; lead IDs are a hash of the match key.
"""
import csv, glob, hashlib, json, os, re, sys, datetime as dt

TY_OWNER = 'tyw@cobaltpower.com'

SOURCES = [
    {'id': 'cobalt', 'name': 'Cobalt', 'type': 'lead', 'status': 'live', 'contact': 'Ty Whittaker',
     'requires_approval': False, 'submission': True, 'pilot_caps': [], 'cost_per_unit': None,
     'routing': 'California organic leads worked by Ty Whittaker (Cobalt) in Merdeka.'},
    {'id': 'guiding_light', 'name': 'Guiding Light', 'type': 'lead', 'status': 'live', 'contact': 'Denis',
     'requires_approval': False, 'submission': True, 'pilot_caps': [], 'cost_per_unit': None,
     'routing': 'Out-of-market organic leads sent to Guiding Light. Results come from Denis\'s report.'},
    {'id': 'energy_pal', 'name': 'Energy Pal', 'type': 'lead', 'status': 'setup', 'contact': None,
     'requires_approval': False, 'submission': True, 'pilot_caps': [], 'cost_per_unit': None,
     'routing': 'Leads assigned out to Energy Pal. Tracked as assigned only.'},
]
SETTER = {'cobalt': 'Ty Whittaker (Cobalt)', 'guiding_light': 'Guiding Light', 'energy_pal': 'Energy Pal'}
PREFIX = {'cobalt': 'CB', 'guiding_light': 'GL', 'energy_pal': 'EP'}
OUTCOME = {'Unqualified': 'not_qualified', 'Not interested': 'not_interested', 'Attempting - Connected': 'follow_up'}
APPT = {'Scheduled', 'Booked'}
PLACEHOLDER = re.compile(r'^(test@|none@|na@|noemail|no@)|@(test|example)\.com$')


def rows(pattern, folder):
    files = sorted(glob.glob(os.path.join(folder, pattern)), key=os.path.getmtime)
    if not files: return []
    with open(files[-1], encoding='utf-8-sig') as f:
        return list(csv.DictReader(f))


def key(r):
    e = (r.get('Email') or '').strip().lower()
    if e and not PLACEHOLDER.search(e): return 'e:' + e
    p = re.sub(r'\D', '', r.get('Phone') or '')[-10:]
    if len(p) == 10 and len(set(p)) > 2: return 'p:' + p
    a = ' '.join((r.get('Account Address') or '').lower().split())
    return 'a:' + a + '|' + (r.get('Account Zip Code') or '')[:5] if a else None


def akey(addr, zip_=''):
    m = re.match(r'\s*(\d+)\s+([a-z0-9]+)', (addr or '').lower())
    return (m.group(1), m.group(2)) if m else None


ENZY_STATUS = {  # Enzy lead status -> (outcome, appointment set?)
    'Unassigned': ('open', False), 'Appointment Scheduled': ('open', True), 'H.O. No Showed': ('no_show', False),  # change logs: none ever had an appointment
    'Not Interested': ('not_interested', False), 'Following Up': ('follow_up', False), 'DQ': ('not_qualified', False),
}


def enzy_state(r):
    m = re.search(r', ([A-Z]{2}) \d{5}', (r or {}).get('Address') or '')
    return m.group(1) if m else None


def t(d):
    d = (d or '').strip()[:10]
    return f'{d}T12:00:00-07:00' if re.match(r'\d{4}-\d\d-\d\d$', d) else None


def main(folder, out):
    allorg = {key(r): r for r in rows('All Time Organic*.csv', folder) if key(r)}
    camp = {}  # key -> (campaign, row)
    for pat in ('Ty Dispositions.csv', 'Ty Leads 10_19*.csv', 'Ty Leads (Live)*.csv'):
        for r in rows(pat, folder):
            k = key(r)
            if k: camp.setdefault(k, ('cobalt', r))
    for k, r in allorg.items():
        if (r.get('Lead Owner') or '').lower() == TY_OWNER: camp.setdefault(k, ('cobalt', r))
    by_addr = {}
    for k, r in allorg.items():
        a = akey(r.get('Account Address'))
        if a: by_addr.setdefault(a, k)
    enzy = {}
    for r in rows('Enzy Ty Whittaker setter leads.csv', folder):
        a = akey(r.get('Address'))
        k = by_addr.get(a) if a else None
        if not k: continue
        enzy[k] = r
        camp.setdefault(k, ('cobalt', allorg[k]))
    gl = {}
    for r in rows('Guiding Light 5_9*.csv', folder):
        k = key(r)
        if k: gl[k] = r
    for k, r in gl.items():
        if k in camp and camp[k][0] == 'cobalt':
            st = (camp[k][1].get('State Code') or r.get('State Code') or '').upper()
            if st and st != 'CA': camp[k] = ('guiding_light', r)
        else:
            camp.setdefault(k, ('guiding_light', r))

    leads = []
    for k, (c, r) in camp.items():
        o = allorg.get(k, {})
        status = r.get('Lead Status') or o.get('Lead Status') or ''
        received = t(r.get('Lead Created At') or o.get('Lead Created At'))
        if not received: continue
        first = t(o.get('First Attempted Date'))
        appt = t(o.get('Lead Updated At')) or received if status in APPT else None
        outcome = OUTCOME.get(status, 'open')
        e = enzy.get(k) if c == 'cobalt' else None
        if e and e.get('Lead Status') in ENZY_STATUS:  # Enzy holds Ty's dispositions
            outcome, has_appt = ENZY_STATUS[e['Lead Status']]
            appt = appt or (received if has_appt else None)
            if e['Lead Status'] != 'Unassigned': status = status or e['Lead Status']
        leads.append({
            'lead_id': f'{PREFIX[c]}-{hashlib.sha1(k.encode()).hexdigest()[:8].upper()}',
            'source': c, 'received_at': received,
            'state': (r.get('State Code') or o.get('State Code') or enzy_state(enzy.get(k)) or '').upper() or None, 'region': None,
            'scrub_result': 'clean', 'scrubbed_at': received, 'assigned_at': received, 'setter': SETTER[c],
            'first_call_at': first, 'call_attempts': 1 if first or status else 0,
            'approval': None, 'approved_by': None, 'approved_at': None,
            'appt_set_at': appt, 'appt_at': None, 'closer': None,
            'outcome': outcome, 'qualified': None,
            'deal_id': None, 'booked_at': None, 'revenue': None, 'self_gen_match_deal_id': None,
        })
    leads.sort(key=lambda l: (l['received_at'], l['lead_id']))
    data = {'generated': f'{dt.date.today()} from Merdeka back office exports (Cobalt, Guiding Light, Energy Pal)',
            'sources': SOURCES, 'leads': leads}
    json.dump(data, open(out, 'w'), indent=1)
    by = {}
    for l in leads: by[l['source']] = by.get(l['source'], 0) + 1
    print(f'wrote {len(leads)} leads to {out}: {by}')


if __name__ == '__main__':
    folder = os.path.expanduser(sys.argv[1] if len(sys.argv) > 1 else '~/Downloads')
    out = sys.argv[2] if len(sys.argv) > 2 else os.path.expanduser(f'~/Downloads/lead-tracker-campaigns_{dt.date.today()}.json')
    main(folder, out)
