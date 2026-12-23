"""Add Enzy's organic leads (Web Lead, Referral, Event, Arbor) to the Lead page.

Usage: python3 -I scripts/enzy-organic-to-lead-tracker.py ~/Downloads/organic-website-leads-enzy_YYYY-MM-DD.xlsx

The workbook comes from Snowflake (WH_DEV.CSF_ENZY.RAW_LEADS, leadSource field),
"leads" tab. Replaces every EZ- lead in lib/sales-ops/lead-tracker-data.json and
leaves the Merdeka campaign leads alone. Rows noted "likely test" are skipped.

Programs: Web Lead -> Organic (our website), Referral, Event and Arbor are their
own lead sources. The appointment source is In-house (our own Enzy setters).
Customer names are used only to hash the lead ID and are never written.
Setter and closer are rep names taken from their work email.

Enzy status -> outcome:
  Submitted -> closed + booked (booked date = Salesforce Closed Won date if
  matched, else the sat date). A deal signed in Salesforce before the lead was
  created is not counted as booked by the lead program (closed, not booked).
  Appointment Scheduled / Reschedule Needed -> open (sat date set -> follow up),
  Following Up -> follow_up, Not Interested -> not_interested,
  H.O. No-Showed -> no_show, Cancelled -> cancelled,
  DQ / Credit Failed -> not_qualified (reason other).
"""
import hashlib, json, os, re, sys, zipfile, datetime as dt
import xml.etree.ElementTree as ET

OUT = 'lib/sales-ops/lead-tracker-data.json'
ROSTER = 'lib/sales-ops/roster.json'
NS = '{http://schemas.openxmlformats.org/spreadsheetml/2006/main}'
LEAD_SOURCE = {'Web Lead': 'organic', 'Referral': 'referral', 'Event': 'event', 'Arbor': 'arbor'}
NEW_PROGRAMS = [
    {'id': 'referral', 'code': 'REF', 'name': 'Referral', 'role': 'lead', 'status': 'live', 'contact': None,
     'routing': 'Customer referrals entered in Enzy (lead source Referral).'},
    {'id': 'event', 'code': 'EVT', 'name': 'Event', 'role': 'lead', 'status': 'live', 'contact': None,
     'routing': 'Leads from events, entered in Enzy (lead source Event).'},
    {'id': 'arbor', 'code': 'ARB', 'name': 'Arbor', 'role': 'lead', 'status': 'live', 'contact': None,
     'routing': 'Arbor leads, entered in Enzy (lead source Arbor).'},
    {'id': 'in_house', 'code': 'INH', 'name': 'In-house', 'role': 'appointment', 'status': 'live', 'contact': None,
     'routing': 'Our own reps setting the appointment in Enzy.'},
]
ORGANIC_ROUTING = 'Our own website leads: Merdeka, plus Enzy leads with lead source Web Lead.'


def read_sheet(path, name):
    z = zipfile.ZipFile(path)
    wb = ET.fromstring(z.read('xl/workbook.xml'))
    sheets = [s.get('name') for s in wb.iter(NS + 'sheet')]
    ss = []
    if 'xl/sharedStrings.xml' in z.namelist():
        ss = [''.join(t.text or '' for t in si.iter(NS + 't')) for si in ET.fromstring(z.read('xl/sharedStrings.xml')).findall(NS + 'si')]
    root = ET.fromstring(z.read(f'xl/worksheets/sheet{sheets.index(name) + 1}.xml'))
    rows = []
    for r in root.iter(NS + 'row'):
        row = {}
        for c in r.findall(NS + 'c'):
            col, t, v = re.match(r'[A-Z]+', c.get('r')).group(), c.get('t'), c.find(NS + 'v')
            if t == 'inlineStr': row[col] = ''.join(x.text or '' for x in c.iter(NS + 't'))
            elif t == 's': row[col] = ss[int(v.text)]
            else: row[col] = v.text if v is not None else None
        rows.append(row)
    head = rows[0]
    return [{head[k]: (v or '').strip() for k, v in r.items() if k in head} for r in rows[1:]]


