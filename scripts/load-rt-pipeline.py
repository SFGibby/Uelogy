#!/usr/bin/env python3
"""Build the RT Management pipeline snapshot from a Peak portal pull and upload it.

Usage: python3 -I scripts/load-rt-pipeline.py <peak-projects_YYYY-MM-DD.psv> [--no-upload]

The .psv (pipe separated, one row per Peak project) lives in the private folder
~/Data/sales-ops/sources/peak/ and is never committed: it has homeowner names. The
snapshot is written to ~/Data/sales-ops/derived/rt-pipeline_<date>.json and upserted
into Supabase sales_ops_snapshots (key 'rt_pipeline') with the service role key from
.env.local. Pay per kW comes from RT_RATE_PER_KW in .env.local (kept out of the repo). /rt-management reads it from there behind the site login.

Buckets (same four used in the blitz updates):
  installed  install done (includes turned on, waiting on inspection/PTO, return visits)
  scheduled  Peak shows Install Scheduled with a date
  stuck      still in progress with no install date
  cancelled  Peak marked it cancelled
Blitz = the December blitz projects (PE125300 and up).
"""
import csv, datetime as dt, glob, json, os, re, sys, urllib.request

MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
DERIVED = os.path.expanduser('~/Data/sales-ops/derived')


def iso(s):
    if not s:
        return None
    m, day, y = s.split()
    return dt.date(2000 + int(y), MONTHS.index(m) + 1, int(day)).isoformat()


def bucket(r, as_of):
    st = r['install_status']
    if r['cancelled']:
        return 'cancelled', r['cancel_reason'] or 'Cancelled'
    if r['install_done'] or r['st'] == 'C' or re.match(r'Install Return|Service Work|Install Completed', st):
        if r['pto'] or st == 'Production Verified':
            return 'installed', 'Turned on'
        if 'Service' in st or 'Return' in st:
            return 'installed', 'Needs a return visit or service work'
        return 'installed', 'Waiting on inspection or PTO'
    if st == 'Install Scheduled' and r['install_sched']:
        return 'scheduled', 'Date passed, not marked done' if iso(r['install_sched']) < as_of else 'Upcoming'
    f = r['funding_status']
    if 'Rejected' in f or 'Rejection' in f:
        why = 'Funding rejected'
    elif 'Change Order' in st:
        why = 'Change order'
    elif 'MPU' in st:
        why = 'Electrical (MPU)'
    elif 'Permit' in st or 'License' in st:
        why = 'Permit or license'
    elif 'Re-Roof' in st:
        why = 'Re-roof'
    elif st == 'Funding Pending':
        why = 'Funding not approved yet'
    else:
        why = 'Not scheduled yet'
    return 'stuck', why


def build(path):
    as_of = re.search(r'(\d{4}-\d{2}-\d{2})', os.path.basename(path)).group(1)
    projects = []
    for r in csv.DictReader(open(path), delimiter='|'):
        b, why = bucket(r, as_of)
        last, _, first = r['name'].partition(', ')
        name = f'{first.strip().title()} {last.strip().title()}' if first else r['name'].title()
        projects.append({
            'pe': 'PE' + r['pe'], 'name': name, 'rep': r['rep'], 'bucket': b, 'why': why,
            'status': r['install_status'], 'stage': r['stage'],
            'kw': float(r['kw']) if r['kw'] else 0.0, 'batteries': int(r['batteries'] or 0),
            'source': r['source'].replace(' PPA', ''),
            'signed': iso(r['signed']), 'installSched': iso(r['install_sched']),
            'installDone': iso(r['install_done']), 'pto': iso(r['pto']),
            'cancelled': iso(r['cancelled']), 'changed': iso(r['install_status_changed']),
            'blitz': r['blitz'] == '1', 'note': r['note'],
        })
    return as_of, projects


def moves(as_of, projects):
    """Bucket changes since the newest earlier snapshot in ~/Data/sales-ops/derived."""
    older = sorted(p for p in glob.glob(os.path.join(DERIVED, 'rt-pipeline_*.json'))
                   if re.search(r'(\d{4}-\d{2}-\d{2})', p).group(1) < as_of)
    if not older:
        return None, []
    prev = json.load(open(older[-1]))
    was = {p['pe']: p['bucket'] for p in prev['projects']}
    out = [{'pe': p['pe'], 'from': was.get(p['pe']), 'to': p['bucket']}
           for p in projects if p['pe'] in was and was[p['pe']] != p['bucket']]
    return prev['asOf'], out


def env():
    out = {}
    for line in open('.env.local'):
        if '=' in line and not line.lstrip().startswith('#'):
            k, v = line.rstrip('\n').split('=', 1)
            out[k.strip()] = v.strip().strip('"')
    return out


def upload(snap):
    env_ = env()
    url = env_['NEXT_PUBLIC_SUPABASE_URL'].rstrip('/') + '/rest/v1/sales_ops_snapshots?on_conflict=key'
    key = env_['SUPABASE_SERVICE_ROLE_KEY']
    body = json.dumps([{'key': 'rt_pipeline', 'data': snap,
                        'updated_at': dt.datetime.now(dt.timezone.utc).isoformat()}]).encode()
    req = urllib.request.Request(url, data=body, method='POST', headers={
        'apikey': key, 'Authorization': f'Bearer {key}', 'Content-Type': 'application/json',
        'Prefer': 'resolution=merge-duplicates,return=minimal'})
    with urllib.request.urlopen(req) as r:
        print('uploaded to Supabase:', r.status)


def main(path, *flags):
    as_of, projects = build(path)
    prev_as_of, moved = moves(as_of, projects)
    rate = float(env().get('RT_RATE_PER_KW', '0') or 0)
    snap = {'asOf': as_of, 'source': 'Peak Energy sales portal', 'ratePerKw': rate, 'prevAsOf': prev_as_of,
            'moves': moved, 'projects': projects}
    os.makedirs(DERIVED, exist_ok=True)
    out = os.path.join(DERIVED, f'rt-pipeline_{as_of}.json')
    json.dump(snap, open(out, 'w'), indent=1)
    os.chmod(out, 0o600)
    for scope in ('all', 'blitz'):
        P = [p for p in projects if scope == 'all' or p['blitz']]
        print(scope, len(P), {b: (sum(1 for p in P if p['bucket'] == b),
                                  round(sum(p['kw'] for p in P if p['bucket'] == b), 1))
                              for b in ('installed', 'scheduled', 'stuck', 'cancelled')})
    print('moves since', prev_as_of, len(moved))
    if '--no-upload' not in flags:
        upload(snap)


if __name__ == '__main__':
    main(*sys.argv[1:])
