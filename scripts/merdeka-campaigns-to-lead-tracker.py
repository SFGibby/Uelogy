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
  *Aged Lead List*Report*.pdf         Guiding Light's dialing report on the aged list (Denis):
                                      result and dial count per lead, matched by phone
  Ashborn*Field Appointments*.xlsx    Ashborn's Oregon field appointments, set from our
                                      Pitched Not Booked (PNB) list; one row per appointment ID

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
    {'id': 'ashborn', 'name': 'Ashborn', 'type': 'appointment', 'status': 'pilot', 'contact': 'Ashborn',
     'requires_approval': False, 'submission': False, 'pilot_caps': [], 'cost_per_unit': 150,
     'routing': 'Oregon field appointments Ashborn sets from our Pitched Not Booked (PNB) list. $150 an appointment; reschedules are free.'},
    {'id': 'energy_pal', 'name': 'Energy Pal', 'type': 'lead', 'status': 'setup', 'contact': None,
     'requires_approval': False, 'submission': True, 'pilot_caps': [], 'cost_per_unit': None,
     'routing': 'Leads assigned out to Energy Pal. Tracked as assigned only.'},
]
SETTER = {'cobalt': 'Ty Whittaker (Cobalt)', 'guiding_light': 'Guiding Light', 'energy_pal': 'Energy Pal', 'ashborn': 'Ashborn'}
PREFIX = {'cobalt': 'CB', 'guiding_light': 'GL', 'energy_pal': 'EP', 'ashborn': 'AB'}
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


def latest(pattern, folder):
    files = sorted(glob.glob(os.path.join(folder, pattern)), key=os.path.getmtime)
    return files[-1] if files else None


# Guiding Light report result -> (outcome, scrub_result, appointment set?)
GL_RESULT = {
    'Appointment': ('open', 'clean', True), 'Callback / follow-up': ('follow_up', 'clean', False),
    'Not interested': ('not_interested', 'clean', False), 'Service request': ('not_qualified', 'clean', False),
    'Bad phone number': ('open', 'bad_info', False),
}


def gl_report(folder):
    """phone digits -> (result, total dials) from Denis's PDF, plus the report day."""
    import subprocess
    f = latest('*Aged Lead List*Report*.pdf', folder)
    if not f: return {}, None
    txt = subprocess.run(['pdftotext', '-layout', f, '-'], capture_output=True, text=True).stdout
    out = {}
    for line in txt.splitlines():
        m = re.search(r'(\d{3}-\d{3}-\d{4})\s+.*?\s([A-Z]{2})\s{2,}(.+?)\s{2,}((?:\d+\s+){5}\d+)', line)
        if not m: continue
        status = re.sub(r'\s+', ' ', m.group(3)).strip()
        status = 'Still being worked' if status.startswith('S') and 'being worked' in status else status
        dials = [int(x) for x in m.group(4).split()]
        out.setdefault(re.sub(r'\D', '', m.group(1)), (status, dials[5]))
    day = dt.date.fromtimestamp(os.path.getmtime(f)).isoformat()
    return out, day