def rep_name(email):
    if not email: return None
    parts = [p for p in email.split('@')[0].split('.') if p not in ('brs', 'amb')]
    return ' '.join(p.capitalize() for p in parts) or None


def at(d):
    return f'{d}T12:00:00-07:00' if d else None


def main(path):
    rows = read_sheet(path, 'leads')
    roster = {r['name'].lower(): r for r in json.load(open(ROSTER))['reps']}
    data = json.load(open(OUT))
    have = {s['id'] for s in data['sources']}
    data['sources'] += [p for p in NEW_PROGRAMS if p['id'] not in have]
    for s in data['sources']:
        if s['id'] == 'organic': s['routing'] = ORGANIC_ROUTING
    today = dt.date.today().isoformat()
    leads, skipped, seen = [], 0, {}
    for r in rows:
        if 'test' in r.get('note', '').lower(): skipped += 1; continue
        src = LEAD_SOURCE.get(r['source'])
        if not src: skipped += 1; continue
        status, created, sat = r.get('enzy_status', ''), r['created'], r.get('sat_date') or None
        appts = int(r.get('appts') or 0)
        setter, closer = rep_name(r.get('setter')), rep_name(r.get('closer'))
        sf = r.get('salesforce_deal_name_match', '')
        signed = r.get('signed_flag', '').lower() == 'true'
        won = re.match(r'Closed Won (\d{4}-\d\d-\d\d)', sf) if signed else None
        before = 'BEFORE lead date' in sf
        outcome, dq, booked = 'open', None, None
        if status == 'Submitted' or won:
            outcome = 'closed'
            if not before: booked = won.group(1) if won else (sat or created)
        elif status == 'Following Up': outcome = 'follow_up'
        elif status == 'Not Interested': outcome = 'not_interested'
        elif status.startswith('H.O. No'): outcome = 'no_show'
        elif status == 'Cancelled': outcome = 'cancelled'
        elif status in ('DQ', 'Credit Failed'): outcome, dq = 'not_qualified', 'other'
        elif sat and sat <= today: outcome = 'follow_up'
        has_appt = bool(sat or appts or booked or status in ('Appointment Scheduled', 'Reschedule Needed', 'Submitted') or status.startswith('H.O. No'))
        appt_at = sat or (booked if booked else None)
        rep = roster.get((closer or '').lower()) or roster.get((setter or '').lower()) or {}
        key = f"{r['source']}|{created}|{r.get('customer', '').lower()}"
        seen[key] = seen.get(key, 0) + 1
        if seen[key] > 1: key += f'|{seen[key]}'  # same customer entered twice the same day
        leads.append({
            'lead_id': 'EZ-' + hashlib.sha1(key.encode()).hexdigest()[:8].upper(),
            'source': 'enzy', 'lead_source': src, 'appt_source': 'in_house' if has_appt or setter else None,
            'dq_reason': dq, 'pnb_reason': None,
            'received_at': at(created), 'state': rep.get('state'), 'region': rep.get('division') or 'Unassigned',
            'scrub_result': 'clean', 'scrubbed_at': at(created), 'assigned_at': at(created),
            'setter': setter, 'first_call_at': at(created), 'call_attempts': 1,
            'approval': None, 'approved_by': None, 'approved_at': None,
            'appt_set_at': at(created) if has_appt else None, 'appt_at': at(appt_at),
            'closer': closer, 'outcome': outcome, 'qualified': None,
            'deal_id': None, 'booked_at': at(booked), 'revenue': None, 'self_gen_match_deal_id': None,
        })
    ids = [l['lead_id'] for l in leads]
    if len(ids) != len(set(ids)): sys.exit('duplicate EZ- lead ids')
    data['leads'] = [l for l in data['leads'] if not l['lead_id'].startswith('EZ-')] + leads
    data['generated'] = f"{data['generated'].split(' + Enzy')[0]} + Enzy organic {os.path.basename(path)}"
    json.dump(data, open(OUT, 'w'), indent=1)
    print(f'{len(leads)} Enzy leads ({skipped} skipped), {sum(1 for l in leads if l["booked_at"])} booked, total {len(data["leads"])}')


if __name__ == '__main__':
    main(os.path.expanduser(sys.argv[1]))
