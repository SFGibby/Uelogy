'use client';

// Plot / Admin. Sub-tabs: Team (people, shared data anyone can edit), Roles
// (what each role can do; every grant has a scope: own work, their team, or
// everyone, and risky permissions are flagged), then Org chart, Settings,
// Visit survey, Goals, Announcements, Change log and Compliance, each in its
// own Admin*.tsx file. The open tab is kept in the URL hash (#org, #goals...).
// Role and status changes go in the change log; role changes are high risk.

import { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { FIELD } from '../../../lib/sales-ops/reporting-design';
import { FButton, FCard, FChip } from './primitives';
import { Drawer, FilterChip, Hint, Label, Muted, Mono, SectionHeader, Segmented, Select, inputStyle } from './ui';
import { newId } from './FieldStore';
import { ago, lastActivity } from '../../../lib/sales-ops/field/metrics';
import { useField } from './FieldStore';
import { PERMISSION_GROUPS, ROLES } from '../../../lib/sales-ops/field/roles';
import { ROLE_LABEL, SCOPE_LABEL } from '../../../lib/sales-ops/field/labels';
import type { FieldRole, FieldUser, PermScope } from '../../../lib/sales-ops/field/types';
import { useIsPlotNarrow } from '../useBreakpoint';
import { useActor } from './Actor';
import { addAudit } from '../../../lib/sales-ops/field/audit';
import { dayKey } from '../../../lib/sales-ops/field/mock-data';
import { effectiveUnit } from './AdminShared';
import AdminOrgChart from './AdminOrgChart';
import AdminSettings from './AdminSettings';
import AdminSurvey from './AdminSurvey';
import AdminGoals from './AdminGoals';
import AdminAnnouncements from './AdminAnnouncements';
import AdminChangeLog from './AdminChangeLog';
import AdminCompliance from './AdminCompliance';

type AdminTab = 'people' | 'roles' | 'org' | 'settings' | 'survey' | 'goals' | 'news' | 'log' | 'compliance';
const ADMIN_TABS: Array<{ id: AdminTab; label: string }> = [
  { id: 'people', label: 'Team' },
  { id: 'roles', label: 'Roles' },
  { id: 'org', label: 'Org chart' },
  { id: 'settings', label: 'Settings' },
  { id: 'survey', label: 'Visit survey' },
  { id: 'goals', label: 'Goals' },
  { id: 'news', label: 'Announcements' },
  { id: 'log', label: 'Change log' },
  { id: 'compliance', label: 'Compliance' },
];

const SCOPE_CHIP: Record<PermScope, 'mute' | 'acc' | 'warn'> = { self: 'mute', team: 'acc', company: 'warn' };

export default function TeamView() {
  const [tab, setTab] = useState<AdminTab>('people');
  useEffect(() => {
    const read = () => {
      const h = window.location.hash.slice(1) as AdminTab;
      if (ADMIN_TABS.some(t => t.id === h)) setTab(h);
    };
    read();
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, []);
  function pick(t: AdminTab) {
    setTab(t);
    window.history.replaceState(null, '', t === 'people' ? window.location.pathname : `#${t}`);
  }
  return (
    <div>
      <Segmented<AdminTab> options={ADMIN_TABS} value={tab} onChange={pick} style={{ marginBottom: 20 }} />
      {tab === 'people' && <TeamPeople />}
      {tab === 'roles' && <RolesRef />}
      {tab === 'org' && <AdminOrgChart />}
      {tab === 'settings' && <AdminSettings />}
      {tab === 'survey' && <AdminSurvey />}
      {tab === 'goals' && <AdminGoals />}
      {tab === 'news' && <AdminAnnouncements />}
      {tab === 'log' && <AdminChangeLog />}
      {tab === 'compliance' && <AdminCompliance />}
    </div>
  );
}

function TeamPeople() {
  const { state, update, now, today } = useField();
  const [me] = useActor();
  const USERS = state.users;
  const narrow = useIsPlotNarrow();
  const [team, setTeam] = useState('all');
  const [editId, setEditId] = useState<string | null>(null);

  const teams = Array.from(new Set(USERS.map(u => u.team))).filter(Boolean);
  const people = USERS.filter(u => team === 'all' || u.team === team);
  const seen = useMemo(() => lastActivity(state), [state]);
  const editing = editId ? USERS.find(u => u.id === editId) ?? null : null;
  const tKey = dayKey(today);
  const unitOf = (userId: string) => {
    const m = state.memberships.find(x => x.userId === userId);
    if (!m) return null;
    const e = effectiveUnit(m, tKey);
    return { name: state.orgUnits.find(u => u.id === e.unitId)?.name ?? '', onLoan: e.onLoan };
  };

  function change(user: FieldUser, p: Partial<FieldUser>) {
    update(s => {
      let next = { ...s, users: s.users.map(u => u.id === user.id ? { ...u, ...p } : u) };
      if (p.role && p.role !== user.role) next = addAudit(next, me, 'roles.assign', user.name, `Role changed from ${ROLE_LABEL[user.role]} to ${ROLE_LABEL[p.role]}.`, true);
      if (p.status && p.status !== user.status) next = addAudit(next, me, 'team.status', user.name, `Status changed from ${user.status} to ${p.status}.`);
      return next;
    });
  }

  function addPerson() {
    const u: FieldUser = { id: newId('u'), name: 'New person', email: '', role: 'door_setter', team: team === 'all' ? (teams[0] ?? 'Field') : team, zone: 'east', status: 'active', lastSeen: '' };
    update(s => addAudit({ ...s, users: [...s.users, u] }, me, 'team.add', u.name, `Added to ${u.team}.`));
    setEditId(u.id);
  }

  return (
    <div>
      <SectionHeader
        label="Team"
        sub={<><Mono>{USERS.length}</Mono> people<Hint>Anyone can edit the team. Picking a name in Knocking as, Calling as or Closer is how work gets credited.</Hint></>}
        right={<FButton small onClick={addPerson} style={{ borderRadius: 2 }}>Add person</FButton>}
      />
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 14 }}>
        <FilterChip active={team === 'all'} onClick={() => setTeam('all')} count={USERS.length}>Everyone</FilterChip>
        {teams.map(t => <FilterChip key={t} active={team === t} onClick={() => setTeam(t)} count={USERS.filter(u => u.team === t).length}>{t}</FilterChip>)}
      </div>

      <div>
        {people.map(u => (
          <button
            key={u.id}
            type="button"
            onClick={() => setEditId(u.id)}
            style={{
              display: 'grid', gridTemplateColumns: narrow ? 'minmax(0,1fr) auto' : 'minmax(0,1.4fr) minmax(0,1fr) minmax(0,1fr) 90px 120px', gap: 12, alignItems: 'baseline',
              width: '100%', textAlign: 'left', padding: '10px 0', background: 'none', border: 'none', borderBottom: `1px solid ${FIELD.lineLight}`,
              color: FIELD.ink, fontFamily: FIELD.fontSans, cursor: 'pointer', opacity: u.status === 'paused' ? 0.55 : 1,
            }}
          >
            <span style={{ minWidth: 0 }}>
              <span style={{ fontSize: 14, fontWeight: 600 }}>{u.name}</span>
              {narrow && <span style={{ display: 'block', fontSize: 12, color: FIELD.inkSubtle }}>{ROLE_LABEL[u.role]} · {u.team}</span>}
              {unitOf(u.id)?.onLoan && <span style={{ display: 'block', fontSize: 12, color: FIELD.warn }}>On loan to {unitOf(u.id)!.name}</span>}
            </span>
            {!narrow && <span style={{ fontSize: 13, color: FIELD.inkBody }}>{ROLE_LABEL[u.role]}</span>}
            {!narrow && <span style={{ fontSize: 13, color: FIELD.inkBody }}>{u.team}</span>}
            {!narrow && <span style={{ fontSize: 12, color: u.status === 'active' ? FIELD.good : FIELD.inkSubtle }}>{u.status === 'invited' ? 'Invited' : u.status === 'paused' ? 'Paused' : 'Active'}</span>}
            <span style={{ fontSize: 12, color: FIELD.inkSubtle, textAlign: 'right' }}>{ago(seen.get(u.id), now)}</span>
          </button>
        ))}
      </div>

      {editing && (
        <Drawer title={editing.name || 'Person'} sub={ROLE_LABEL[editing.role]} onClose={() => setEditId(null)}>
          <PersonForm user={editing} onChange={p => change(editing, p)} />
          <div style={{ fontSize: 13, color: FIELD.inkSubtle }}>
            Unit: {unitOf(editing.id)?.name || 'none'}{unitOf(editing.id)?.onLoan ? ' (on loan)' : ''}. Move or loan people in Org chart.
          </div>
        </Drawer>
      )}
    </div>
  );
}