def xlsx_rows(f):
    """First sheet of an .xlsx as lists of cell values (no openpyxl here)."""
    import zipfile, xml.etree.ElementTree as ET
    ns = {'m': 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
    z = zipfile.ZipFile(f)
    ss = [''.join(t.text or '' for t in si.iter('{%s}t' % ns['m']))
          for si in ET.fromstring(z.read('xl/sharedStrings.xml')).findall('m:si', ns)] if 'xl/sharedStrings.xml' in z.namelist() else []
    out = []
    for row in ET.fromstring(z.read('xl/worksheets/sheet1.xml')).iter('{%s}row' % ns['m']):
        d = {}
        for c in row.findall('m:c', ns):
            v = c.find('m:v', ns)
            col = ''.join(ch for ch in c.get('r') if ch.isalpha())
            d[col] = ss[int(v.text)] if c.get('t') == 's' and v is not None else (v.text if v is not None else None)
        out.append(d)
    return out


def xl_time(v):
    """Excel serial (Mountain time) -> ISO string."""
    if not v: return None
    x = dt.datetime(1899, 12, 30) + dt.timedelta(days=float(v))
    return x.strftime('%Y-%m-%dT%H:%M:00-07:00')


def ashborn_leads(folder):
    f = latest('Ashborn*Field Appointments*.xlsx', folder)
    if not f: return []
    by = {}
    for d in xlsx_rows(f):
        appt_id = (d.get('H') or '').strip()
        if not appt_id.startswith('APT-'): continue
        addr = ' '.join((d.get('D') or '').lower().replace(',', ' ').split())
        k = 'a:' + addr
        appt = d.get('B') and xl_time(float(d['B']) + float(d.get('C') or 0))
        setat = xl_time(d.get('G'))
        kind = (d.get('F') or '').strip()
        if k in by:  # a reschedule: same homeowner, new time
            by[k]['appt_at'] = max(by[k]['appt_at'] or '', appt or '') or None
            continue
        closer = (d.get('I') or '').strip() or None
        outcome = (d.get('J') or '').strip().lower()
        by[k] = {
            'lead_id': f"AB-{hashlib.sha1(k.encode()).hexdigest()[:8].upper()}",
            'source': 'ashborn', 'received_at': setat, 'state': 'OR', 'region': None,
            'scrub_result': 'clean', 'scrubbed_at': setat, 'assigned_at': setat, 'setter': 'Ashborn',
            'first_call_at': setat, 'call_attempts': 1,
            'approval': None, 'approved_by': None, 'approved_at': None,
            'appt_set_at': setat, 'appt_at': appt, 'closer': closer,
            'outcome': OUTCOME.get(outcome.capitalize(), 'open'), 'qualified': None,
            'deal_id': None, 'booked_at': None, 'revenue': None, 'self_gen_match_deal_id': None,
            'list': 'PNB' if 'PNB' in kind else ('Inbound' if 'nbound' in kind else None),
        }
    return list(by.values())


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

    report, report_day = gl_report(folder)
    gl_phone = {re.sub(r'\D', '', r.get('Phone') or '')[-10:]: k for k, r in gl.items()}
    gl_result = {gl_phone[p]: v for p, v in report.items() if p in gl_phone}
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
        scrub = 'clean'
        attempts = 1 if first or status else 0
        if c == 'guiding_light' and k in gl_result:  # Denis's dialing report
            res, dials = gl_result[k]
            attempts = max(attempts, dials)  # the report has no call dates, so first_call_at stays Merdeka's
            if res in GL_RESULT:
                outcome, scrub, has_appt = GL_RESULT[res]
                if has_appt: appt = appt or t(report_day)
        leads.append({
            'lead_id': f'{PREFIX[c]}-{hashlib.sha1(k.encode()).hexdigest()[:8].upper()}',
            'source': c, 'received_at': received,
            'state': (r.get('State Code') or o.get('State Code') or enzy_state(enzy.get(k)) or '').upper() or None, 'region': None,
            'scrub_result': scrub, 'scrubbed_at': received, 'assigned_at': received, 'setter': SETTER[c],
            'first_call_at': first, 'call_attempts': attempts,
            'approval': None, 'approved_by': None, 'approved_at': None,
            'appt_set_at': appt, 'appt_at': None, 'closer': None,
            'outcome': outcome, 'qualified': None,
            'deal_id': None, 'booked_at': None, 'revenue': None, 'self_gen_match_deal_id': None,
        })
    leads += ashborn_leads(folder)
    print(f'Guiding Light report: {len(report)} rows, {len(gl_result)} matched to the list')
    leads.sort(key=lambda l: (l['received_at'], l['lead_id']))
    data = {'generated': f'{dt.date.today()} from Merdeka back office exports (Cobalt, Guiding Light, Energy Pal), Guiding Light dialing report and Ashborn appointments',
            'sources': SOURCES, 'leads': leads}
    json.dump(data, open(out, 'w'), indent=1)
    by = {}
    for l in leads: by[l['source']] = by.get(l['source'], 0) + 1
    print(f'wrote {len(leads)} leads to {out}: {by}')


if __name__ == '__main__':
    folder = os.path.expanduser(sys.argv[1] if len(sys.argv) > 1 else '~/Downloads')
    out = sys.argv[2] if len(sys.argv) > 2 else os.path.expanduser(f'~/Downloads/lead-tracker-campaigns_{dt.date.today()}.json')
    main(folder, out)
