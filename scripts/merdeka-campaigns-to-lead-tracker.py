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
  Ty Organics*.csv                    Ty's current organics (12/22 on); newest file wins and its
                                      status beats the other Ty files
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

# Programs (Lead page S8 v2, 2026-12-22): anything that brings us leads or appointments.
# role = lead (a lead source), appointment (an appointment source) or both. Code, name and
# role never change; only status does. No costs in v2.
SOURCES = [
    {'id': 'organic', 'code': 'ORG', 'name': 'Website', 'role': 'lead', 'status': 'live', 'contact': None,
     'routing': 'Our own organic leads from Merdeka.'},
    {'id': 'historic', 'code': 'HIST', 'name': 'Aged', 'role': 'lead', 'status': 'live', 'contact': None,
     'routing': 'Aged organic lead list (Guiding Light 5/9 list).'},
    {'id': 'pnb', 'code': 'PNB', 'name': 'PNB', 'role': 'lead', 'status': 'live', 'contact': None,
     'routing': 'Our Pitched Not Booked list, worked by Ashborn.'},
    # Cobalt (Ty Whittaker) counts as In-house, set by Tyw (Sam 2026-12-30); no separate Cobalt program.
    {'id': 'guiding_light', 'code': 'GL', 'name': 'Guiding Light', 'role': 'appointment', 'status': 'live', 'contact': 'Guiding Light',
     'routing': 'Out-of-market aged leads dialed by Guiding Light. Results come from their dialing report.'},
    {'id': 'ashborn', 'code': 'ASH', 'name': 'Ashborn', 'role': 'both', 'status': 'pilot', 'contact': 'Ashborn',
     'routing': 'Oregon field appointments Ashborn sets from our PNB list, plus its own inbound leads.'},
    # In-house has to be listed here too, or load-lead-tracker drops Ty's leads (the Enzy step
    # also adds it; it keeps whichever copy is already there).
    {'id': 'in_house', 'code': 'INH', 'name': 'In-house', 'role': 'appointment', 'status': 'live', 'contact': None,
     'routing': 'Our own setters, including Ty Whittaker (Tyw), setting the appointment in Merdeka or Enzy.'},
]
# Each old campaign -> (lead source, appointment source). The setter is the appointment source: a group, never a person.
PROGRAMS = {'cobalt': ('organic', 'in_house'), 'guiding_light': ('historic', 'guiding_light')}
SETTER = {'cobalt': 'Tyw', 'guiding_light': 'Guiding Light', 'energy_pal': 'Energy Pal', 'ashborn': 'Ashborn'}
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


def is_test(r):
    """Obvious test submissions (e.g. 'Really NotReal' in city 'Fake')."""
    name = f"{r.get('First Name') or ''} {r.get('Last Name') or ''}".lower()
    return (r.get('Account City') or '').strip().lower() == 'fake' or 'notreal' in name.replace(' ', '') or name.strip() in ('test test', 'test')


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


# Guiding Light report result -> (outcome, scrub_result, appointment set?, dq_reason)
# A bad number found while dialing is a scrub miss: Unqualified / wrong number, not Rejected (S8 v2).
GL_RESULT = {
    'Appointment': ('open', 'clean', True, None), 'Callback / follow-up': ('follow_up', 'clean', False, None),
    'Not interested': ('not_interested', 'clean', False, None), 'Service request': ('not_qualified', 'clean', False, 'other'),
    'Bad phone number': ('not_qualified', 'clean', False, 'wrong_number'),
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
            'source': 'ashborn', 'lead_source': 'ashborn' if 'nbound' in kind else 'pnb', 'appt_source': 'ashborn',
            'dq_reason': None, 'pnb_reason': None, 'received_at': setat, 'state': 'OR', 'region': None,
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
    for pat in ('Ty Organics*.csv', 'Ty Dispositions.csv', 'Ty Leads 10_19*.csv', 'Ty Leads (Live)*.csv'):
        for r in rows(pat, folder):
            if is_test(r): continue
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
        if c not in PROGRAMS: continue  # Energy Pal is off the Lead page (Sam 2026-12-23)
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
        scrub, dq = 'clean', None
        attempts = 1 if first or status else 0
        if c == 'guiding_light' and k in gl_result:  # Denis's dialing report
            res, dials = gl_result[k]
            attempts = max(attempts, dials)  # the report has no call dates, so first_call_at stays Merdeka's
            if res in GL_RESULT:
                outcome, scrub, has_appt, dq = GL_RESULT[res]
                if has_appt: appt = appt or t(report_day)
        leads.append({
            'lead_id': f'{PREFIX[c]}-{hashlib.sha1(k.encode()).hexdigest()[:8].upper()}',
            'source': c, 'lead_source': PROGRAMS[c][0], 'appt_source': PROGRAMS[c][1],
            'dq_reason': dq, 'pnb_reason': None, 'received_at': received,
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
    data = {'generated': f'{dt.date.today()} from Merdeka back office exports (Cobalt, Guiding Light), Guiding Light dialing report and Ashborn appointments',
            'sources': SOURCES, 'leads': leads}
    json.dump(data, open(out, 'w'), indent=1)
    by = {}
    for l in leads: by[(l['lead_source'], l['appt_source'])] = by.get((l['lead_source'], l['appt_source']), 0) + 1
    print(f'wrote {len(leads)} leads to {out}: {by}')


if __name__ == '__main__':
    folder = os.path.expanduser(sys.argv[1] if len(sys.argv) > 1 else '~/Downloads')
    out = sys.argv[2] if len(sys.argv) > 2 else os.path.expanduser(f'~/Downloads/lead-tracker-campaigns_{dt.date.today()}.json')
    main(folder, out)
