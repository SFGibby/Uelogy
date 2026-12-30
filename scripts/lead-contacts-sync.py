"""Private lead details for the Lead page click-through: address and last activity.

Usage: python3 -I scripts/lead-contacts-sync.py ~/Downloads

The Lead page is public and this repo is public, so addresses never go in
lib/sales-ops/lead-tracker-data.json or anywhere in git. This script rebuilds them
from the same source files the loaders read, keyed by the same lead IDs, and
upserts them into the Supabase table lead_contacts (supabase/lead-contacts.sql:
service role only). The page reads that table server-side, and only for someone
signed in with the site login.

Also writes last_touch_at (Merdeka "Lead Updated At", the last time anyone changed
the lead) into the public lead data. It is a date, not personal data.

Sources (latest file of each in the folder):
  All Time Organic*.csv, Ty Dispositions.csv, Ty Leads*.csv, Guiding Light 5_9*.csv
      -> CB- / WS- / GL- leads (Account Address, City, Zip, State)
  Ashborn*Field Appointments*.xlsx -> AB- leads (address column)
  organic-website-leads-enzy_*.xlsx (web_leads_with_address tab) -> EZ- Website leads
  leads-weekly_*.xlsx -> EZ- leads, city and state only

If the table is missing (SQL not run yet), nothing is sent; run it again after.
"""
import hashlib, importlib.util, json, os, sys, urllib.request, urllib.error, zipfile
import xml.etree.ElementTree as ET

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = 'lib/sales-ops/lead-tracker-data.json'


def mod(name, file):
    spec = importlib.util.spec_from_file_location(name, os.path.join(HERE, file))
    m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m); return m


mk = mod('mk', 'merdeka-campaigns-to-lead-tracker.py')
ez = mod('ez', 'enzy-organic-to-lead-tracker.py')


def h8(k): return hashlib.sha1(k.encode()).hexdigest()[:8].upper()


def env():
    e = dict(os.environ)
    p = os.path.join(HERE, '..', '.env.local')
    if os.path.exists(p):
        for line in open(p):
            if '=' in line and not line.lstrip().startswith('#'):
                k, v = line.split('=', 1); e.setdefault(k.strip(), v.strip().strip('"').strip("'"))
    return e


def main(folder):
    data = json.load(open(OUT))
    ids = {l['lead_id'] for l in data['leads']}
    by_id = {l['lead_id']: l for l in data['leads']}
    out = {}

    def put(lid, addr, city, zip_, state, touch=None):
        if lid not in ids: return
        c = out.setdefault(lid, {'lead_id': lid, 'address': None, 'city': None, 'zip': None, 'state': None})
        for k, v in (('address', addr), ('city', city), ('zip', zip_), ('state', state)):
            v = (v or '').strip() or None
            if v and not c[k]: c[k] = v
        if touch and lid in by_id:
            t = mk.t(touch)
            if t and (by_id[lid].get('last_touch_at') or '') < t: by_id[lid]['last_touch_at'] = t

    # Merdeka: one key per person; the prefix depends on which program has them.
    for pat in ('All Time Organic*.csv', 'Ty Dispositions.csv', 'Ty Leads 10_19*.csv', 'Ty Leads (Live)*.csv', 'Guiding Light 5_9*.csv'):
        for r in mk.rows(pat, folder):
            k = mk.key(r)
            if not k: continue
            h = h8(k)
            touch = r.get('Lead Updated At') if pat.startswith('All Time') else None
            for p in ('CB', 'WS', 'GL'):
                put(f'{p}-{h}', r.get('Account Address'), r.get('Account City'), (r.get('Account Zip Code') or '')[:5], r.get('State Code'), touch)

    # Ashborn: keyed by the address itself.
    f = mk.latest('Ashborn*Field Appointments*.xlsx', folder)
    if f:
        for d in mk.xlsx_rows(f):
            if not (d.get('H') or '').strip().startswith('APT-'): continue
            raw = (d.get('D') or '').strip()
            k = 'a:' + ' '.join(raw.lower().replace(',', ' ').split())
            put(f'AB-{h8(k)}', raw, None, None, 'OR')

    # Enzy: the ID is a hash of source, created date and customer.
    f = mk.latest('organic-website-leads-enzy_*.xlsx', folder)
    if f:
        tabs = [x.get('name') for x in ET.fromstring(zipfile.ZipFile(f).read('xl/workbook.xml')).iter(ez.NS + 'sheet')]
        addrs = {(a['created'], a.get('customer', '').lower()): a for a in ez.read_sheet(f, 'web_leads_with_address')} if 'web_leads_with_address' in tabs else {}
        seen = {}
        for r in ez.read_sheet(f, 'all_organic_leads'):
            key = f"{r['source']}|{r['created']}|{r.get('customer', '').lower()}"
            seen[key] = seen.get(key, 0) + 1
            if seen[key] > 1: key += f'|{seen[key]}'
            a = addrs.get((r['created'], r.get('customer', '').lower()), {})
            city, _, st = (r.get('city_state') or '').rpartition(',')
            put('EZ-' + h8(key), a.get('street'), a.get('city') or city, a.get('zip'), a.get('state') or st)
    f = mk.latest('leads-weekly_*.xlsx', folder)
    if f:
        for r in ez.weekly_rows(f):
            city, _, st = r['city_state'].rpartition(',')
            put('EZ-' + h8(f"{r['source']}|{r['created']}|{r['customer'].lower()}"), None, city, None, st)

    json.dump(data, open(OUT, 'w'), indent=1)
    rows = list(out.values())
    print(f"{len(rows)} leads with contact details ({sum(1 for r in rows if r['address'])} with a street address); "
          f"{sum(1 for l in data['leads'] if l.get('last_touch_at'))} leads with a last activity date")

    e = env()
    url, key = e.get('NEXT_PUBLIC_SUPABASE_URL') or e.get('SUPABASE_URL'), e.get('SUPABASE_SERVICE_ROLE_KEY')
    if not (url and key): sys.exit('no Supabase URL / service role key in .env.local')
    sent = 0
    for i in range(0, len(rows), 500):
        req = urllib.request.Request(f'{url}/rest/v1/lead_contacts?on_conflict=lead_id', data=json.dumps(rows[i:i + 500]).encode(), method='POST',
                                     headers={'apikey': key, 'Authorization': f'Bearer {key}', 'Content-Type': 'application/json', 'Prefer': 'resolution=merge-duplicates,return=minimal'})
        try:
            urllib.request.urlopen(req); sent += len(rows[i:i + 500])
        except urllib.error.HTTPError as err:
            body = err.read().decode()[:200]
            if 'lead_contacts' in body and ('does not exist' in body or 'schema cache' in body):
                sys.exit('lead_contacts table is not there yet: run supabase/lead-contacts.sql in the Supabase SQL editor, then run this again')
            sys.exit(f'Supabase {err.code}: {body}')
    print(f'sent {sent} to lead_contacts')


if __name__ == '__main__':
    main(os.path.expanduser(sys.argv[1]))
