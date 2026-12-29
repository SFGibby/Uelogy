"""Load a Lead Tracker export into lib/sales-ops/lead-tracker-data.json.

Usage:
  python3 -I scripts/load-lead-tracker.py ~/Downloads/lead-tracker-data-vNN_YYYY-MM-DD.json
  /usr/local/bin/python3 scripts/load-lead-tracker.py ~/Downloads/lead-tracker-data-vNN_YYYY-MM-DD.xlsx

JSON shape: {generated, sources?, sla_targets_hours?, leads: [...]}.
XLSX: a "Leads" tab (one row per lead, headers = field names), optional
"Sources" and "SLA" tabs. Missing sources / SLA targets keep the current values.

The page is public, so customer names, phones, emails and addresses are
dropped on load. Only IDs, dates, state and outcomes are kept.
"""
import json, sys, datetime as dt

OUT = 'lib/sales-ops/lead-tracker-data.json'
FIELDS = ['lead_id', 'source', 'lead_source', 'appt_source', 'dq_reason', 'pnb_reason', 'received_at', 'state', 'region', 'scrub_result', 'scrubbed_at', 'assigned_at',
          'setter', 'first_call_at', 'call_attempts', 'approval', 'approved_by', 'approved_at', 'appt_set_at',
          'appt_at', 'closer', 'outcome', 'qualified', 'deal_id', 'booked_at', 'revenue', 'self_gen_match_deal_id']
TIMES = [f for f in FIELDS if f.endswith('_at')]
ENUMS = {
    'scrub_result': {None, 'clean', 'duplicate', 'bot', 'bad_info'},
    'approval': {None, 'approved', 'pending', 'denied'},
    'outcome': {'open', 'no_show', 'cancelled', 'not_qualified', 'not_interested', 'follow_up', 'closed'},
    'dq_reason': {None, 'unserviceable_area', 'wrong_number', 'not_real_number', 'other', 'no_address', 'no_contact', 'ty_unqualified'},
}
PII = ('name', 'phone', 'email', 'address', 'street', 'customer')


def norm_time(v):
    if v in (None, ''): return None
    if isinstance(v, dt.datetime):
        return (v if v.tzinfo else v.replace(tzinfo=dt.timezone(dt.timedelta(hours=-7)))).isoformat()
    if isinstance(v, dt.date): return f'{v.isoformat()}T12:00:00-07:00'
    s = str(v).strip()
    if len(s) == 10: return f'{s}T12:00:00-07:00'  # date only: noon MT so it never slips a day
    if 'T' not in s: s = s.replace(' ', 'T', 1)
    if not (s.endswith('Z') or '+' in s[10:] or '-' in s[10:]): s += '-07:00'
    return s


def read_xlsx(path):
    import openpyxl
    wb = openpyxl.load_workbook(path, data_only=True)
    def tab(name):
        if name not in wb.sheetnames: return None
        rows = list(wb[name].iter_rows(values_only=True))
        head = [str(h).strip().lower().replace(' ', '_') if h else '' for h in rows[0]]
        return [dict(zip(head, r)) for r in rows[1:] if any(c not in (None, '') for c in r)]
    out = {'leads': tab('Leads') or []}
    src = tab('Sources')
    if src:
        for s in src:
            s['requires_approval'] = str(s.get('requires_approval', '')).lower() in ('true', 'yes', '1', 'y')
            caps = s.get('pilot_caps') or ''
            s['pilot_caps'] = [{'state': c.split(':')[0].strip(), 'cap': int(c.split(':')[1])} for c in str(caps).split(',') if ':' in c]
        out['sources'] = src
    sla = tab('SLA')
    if sla: out['sla_targets_hours'] = {r['step']: float(r['target_hours']) for r in sla}
    out['generated'] = f'{dt.date.today()} from {path.split("/")[-1]}'
    return out


def main(path):
    new = read_xlsx(path) if path.endswith('.xlsx') else json.load(open(path))
    old = json.load(open(OUT))
    sources = new.get('sources') or old['sources']
    ids = {s['id'] for s in sources}
    dropped, problems, leads = set(), [], []
    for i, raw in enumerate(new['leads']):
        for k in raw:
            if k not in FIELDS and any(p in k.lower() for p in PII): dropped.add(k)
        l = {f: raw.get(f) for f in FIELDS}
        for f in TIMES: l[f] = norm_time(l[f])
        for f in ('scrub_result', 'approval', 'outcome', 'source', 'lead_source', 'appt_source', 'dq_reason'):
            if isinstance(l[f], str): l[f] = l[f].strip().lower().replace(' ', '_') or None
        l['outcome'] = l['outcome'] or 'open'
        l['call_attempts'] = int(l['call_attempts'] or 0)
        l['revenue'] = float(l['revenue']) if l['revenue'] not in (None, '') else None
        if isinstance(l['qualified'], str): l['qualified'] = {'yes': True, 'true': True, 'no': False, 'false': False}.get(l['qualified'].lower())
        for f in ('lead_id', 'deal_id', 'self_gen_match_deal_id', 'setter', 'closer', 'approved_by', 'state', 'region', 'pnb_reason'):
            if l[f] in ('', None): l[f] = None
            else: l[f] = str(l[f]).strip()
        if not l['lead_id'] or not l['received_at']: problems.append(f'row {i + 2}: missing lead_id or received_at'); continue
        role = {s['id']: s.get('role') for s in sources}
        if role.get(l['lead_source']) not in ('lead', 'both'): problems.append(f'{l["lead_id"]}: lead_source {l["lead_source"]!r} is not a lead-source program'); continue
        if l['appt_source'] is not None and role.get(l['appt_source']) not in ('appointment', 'both'): problems.append(f'{l["lead_id"]}: appt_source {l["appt_source"]!r} is not an appointment-source program'); continue
        bad = [f for f, ok in ENUMS.items() if l[f] not in ok]
        if bad: problems.append(f'{l["lead_id"]}: bad value in {bad}'); continue
        l['region'] = l['region'] or 'Unassigned'
        leads.append(l)
    # Enzy organic leads come from scripts/enzy-organic-to-lead-tracker.py: keep them
    # (and their programs) when the file being loaded doesn't carry its own.
    if not any(l['lead_id'].startswith('EZ-') for l in leads):
        leads += [l for l in old['leads'] if l['lead_id'].startswith('EZ-')]
    sources = sources + [s for s in old['sources'] if s['id'] not in ids]
    dupes = len(leads) - len({l['lead_id'] for l in leads})
    data = {
        'generated': new.get('generated') or f'{dt.date.today()} from {path.split("/")[-1]}',
        'sources': sources,
        'sla_targets_hours': {**old['sla_targets_hours'], **(new.get('sla_targets_hours') or {})},
        'leads': leads,
    }
    json.dump(data, open(OUT, 'w'), indent=1)
    print(f'loaded {len(leads)} leads from {path}')
    if dupes: print(f'WARNING: {dupes} duplicate lead_id(s)')
    if dropped: print('dropped personal columns:', sorted(dropped))
    if problems: print(f'skipped {len(problems)}:', *problems[:20], sep='\n  ')


if __name__ == '__main__':
    main(sys.argv[1])