function RolesRef() {
  const { state } = useField();
  const USERS = state.users;
  const narrow = useIsPlotNarrow();
  const [role, setRole] = useState<FieldRole>('area_manager');
  const def = ROLES.find(r => r.id === role)!;
  const count = (r: FieldRole) => USERS.filter(u => u.role === r).length;
  const holders = USERS.filter(u => u.role === role);

  return (
    <div>

      <SectionHeader label="Roles" sub={<>Reference<Hint>What each role is meant to do and how far it reaches. PLOT has no logins, so none of this is enforced.</Hint></>} />
      <Segmented<FieldRole>
        options={ROLES.map(r => ({ id: r.id, label: `${r.label} ${count(r.id)}` }))}
        value={role}
        onChange={setRole}
        style={{ marginBottom: 12 }}
      />
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 12, fontSize: 13, color: FIELD.inkBody }}>
        <span style={{ fontWeight: 700, color: FIELD.ink }}>{def.label}.</span> {def.summary}
        <span style={{ marginLeft: narrow ? 0 : 'auto', display: 'flex', gap: 6 }}>
          {(['self', 'team', 'company'] as PermScope[]).map(s => <FChip key={s} variant={SCOPE_CHIP[s]}>{SCOPE_LABEL[s]}</FChip>)}
        </span>
      </div>
      <div style={{ fontSize: 13, color: FIELD.inkSubtle, marginBottom: 12 }}>
        {holders.length ? <>Has this role: {holders.map(u => u.name).join(', ')}.</> : 'Nobody has this role yet.'} Change someone&apos;s role in Team.
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 320px), 1fr))', gap: 12 }}>
        {PERMISSION_GROUPS.map(g => {
          const granted = g.perms.filter(p => def.grants[p.key]).length;
          return (
            <FCard key={g.id} title={g.label} titleRight={<Muted>{granted} of {g.perms.length}</Muted>} noPad>
              {g.perms.map(p => {
                const scope = def.grants[p.key];
                return (
                  <div key={p.key} style={{ padding: '9px 14px', borderBottom: `1px solid ${FIELD.lineLight}`, opacity: scope ? 1 : 0.5 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}>
                      <span style={{ fontSize: 14, fontWeight: 600 }}>
                        {p.label}
                        {p.highRisk && <span style={{ marginLeft: 6, fontSize: 11, fontWeight: 700, color: FIELD.bad, textTransform: 'uppercase', letterSpacing: '0.04em' }}>High risk</span>}
                      </span>
                      {scope ? <FChip variant={SCOPE_CHIP[scope]}>{SCOPE_LABEL[scope]}</FChip> : <Muted>No access</Muted>}
                    </div>
                    <div style={{ fontSize: 12, color: FIELD.inkSubtle, marginTop: 2 }}>{p.description}</div>
                  </div>
                );
              })}
            </FCard>
          );
        })}
      </div>
    </div>
  );
}

