"""Add Enzy's organic leads (Web Lead, Referral, Event, Arbor) to the Lead page.

Usage: python3 -I scripts/enzy-organic-to-lead-tracker.py ~/Downloads/organic-website-leads-enzy_YYYY-MM-DD.xlsx [~/Downloads/leads-weekly_YYYY-MM-DD.xlsx]

Optional second file: the weekly Enzy leads workbook ("All Enzy leads" tab: Week,
Created (MT), Lead source, Name, City, State, Status, Setter, Closer, Appt). It is
newer than the full organic pull, so its organic rows are merged on top: a lead
already in the full pull (same source and customer, created within a day) takes
the weekly status, setter and closer; any other organic lead is added. The full
pull keeps every lead from before the weekly window. Appt is a scheduled time, not
a sat date: it marks that the lead has an appointment and becomes the appointment
time when there is no sat or booked date.

The workbook comes from Snowflake (WH_DEV.CSF_ENZY.RAW_LEADS, leadSource field),
"all_organic_leads" tab (older pulls: "leads"). Replaces every EZ- lead in lib/sales-ops/lead-tracker-data.json and
leaves the Merdeka campaign leads alone. Rows noted "likely test" are skipped.

Programs: Web Lead -> Website (program id organic), Referral and Arbor -> Arbor; Event leads are skipped. The appointment source is In-house (our own Enzy setters).
Customer names are used only to hash the lead ID and are never written.
State is the lead's own state (city_state, "City, ST"). With no state there, the
Web Lead tab's state is used only if its street and ZIP are filled in and the ZIP
belongs to that state. If anything disagrees or is missing, the state is left
empty and the page shows it as Undetermined (Sam 2026-12-28).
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
# Event leads are left off the Lead page (Sam 2026-12-23).
# Enzy's Referral leads are Arbor leads (Sam 2026-12-28), so both go under Arbor.
LEAD_SOURCE = {'Web Lead': 'organic', 'Referral': 'arbor', 'Arbor': 'arbor'}
NEW_PROGRAMS = [
    {'id': 'arbor', 'code': 'ARB', 'name': 'Arbor', 'role': 'lead', 'status': 'live', 'contact': None,
     'routing': 'Arbor leads, entered in Enzy (lead source Arbor or Referral). Counted from Dec 1, 2026.'},
    {'id': 'in_house', 'code': 'INH', 'name': 'In-house', 'role': 'appointment', 'status': 'live', 'contact': None,
     'routing': 'Our own setters, including Ty Whittaker (Tyw), setting the appointment in Merdeka or Enzy.'},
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


# First three ZIP digits per state. Used only to confirm a state, never to guess one.
ZIP3 = {
    'AL': [(350, 369)], 'AK': [(995, 999)], 'AZ': [(850, 865)], 'AR': [(716, 729)], 'CA': [(900, 961)],
    'CO': [(800, 816)], 'CT': [(60, 69)], 'DE': [(197, 199)], 'DC': [(200, 205)], 'FL': [(320, 349)],
    'GA': [(300, 319), (398, 399)], 'HI': [(967, 968)], 'ID': [(832, 838)], 'IL': [(600, 629)], 'IN': [(460, 479)],
    'IA': [(500, 528)], 'KS': [(660, 679)], 'KY': [(400, 427)], 'LA': [(700, 714)], 'ME': [(39, 49)],
    'MD': [(206, 219)], 'MA': [(10, 27), (55, 55)], 'MI': [(480, 499)], 'MN': [(550, 567)], 'MS': [(386, 397)],
    'MO': [(630, 658)], 'MT': [(590, 599)], 'NE': [(680, 693)], 'NV': [(889, 898)], 'NH': [(30, 38)],
    'NJ': [(70, 89)], 'NM': [(870, 884)], 'NY': [(100, 149)], 'NC': [(270, 289)], 'ND': [(580, 588)],
    'OH': [(430, 459)], 'OK': [(730, 749)], 'OR': [(970, 979)], 'PA': [(150, 196)], 'RI': [(28, 29)],
    'SC': [(290, 299)], 'SD': [(570, 577)], 'TN': [(370, 385)], 'TX': [(750, 799), (733, 733), (885, 885)],
    'UT': [(840, 847)], 'VT': [(50, 59)], 'VA': [(220, 246), (201, 201)], 'WA': [(980, 994)], 'WV': [(247, 268)],
    'WI': [(530, 549)], 'WY': [(820, 831)],
}


def zip_state(z):
    m = re.match(r'(\d{5})(-\d{4})?$', (z or '').strip())
    if not m: return None
    n = int(m.group(1)[:3])
    hits = [st for st, rs in ZIP3.items() if any(a <= n <= b for a, b in rs)]
    if 'MA' in hits and 'VT' in hits: hits = ['MA']  # 055xx is Massachusetts
    return hits[0] if len(hits) == 1 else None


def lead_state(r, addr):
    """The lead's state, or None (Undetermined) if there is any doubt."""
    m = re.search(r',\s*([A-Z]{2})$', r.get('city_state', ''))
    st = m.group(1) if m and m.group(1) in ZIP3 else None
    if addr:  # Web Lead with a full address: the ZIP must agree
        a_st, z = addr.get('state', '').upper(), zip_state(addr.get('zip'))
        a_ok = addr.get('street') and a_st in ZIP3 and z == a_st
        if st: return st if (not z or z == st) and (not a_st or a_st == st) else None
        return a_st if a_ok else None
    return st


