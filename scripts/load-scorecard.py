"""Build lib/sales-ops/scorecard-data.json for the internal Scorecard.

Usage:
  python -I scripts/load-scorecard.py "<Sales Reporting Data Pull YYYY-MM-DD.xlsx>" "<deal_setters csv>" ["<Enzy knocks csv>"]

Inputs stay in the private master folder. The output keeps rep names, division,
team and counts only: no emails, no customers, no deal ids. It is NOT written into
the repo (public): it goes to ~/Data/sales-ops/derived/scorecard-data.json and is
upserted into Supabase sales_ops_snapshots (key 'scorecard') with the service role
key from .env.local. The page reads it from there behind the Sales Ops password.

Counts per rep, per period (day, week Sun-Sat, month, quarter):
  leads    Daily Activity "knocks" (the pull counts Enzy leads created, not doors)
  appts    Daily Activity appointments_set (on the lead's knock date)
  sits     Daily Activity pitches (on the lead's knock date)
  closes   Deals that count for rep, credited to the closer on the signed date
  assists  Same deals, credited to each setter on the split (deal_setters csv)
  installs Deals with an install date, credited to the closer on the install date
  cancels  Bookings that later cancelled, on the signed date (pull-through = 1 - cancels/closes)
  knocks   Enzy knock export (optional), by knock date in Mountain time
  convos   Knocks whose status means someone answered (not Not Home, Ignored, Tag, Do Not Knock, Other)
Recruits are per team, not per rep: Enzy accounts created in the period (recruited-by is
mostly blank). Solid = that new rep has an assist or booking this year.
Score, by the rep's role this year. Setter (sets, never sits): appointments, assists.
Closer (sits or closes, never sets): sits, bookings, installs, pull-through.
Self Gen (sets their own and closes): appointments, sits, bookings, installs,
pull-through and lead to close; no assists, since they set their own deals. Each count is value / target, capped at 100; the target
is what the top 10% of reps reached in a period that long this year. The parts are
averaged, and the score is the rep's rank on that among reps with numbers in the
same period (70 = better than 70% of them).
"""
import bisect, csv, datetime as dt, json, os, sys, urllib.request
from collections import defaultdict
import openpyxl

OUT = os.path.expanduser('~/Data/sales-ops/derived/scorecard-data.json')
ROSTER = 'lib/sales-ops/roster.json'

# Enzy division -> site division. Anything else lands in Other.
DIV = {'212': '212 (Stout/Walker)', 'Guzman': 'Guzman', 'Ganley': 'Ganley',
       'C Nielsen': 'Nielsen (Revo, Bouknight)', 'D Nielsen': 'Nielsen (Revo, Bouknight)',
       'Gutschmidt': 'Gutschmidt', 'Sunder-Other': 'Dealer'}
OTHER = 'Other'
CADENCES = ['day', 'week', 'month', 'qtr']
TREND = 8
COUNTS = ['leads', 'appts', 'sits', 'closes', 'assists', 'installs', 'cancels', 'knocks', 'convos']
NO_CONVO = {'Not Home', 'Ignored by Occupants', 'Tag', 'Do Not Knock', 'Other'}


def day(v):
    if v in (None, ''):
        return None
    return dt.date.fromisoformat(str(v)[:10])