function PersonForm({ user, onChange }: { user: FieldUser; onChange: (p: Partial<FieldUser>) => void }) {
  const field = (label: string, el: ReactNode) => <div style={{ marginBottom: 12 }}><Label>{label}</Label>{el}</div>;
  const box = { ...inputStyle, borderRadius: 2 };
  return (
    <div>
      {field('Name', <input value={user.name} maxLength={80} onChange={e => onChange({ name: e.target.value })} style={box} />)}
      {field('Role', <Select ariaLabel="Role" value={user.role} onChange={v => onChange({ role: v })} options={(Object.keys(ROLE_LABEL) as FieldRole[]).map(r => ({ id: r, label: ROLE_LABEL[r] }))} style={{ width: '100%', borderRadius: 2 }} />)}
      {field('Team', <input value={user.team} maxLength={60} onChange={e => onChange({ team: e.target.value })} style={box} />)}
      {field('Side of town', <Select ariaLabel="Side of town" value={user.zone} onChange={v => onChange({ zone: v })} options={(['north', 'south', 'east', 'west'] as const).map(z => ({ id: z, label: z[0].toUpperCase() + z.slice(1) }))} style={{ width: '100%', borderRadius: 2 }} />)}
      {field('Status', <Select ariaLabel="Status" value={user.status} onChange={v => onChange({ status: v })} options={[{ id: 'active', label: 'Active' }, { id: 'invited', label: 'Invited' }, { id: 'paused', label: 'Paused' }]} style={{ width: '100%', borderRadius: 2 }} />)}
      {field('Email', <input value={user.email} maxLength={120} inputMode="email" onChange={e => onChange({ email: e.target.value })} style={box} />)}
      {field('Phone', <input value={user.phone ?? ''} maxLength={20} inputMode="tel" onChange={e => onChange({ phone: e.target.value })} style={box} />)}
      <div style={{ marginBottom: 12 }}>
        <Label optional>Phone system user id</Label>
        <input value={user.dialerUserId ?? ''} maxLength={40} onChange={e => onChange({ dialerUserId: e.target.value.replace(/[^A-Za-z0-9_-]/g, '') })} style={box} />
        <Hint>Their user id in the phone system (for example Dialpad), so calls are placed from their own line.</Hint>
      </div>
    </div>
  );
}