def rep_name(email):
    if not email: return None
    parts = [p for p in email.split('@')[0].split('.') if p not in ('brs', 'amb')]
    return ' '.join(p.capitalize() for p in parts) or None


def at(d):
    return f'{d}T12:00:00-07:00' if d else None


def weekly_rows(path):
    """Organic rows of a leads-weekly workbook, in the full pull's column names."""
    out = []
    for w in read_sheet(path, 'All Enzy leads'):
        if w.get('Lead source') not in LEAD_SOURCE: continue
        name = w.get('Name', '')
        out.append({'source': w['Lead source'], 'created': w['Created (MT)'][:10], 'customer': name,
                    'city_state': f"{w.get('City', '')}, {w['State']}" if w.get('State') else '',
                    'enzy_status': w.get('Status', ''), 'setter': w.get('Setter', ''), 'closer': w.get('Closer', ''),
                    'appts': '1' if w.get('Appt') else '0', 'appt_time': (w.get('Appt') or '')[:16], 'note': 'likely test' if re.search(r'\btest\b', name, re.I) else ''})
    return out


def merge_weekly(rows, path):
    added = updated = 0
    for w in weekly_rows(path):
        d = dt.date.fromisoformat(w['created'])
        m = [r for r in rows if r['source'] == w['source'] and r.get('customer', '').strip().lower() == w['customer'].strip().lower()
             and abs((dt.date.fromisoformat(r['created']) - d).days) <= 1]
        if m:
            for k in ('enzy_status', 'setter', 'closer'):
                if w[k]: m[0][k] = w[k]
            if w['appts'] == '1' and not int(m[0].get('appts') or 0): m[0]['appts'] = '1'
            if w['appt_time']: m[0]['appt_time'] = w['appt_time']
            updated += 1
        else:
            rows.append(w); added += 1
    print(f'weekly {os.path.basename(path)}: {added} added, {updated} updated')
    return rows


def main(path, weekly=None):
    z = zipfile.ZipFile(path)
    tabs = [x.get('name') for x in ET.fromstring(z.read('xl/workbook.xml')).iter(NS + 'sheet')]
    rows = read_sheet(path, 'all_organic_leads' if 'all_organic_leads' in tabs else 'leads')
    if weekly: rows = merge_weekly(rows, weekly)
    addrs = {}
    if 'web_leads_with_address' in tabs:
        for a in read_sheet(path, 'web_leads_with_address'):
            addrs[(a['created'], a.get('customer', '').lower())] = a
    undetermined = 0
    roster = {r['name'].lower(): r for r in json.load(open(ROSTER))['reps']}
    data = json.load(open(OUT))
    data['sources'] = [s for s in data['sources'] if s['id'] != 'referral']
    have = {s['id'] for s in data['sources']}
    data['sources'] += [p for p in NEW_PROGRAMS if p['id'] not in have]
    for s in data['sources']:
        if s['id'] == 'organic': s['routing'], s['name'] = ORGANIC_ROUTING, 'Website'
        if s['id'] in ('arbor', 'in_house'): s['routing'] = next(p['routing'] for p in NEW_PROGRAMS if p['id'] == s['id'])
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
        # The appointment that was set (weekly file, local wall-clock time), when nothing later replaced it.
        set_appt = (r.get('appt_time') or '').replace(' ', 'T')
        set_appt = f'{set_appt}:00-07:00' if len(set_appt) == 16 else None
        rep = roster.get((closer or '').lower()) or roster.get((setter or '').lower()) or {}
        state = lead_state(r, addrs.get((created, r.get('customer', '').lower())) if r['source'] == 'Web Lead' else None)
        if not state: undetermined += 1
        key = f"{r['source']}|{created}|{r.get('customer', '').lower()}"
        seen[key] = seen.get(key, 0) + 1
        if seen[key] > 1: key += f'|{seen[key]}'  # same customer entered twice the same day
        leads.append({
            'lead_id': 'EZ-' + hashlib.sha1(key.encode()).hexdigest()[:8].upper(),
            'source': 'enzy', 'lead_source': src, 'appt_source': 'in_house' if has_appt or setter else None,
            'dq_reason': dq, 'pnb_reason': None,
            'received_at': at(created), 'state': state, 'region': rep.get('division') or 'Unassigned',
            'scrub_result': 'clean', 'scrubbed_at': at(created), 'assigned_at': at(created),
            'setter': setter, 'first_call_at': at(created), 'call_attempts': 1,
            'approval': None, 'approved_by': None, 'approved_at': None,
            'appt_set_at': at(created) if has_appt else None, 'appt_at': at(appt_at) or set_appt,
            'closer': closer, 'outcome': outcome, 'qualified': None,
            'deal_id': None, 'booked_at': at(booked), 'revenue': None, 'self_gen_match_deal_id': None,
        })
    ids = [l['lead_id'] for l in leads]
    if len(ids) != len(set(ids)): sys.exit('duplicate EZ- lead ids')
    data['leads'] = [l for l in data['leads'] if not l['lead_id'].startswith('EZ-')] + leads
    data['generated'] = f"{data['generated'].split(' + Enzy')[0]} + Enzy organic {os.path.basename(path)}" + (f" + {os.path.basename(weekly)}" if weekly else '')
    json.dump(data, open(OUT, 'w'), indent=1)
    print(f'{len(leads)} Enzy leads ({skipped} skipped, {undetermined} undetermined state), {sum(1 for l in leads if l["booked_at"])} booked, total {len(data["leads"])}')


if __name__ == '__main__':
    main(os.path.expanduser(sys.argv[1]), os.path.expanduser(sys.argv[2]) if len(sys.argv) > 2 else None)