def period_start(d, c):
    if c == 'day':
        return d
    if c == 'week':
        return d - dt.timedelta(days=(d.weekday() + 1) % 7)  # back to Sunday
    if c == 'month':
        return d.replace(day=1)
    return d.replace(month=3 * ((d.month - 1) // 3) + 1, day=1)


def prev_start(s, c):
    if c == 'day':
        return s - dt.timedelta(days=1)
    if c == 'week':
        return s - dt.timedelta(days=7)
    m = s.month - (1 if c == 'month' else 3)
    y = s.year
    while m < 1:
        m += 12
        y -= 1
    return s.replace(year=y, month=m)


def label(s, c, end):
    if c == 'day':
        return s.strftime('%a %b %-d')
    if c == 'week':
        return f"{s.strftime('%b %-d')} to {end.strftime('%b %-d')}"
    if c == 'month':
        return s.strftime('%B %Y')
    return f"Q{(s.month - 1) // 3 + 1} {s.year}"


def rows(ws):
    it = ws.iter_rows(values_only=True)
    h = next(it)
    for r in it:
        yield dict(zip(h, r))


def main(pull, setters_csv, knocks_csv=None):
    wb = openpyxl.load_workbook(pull, read_only=True)
    roster = json.load(open(ROSTER))
    on_roster = {r['name']: r for r in roster['reps']}

    # email -> display name, division, team, active
    who = {}
    for r in rows(wb['Reps']):
        e = (r['work_email'] or '').lower()
        if e:
            who[e] = {'name': (r['full_name'] or '').strip(), 'div': DIV.get(r['division'], OTHER),
                      'team': (r['team'] or '').strip() or None, 'active': r['status'] == 'Active',
                      'created': day(r['account_created_at'])}
    deals = list(rows(wb['Deals']))
    # Prefer the bookings name so reps line up with the roster and Bookings tab.
    for x in deals:
        e = (x['closer_email'] or '').lower()
        n = x['closer_name_bookings']
        if e in who and n in on_roster:
            who[e]['name'] = n

    def place(e):
        w = who.get(e)
        if not w or not w['name']:
            return None
        r = on_roster.get(w['name'])
        if r:
            return w['name'], r['division'], r['team'] or 'No team'
        return w['name'], w['div'], w['team'] or 'No team'

    daily = defaultdict(lambda: defaultdict(int))  # (name, date) -> counts
    for r in rows(wb['Daily Activity']):
        p = place((r['rep_email'] or '').lower())
        d = day(r['date'])
        if not p or not d:
            continue
        k = daily[(p[0], d)]
        k['leads'] += r['knocks'] or 0
        k['appts'] += r['appointments_set'] or 0
        k['sits'] += r['pitches'] or 0

    setters = {}
    with open(setters_csv) as f:
        for r in csv.DictReader(f):
            setters[r['deal_id']] = [s.lower() for s in r['setter_emails'].split(';') if s]

    for x in deals:
        if x['counts_for_rep'] != 'Y':
            continue
        closer = (x['closer_email'] or '').lower()
        p = place(closer)
        s = day(x['signed_at'])
        if p and s:
            daily[(p[0], s)]['closes'] += 1
            if x['cancelled_at']:
                daily[(p[0], s)]['cancels'] += 1
        i = day(x['installed_at'])
        if p and i:
            daily[(p[0], i)]['installs'] += 1
        for e in setters.get(x['deal_id'], []):
            q = place(e)
            if q and s and e != closer:
                daily[(q[0], s)]['assists'] += 1

    knock_from = None
    if knocks_csv:
        by_name = {}
        for e, w in who.items():
            p = place(e)
            if p and (w['name'].lower() not in by_name or w['active']):
                by_name[w['name'].lower()] = p[0]
        hit = miss = 0
        with open(knocks_csv) as f:
            for r in csv.DictReader(f):
                n = by_name.get((r['User Name'] or '').strip().lower())
                if not n:
                    miss += 1
                    continue
                hit += 1
                t = dt.datetime.fromisoformat(r['Knock Date (PST)']) + dt.timedelta(hours=1)  # Pacific -> Mountain
                k = daily[(n, t.date())]
                k['knocks'] += 1
                if r['Knock Status'] not in NO_CONVO:
                    k['convos'] += 1
                knock_from = min(knock_from or t.date(), t.date())
        print('knocks matched', hit, 'unmatched', miss)

    names = {}
    for e, w in who.items():
        p = place(e)
        if p:
            prev = names.get(p[0])
            names[p[0]] = {'d': p[1], 't': p[2], 'active': w['active'] or (prev or {}).get('active', False)}

    da = [day(r['date']) for r in rows(wb['Daily Activity'])]
    pulled = max(d for d in da if d)
    as_of = pulled - dt.timedelta(days=1)  # last full day; the pull runs in the morning

    # period sums per rep
    starts = {}
    for c in CADENCES:
        s = period_start(as_of, c)
        lst = [s]
        for _ in range(TREND - 1):
            lst.append(prev_start(lst[-1], c))
        starts[c] = lst[::-1]  # oldest -> newest

    def bucket(d, c):
        return period_start(d, c)

    sums = {c: defaultdict(lambda: defaultdict(int)) for c in CADENCES}  # c -> (name, start) -> counts
    year_sums = {c: defaultdict(lambda: defaultdict(int)) for c in CADENCES}
    for (n, d), k in daily.items():
        if d > as_of:
            continue
        for c in CADENCES:
            b = bucket(d, c)
            for m, v in k.items():
                sums[c][(n, b)][m] += v

    # targets: top-10% pace among reps with any of that count in a full period this year
    def p90(vals):
        vals = sorted(v for v in vals if v > 0)
        if not vals:
            return 1
        return max(1, vals[int(0.9 * (len(vals) - 1))])

    targets = {}
    for c in CADENCES:
        cur = starts[c][-1]
        t = {}
        for m in ['appts', 'sits', 'closes', 'assists', 'installs']:
            t[m] = p90([k[m] for (n, b), k in sums[c].items() if b != cur and b.year == as_of.year])
        targets[c] = t

    def rate(a, b):
        return round(100 * a / b) if b else 0

    # role from the whole year: setter if they set appointments, closer if they sat or closed
    year = defaultdict(lambda: defaultdict(int))
    for (n, d), k in daily.items():
        if d.year == as_of.year and d <= as_of:
            for m, v in k.items():
                year[n][m] += v

    def score(k, c, role):
        t = targets[c]
        setter, closer = role
        parts = []
        if setter:
            parts.append(min(100, 100 * k['appts'] / t['appts']))
            if not closer:
                parts.append(min(100, 100 * k['assists'] / t['assists']))  # self gens set their own: no assists
        if closer:
            parts += [min(100, 100 * k[m] / t[m]) for m in ['sits', 'closes', 'installs']]
            parts.append(100 - rate(k['cancels'], k['closes']) if k['closes'] else 0)
        if setter and closer:
            parts.append(min(100, 3 * rate(k['closes'], k['leads'])) if k['leads'] else 0)  # 33% lead to close = full marks
        return round(sum(parts) / len(parts)) if parts else 0

    # Raw composite per rep per period, then the score is the rep's rank among the reps
    # with numbers in that same period: 70 = better than 70% of them. Nothing done = 0.
    roles = {}
    for n in names:
        y = year.get(n, {})
        roles[n] = (bool(y.get('appts') or y.get('assists')), bool(y.get('sits') or y.get('closes') or y.get('installs')))
    rank = {}
    for c in CADENCES:
        for st in starts[c]:
            raw = {n: score(defaultdict(int, sums[c].get((n, st), {})), c, roles[n]) for n in names if (n, st) in sums[c]}
            vals = sorted(v for v in raw.values() if v > 0)
            for n, v in raw.items():
                if v > 0:
                    below = bisect.bisect_left(vals, v)
                    same = bisect.bisect_right(vals, v) - below
                    rank[(c, st, n)] = max(1, round(100 * (below + 0.5 * same) / len(vals)))

    reps = []
    for n, meta in sorted(names.items()):
        cad = {}
        busy = False
        for c in CADENCES:
            cur = sums[c].get((n, starts[c][-1]), {})
            k = {m: cur.get(m, 0) for m in COUNTS}
            if any(k.values()):
                busy = True
            trend = [rank.get((c, st, n), 0) for st in starts[c]]
            cad[c] = [k[m] for m in COUNTS] + [trend]
        if busy or meta['active']:
            st, cl = roles[n]
            role = 'Self Gen' if st and cl else 'Setter' if st else 'Closer' if cl else ''
            reps.append({'n': n, 'd': meta['d'], 't': meta['t'], 'r': role, 'a': 1 if meta['active'] else 0, 'c': cad})

    # recruits per team: accounts created in the current period; solid = assist or booking this year
    recruits = defaultdict(lambda: {c: [0, 0] for c in CADENCES})
    for e, w in who.items():
        p = place(e)
        if not p or not w['created'] or w['created'] > as_of:
            continue
        y = year.get(p[0], {})
        solid = 1 if (y.get('assists') or y.get('closes')) else 0
        for c in CADENCES:
            if w['created'] >= starts[c][-1]:
                recruits[(p[1], p[2])][c][0] += 1
                recruits[(p[1], p[2])][c][1] += solid

    periods = {}
    for c in CADENCES:
        s = starts[c][-1]
        periods[c] = {'start': s.isoformat(), 'end': as_of.isoformat(), 'label': label(s, c, as_of)}

    out = {
        'generated': f"Data pull of {pulled.isoformat()} (Snowflake), through {as_of.strftime('%a %b %-d, %Y')}",
        'as_of': as_of.isoformat(),
        'counts': COUNTS,
        'periods': periods,
        'targets': targets,
        'knock_from': knock_from.isoformat() if knock_from else None,
        'recruits': [{'d': d, 't': t, 'c': v} for (d, t), v in sorted(recruits.items())],
        'reps': reps,
    }
    json.dump(out, open(OUT, 'w'), separators=(',', ':'))
    upload(out)
    tot = defaultdict(int)
    for (n, d), k in daily.items():
        if d.year == as_of.year and d <= as_of:
            for m, v in k.items():
                tot[m] += v
    print('roles', {x: sum(1 for r in reps if r['r'] == x) for x in ['Setter', 'Closer', 'Self Gen', '']})
    print('reps', len(reps), '| active', sum(r['a'] for r in reps), '| year totals', dict(tot), '| targets', targets)


def upload(out):
    env = {}
    for line in open('.env.local'):
        if '=' in line and not line.lstrip().startswith('#'):
            k, v = line.rstrip('\n').split('=', 1)
            env[k.strip()] = v.strip().strip('"')
    url = env['NEXT_PUBLIC_SUPABASE_URL'].rstrip('/') + '/rest/v1/sales_ops_snapshots?on_conflict=key'
    key = env['SUPABASE_SERVICE_ROLE_KEY']
    body = json.dumps([{'key': 'scorecard', 'data': out, 'updated_at': dt.datetime.now(dt.timezone.utc).isoformat()}]).encode()
    req = urllib.request.Request(url, data=body, method='POST', headers={
        'apikey': key, 'Authorization': f'Bearer {key}', 'Content-Type': 'application/json',
        'Prefer': 'resolution=merge-duplicates,return=minimal'})
    with urllib.request.urlopen(req) as r:
        print('uploaded to Supabase:', r.status)


if __name__ == '__main__':
    main(*sys.argv[1:4])
