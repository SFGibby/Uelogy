'use client';

// Field Desk / Team and roles (read-only for the MVP)
// People with their role and team, and what each role can do. Every grant has a
// scope: own work, their team, or everyone. Risky permissions are flagged.

import { useState } from 'react';
import { FIELD } from '../../../lib/sales-ops/reporting-design';
import { FCard, FChip, FTable } from './primitives';
import { Divider, FilterChip, ListRow, Muted, SectionHeader, Segmented } from './ui';
import { useField } from './FieldStore';
import { PERMISSION_GROUPS, ROLES } from '../../../lib/sales-ops/field/roles';
import { ROLE_LABEL, SCOPE_LABEL } from '../../../lib/sales-ops/field/labels';
import type { FieldRole, PermScope } from '../../../lib/sales-ops/field/types';
import { useIsNarrow } from '../useBreakpoint';

const SCOPE_CHIP: Record<PermScope, 'mute' | 'acc' | 'warn'> = { self: 'mute', team: 'acc', company: 'warn' };
const LAST_SEEN = ['Just now', '12 min ago', '1 hr ago', 'Today', 'Yesterday', '2 days ago'];

export default function TeamView() {
  const { state } = useField();
  const USERS = state.users;
  const narrow = useIsNarrow();
  const [team, setTeam] = useState('all');
  const [role, setRole] = useState<FieldRole>('area_manager');

  const teams = Array.from(new Set(USERS.map(u => u.team)));
  const people = USERS.filter(u => team === 'all' || u.team === team);
  const def = ROLES.find(r => r.id === role)!;
  const count = (r: FieldRole) => USERS.filter(u => u.role === r).length;

  return (
    <div>
      <SectionHeader label="Team" sub={`${USERS.length} people · read only in this preview`} />
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
        <FilterChip active={team === 'all'} onClick={() => setTeam('all')} count={USERS.length}>Everyone</FilterChip>
        {teams.map(t => <FilterChip key={t} active={team === t} onClick={() => setTeam(t)} count={USERS.filter(u => u.team === t).length}>{t}</FilterChip>)}
      </div>

      {narrow ? (
        <FCard noPad>
          {people.map((u, i) => (
            <ListRow key={u.id}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 14, fontWeight: 600 }}>{u.name}</div>
                  <Muted>{ROLE_LABEL[u.role]} · {u.team}</Muted>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <FChip variant={u.status === 'active' ? 'good' : u.status === 'invited' ? 'acc' : 'mute'}>{u.status === 'invited' ? 'Invite sent' : u.status === 'paused' ? 'Paused' : 'Active'}</FChip>
                  <div><Muted>{u.status === 'invited' ? 'Never' : LAST_SEEN[i % LAST_SEEN.length]}</Muted></div>
                </div>
              </div>
            </ListRow>
          ))}
        </FCard>
      ) : (
        <FCard noPad bodyStyle={{ overflowX: 'auto' }}>
          <FTable
            headers={[
              { label: 'Name', align: 'left' }, { label: 'Email', align: 'left' }, { label: 'Role', align: 'left' },
              { label: 'Team', align: 'left' }, { label: 'Status', align: 'left' }, { label: 'Last seen', align: 'left' },
            ]}
            rows={people.map((u, i) => ({
              cells: [
                <span key="n" style={{ fontWeight: 600 }}>{u.name}</span>,
                <Muted key="e">{u.email}</Muted>,
                ROLE_LABEL[u.role],
                u.team,
                <FChip key="s" variant={u.status === 'active' ? 'good' : u.status === 'invited' ? 'acc' : 'mute'}>{u.status === 'invited' ? 'Invite sent' : u.status === 'paused' ? 'Paused' : 'Active'}</FChip>,
                <Muted key="l">{u.status === 'invited' ? 'Never' : LAST_SEEN[i % LAST_SEEN.length]}</Muted>,
              ],
            }))}
          />
        </FCard>
      )}

      <Divider />

      <SectionHeader label="Roles" sub="What each role can do, and how far it reaches." />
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
