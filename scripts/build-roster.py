"""Build lib/sales-ops/roster.json, the master roster of divisions, teams and reps.

Usage: python3 -I scripts/build-roster.py   (load-big-board.py runs it after every load)

Reads the Big Board load (lib/sales-ops/big-board-mock-data.json). Each rep is
placed in the division and team where most of their bookings land; each team in
the division where most of its bookings land. Divisions are the Big Board forecast
regions (Company and Unassigned left out). Names only: no customers, no numbers.
"""
import json, collections

SRC = 'lib/sales-ops/big-board-mock-data.json'
OUT = 'lib/sales-ops/roster.json'
SKIP_TEAMS = {None, '', 'Unassigned'}


def top(counter):
    # Most common; ties go to the alphabetically first so reloads are stable.
    return sorted(counter.items(), key=lambda kv: (-kv[1], kv[0]))[0][0] if counter else None


def build():
    d = json.load(open(SRC))
    divisions = sorted(({f['region'] for f in d['forecast']} | {b['region'] for b in d['bookings_fact'] if b.get('region')}) - {'Company', 'Unassigned'})
    team_div = collections.defaultdict(collections.Counter)
    rep_div = collections.defaultdict(collections.Counter)
    rep_team = collections.defaultdict(collections.Counter)
    rep_state = collections.defaultdict(collections.Counter)
    for b in d['bookings_fact']:
        region, team, rep = b.get('region'), b.get('team'), (b.get('rep_name') or '').strip()
        if region not in divisions:
            continue
        if team not in SKIP_TEAMS:
            team_div[team][region] += 1
        if rep:
            rep_div[rep][region] += 1
            if team not in SKIP_TEAMS:
                rep_team[rep][team] += 1
            if b.get('state'):
                rep_state[rep][b['state']] += 1
    teams = sorted(({'name': t, 'division': top(c)} for t, c in team_div.items()),
                   key=lambda t: (t['division'], t['name'].lower()))
    reps = sorted(({
        'name': r,
        'division': top(c),
        'team': top(rep_team[r]),
        'state': top(rep_state[r]),
    } for r, c in rep_div.items()), key=lambda r: r['name'].lower())
    out = {
        'generated': d['generated'].split(' | ')[0],
        'source': 'Big Board bookings load (Salesforce + Enzy). Rebuilt by scripts/build-roster.py.',
        'divisions': divisions,
        'teams': teams,
        'reps': reps,
    }
    with open(OUT, 'w') as f:
        json.dump(out, f, indent=1)
        f.write('\n')
    print(f'roster: {len(divisions)} divisions, {len(teams)} teams, {len(reps)} reps -> {OUT}')


if __name__ == '__main__':
    build()
