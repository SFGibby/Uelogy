'use client';

// Plot / Admin / Org chart. A tree of units (company, state, market, office,
// crew) with the people in each. Units can be added, renamed, moved and
// removed; people can be moved or loaned to another unit until a date. When a
// loan's date has passed the person shows back in their home unit (computed in
// effectiveUnit, nothing is written).

import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { FIELD } from '../../../lib/sales-ops/reporting-design';
import { FButton, FChip } from './primitives';
import { Drawer, Empty, Hint, KV, Label, Muted, SectionHeader, Select, inputStyle, Toast, useToast } from './ui';
import { newId, useField } from './FieldStore';
import { useActor } from './Actor';
import { addAudit } from '../../../lib/sales-ops/field/audit';
import { dayKey } from '../../../lib/sales-ops/field/mock-data';
import { ROLE_LABEL, dateOf } from '../../../lib/sales-ops/field/labels';
import type { Membership, OrgUnit } from '../../../lib/sales-ops/field/types';
import { effectiveUnit } from './AdminShared';

const KIND_LABEL: Record<OrgUnit['kind'], string> = { company: 'Company', state: 'State', market: 'Market', office: 'Office', crew: 'Crew' };
const KINDS = Object.keys(KIND_LABEL) as OrgUnit['kind'][];

export default function AdminOrgChart() {
  const { state, update, today } = useField();
  const [me] = useActor();
  const [toast, say] = useToast();
  const [unitId, setUnitId] = useState<string | null>(null);
  const [personId, setPersonId] = useState<string | null>(null);
  const tKey = dayKey(today);
  const units = state.orgUnits;
  const unitName = (id: string | null | undefined) => units.find(u => u.id === id)?.name ?? 'No unit';

  // Who is in each unit today.
  const placed = useMemo(() => {
    const m = new Map<string, Array<{ m: Membership; onLoan: boolean }>>();
    for (const mem of state.memberships) {
      const e = effectiveUnit(mem, tKey);
      const list = m.get(e.unitId) ?? [];
      list.push({ m: mem, onLoan: e.onLoan });
      m.set(e.unitId, list);
    }
    return m;
  }, [state.memberships, tKey]);

  const unplaced = state.users.filter(u => !state.memberships.some(m => m.userId === u.id));
  const roots = units.filter(u => !u.parentId || !units.some(x => x.id === u.parentId));
  const children = (id: string) => units.filter(u => u.parentId === id);

  function addUnit(parentId: string | null) {
    const parentKind = units.find(u => u.id === parentId)?.kind;
    const kind = parentKind ? KINDS[Math.min(KINDS.length - 1, KINDS.indexOf(parentKind) + 1)] : 'company';
    const u: OrgUnit = { id: newId('ou'), name: `New ${KIND_LABEL[kind].toLowerCase()}`, kind, parentId };
    update(s => addAudit({ ...s, orgUnits: [...s.orgUnits, u] }, me, 'org.unit_add', u.name, `Added under ${unitName(parentId)}.`));
    setUnitId(u.id);
  }

  // Ids of a unit and everything under it, so a unit can't be moved inside itself.
  function subtree(id: string): Set<string> {
    const out = new Set([id]);
    let grew = true;
    while (grew) {
      grew = false;
      for (const u of units) if (u.parentId && out.has(u.parentId) && !out.has(u.id)) { out.add(u.id); grew = true; }
    }
    return out;
  }

  function renderUnit(u: OrgUnit, depth: number): ReactNode {
    const people = placed.get(u.id) ?? [];
    return (
      <div key={u.id} style={{ marginLeft: depth ? 18 : 0, borderLeft: depth ? `1px solid ${FIELD.lineHi}` : undefined, paddingLeft: depth ? 12 : 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 0', borderBottom: `1px solid ${FIELD.lineLight}`, flexWrap: 'wrap' }}>
          <button type="button" onClick={() => setUnitId(u.id)} style={{ background: 'none', border: 0, padding: 0, color: FIELD.ink, fontFamily: FIELD.fontSans, fontSize: 15, fontWeight: 600, cursor: 'pointer', textAlign: 'left' }}>
            {u.name}
          </button>
          <FChip variant="mute">{KIND_LABEL[u.kind]}</FChip>
          <Muted>{people.length} {people.length === 1 ? 'person' : 'people'}</Muted>
          <span style={{ marginLeft: 'auto' }}><FButton small variant="ghost" onClick={() => addUnit(u.id)}>Add unit inside</FButton></span>
        </div>
        {people.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, padding: '8px 0 10px' }}>
            {people.map(({ m, onLoan }) => {
              const user = state.users.find(x => x.id === m.userId);
              if (!user) return null;
              return (
                <button key={m.id} type="button" onClick={() => setPersonId(user.id)} title={ROLE_LABEL[user.role]}
                  style={{ background: FIELD.surfaceSub, border: `1px solid ${onLoan ? FIELD.warn : FIELD.line}`, color: FIELD.ink, borderRadius: FIELD.radius, padding: '4px 9px', fontFamily: FIELD.fontSans, fontSize: 13, cursor: 'pointer' }}>
                  {user.name}
                  {onLoan && <span style={{ color: FIELD.warn, fontSize: 11, marginLeft: 6 }}>on loan to {dateOf(`${m.loanUntil}T12:00:00`)}</span>}
                </button>
              );
            })}
          </div>
        )}
        {children(u.id).map(c => renderUnit(c, depth + 1))}
      </div>
    );
  }

  const unit = unitId ? units.find(u => u.id === unitId) ?? null : null;
  const person = personId ? state.users.find(u => u.id === personId) ?? null : null;
  const mem = person ? state.memberships.find(m => m.userId === person.id) ?? null : null;

  return (
    <div>
      <SectionHeader
        label="Org chart"
        sub={<>{units.length} units<Hint>Tap a unit to rename, move or remove it. Tap a person to move them or loan them out. A loan ends by itself on its date.</Hint></>}
        right={<FButton small onClick={() => addUnit(roots[0]?.id ?? null)}>Add unit</FButton>}
      />
      {roots.length === 0 ? <Empty>No units yet.</Empty> : roots.map(r => renderUnit(r, 0))}
      {unplaced.length > 0 && (
        <div style={{ marginTop: 16 }}>
          <Label>Not in any unit</Label>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {unplaced.map(u => (
              <button key={u.id} type="button" onClick={() => setPersonId(u.id)} style={{ background: 'none', border: `1px dashed ${FIELD.lineHi}`, color: FIELD.inkBody, borderRadius: FIELD.radius, padding: '4px 9px', fontFamily: FIELD.fontSans, fontSize: 13, cursor: 'pointer' }}>{u.name}</button>
            ))}
          </div>
        </div>
      )}

      {unit && (
        <UnitDrawer
          key={unit.id}
          unit={unit}
          parents={units.filter(u => !subtree(unit.id).has(u.id))}
          hasPeople={(placed.get(unit.id)?.length ?? 0) > 0 || state.memberships.some(m => m.unitId === unit.id || m.homeUnitId === unit.id)}
          hasChildren={children(unit.id).length > 0}
          onClose={() => setUnitId(null)}
          onSave={p => {
            update(s => {
              const before = s.orgUnits.find(u => u.id === unit.id)!;
              const changes: string[] = [];
              if (p.name !== before.name) changes.push(`renamed from ${before.name}`);
              if (p.kind !== before.kind) changes.push(`now a ${KIND_LABEL[p.kind].toLowerCase()}`);
              if (p.parentId !== before.parentId) changes.push(`moved under ${unitName(p.parentId)}`);
              if (!changes.length) return s;
              const next = { ...s, orgUnits: s.orgUnits.map(u => u.id === unit.id ? { ...u, ...p } : u) };
              return addAudit(next, me, 'org.unit_update', p.name, `${changes.join(', ')}.`);
            });
            say('Unit saved');
            setUnitId(null);
          }}
          onRemove={() => {
            update(s => addAudit({ ...s, orgUnits: s.orgUnits.filter(u => u.id !== unit.id) }, me, 'org.unit_remove', unit.name, 'Removed the unit.'));
            say('Unit removed');
            setUnitId(null);
          }}
        />
      )}

      {person && (
        <PersonDrawer
          key={person.id}
          name={person.name}
          sub={ROLE_LABEL[person.role]}
          mem={mem}
          units={units}
          tKey={tKey}
          onClose={() => setPersonId(null)}
          onMove={toUnit => {
            update(s => {
              const cur = s.memberships.find(m => m.userId === person.id);
              const next: Membership = cur ? { id: cur.id, userId: person.id, unitId: toUnit } : { id: newId('m'), userId: person.id, unitId: toUnit };
              const memberships = cur ? s.memberships.map(m => m.id === cur.id ? next : m) : [...s.memberships, next];
              return addAudit({ ...s, memberships }, me, 'org.move', person.name, `Moved to ${unitName(toUnit)}.`);
            });
            say(`${person.name} moved`);
          }}
          onLoan={(toUnit, until) => {
            update(s => {
              const cur = s.memberships.find(m => m.userId === person.id);
              if (!cur) return s;
              const home = effectiveUnit(cur, tKey).onLoan ? cur.homeUnitId! : effectiveUnit(cur, tKey).unitId;
              const next: Membership = { ...cur, unitId: toUnit, homeUnitId: home, loanUntil: until };
              return addAudit({ ...s, memberships: s.memberships.map(m => m.id === cur.id ? next : m) }, me, 'org.loan', person.name, `Loaned to ${unitName(toUnit)} until ${dateOf(`${until}T12:00:00`)}, home is ${unitName(home)}.`);
            });
            say(`${person.name} loaned out`);
          }}
          onEndLoan={() => {
            update(s => {
              const cur = s.memberships.find(m => m.userId === person.id);
              if (!cur?.homeUnitId) return s;
              const next: Membership = { id: cur.id, userId: cur.userId, unitId: cur.homeUnitId };
              return addAudit({ ...s, memberships: s.memberships.map(m => m.id === cur.id ? next : m) }, me, 'org.loan_end', person.name, `Back in ${unitName(cur.homeUnitId)}.`);
            });
            say('Loan ended');
          }}
        />
      )}
      <Toast text={toast} />
    </div>
  );
}

function UnitDrawer({ unit, parents, hasPeople, hasChildren, onClose, onSave, onRemove }: {
  unit: OrgUnit; parents: OrgUnit[]; hasPeople: boolean; hasChildren: boolean;
  onClose: () => void; onSave: (p: Omit<OrgUnit, 'id'>) => void; onRemove: () => void;
}) {
  const [name, setName] = useState(unit.name);
  const [kind, setKind] = useState(unit.kind);
  const [parentId, setParentId] = useState(unit.parentId ?? '');
  const blocked = hasPeople || hasChildren;
  return (
    <Drawer title={unit.name} sub={KIND_LABEL[unit.kind]} onClose={onClose}
      footer={<>
        <FButton variant="destructive" disabled={blocked} onClick={() => { if (window.confirm(`Remove ${unit.name}?`)) onRemove(); }}>Remove</FButton>
        <FButton disabled={!name.trim()} onClick={() => onSave({ name: name.trim(), kind, parentId: parentId || null })}>Save</FButton>
      </>}
    >
      <div style={{ marginBottom: 12 }}><Label>Name</Label><input value={name} maxLength={60} onChange={e => setName(e.target.value)} style={inputStyle} /></div>
      <div style={{ marginBottom: 12 }}><Label>Kind</Label><Select ariaLabel="Kind" value={kind} onChange={setKind} options={KINDS.map(k => ({ id: k, label: KIND_LABEL[k] }))} style={{ width: '100%' }} /></div>
      <div style={{ marginBottom: 12 }}><Label>Sits under</Label><Select ariaLabel="Sits under" value={parentId} onChange={setParentId} options={[{ id: '', label: 'Nothing (top level)' }, ...parents.map(p => ({ id: p.id, label: `${p.name} (${KIND_LABEL[p.kind].toLowerCase()})` }))]} style={{ width: '100%' }} /></div>
      {blocked && <Muted>Move its people and units out before removing it.</Muted>}
    </Drawer>
  );
}

function PersonDrawer({ name, sub, mem, units, tKey, onClose, onMove, onLoan, onEndLoan }: {
  name: string; sub: string; mem: Membership | null; units: OrgUnit[]; tKey: string;
  onClose: () => void; onMove: (unitId: string) => void; onLoan: (unitId: string, until: string) => void; onEndLoan: () => void;
}) {
  const eff = mem ? effectiveUnit(mem, tKey) : null;
  const [moveTo, setMoveTo] = useState(eff?.unitId ?? units[0]?.id ?? '');
  const [loanTo, setLoanTo] = useState(units.find(u => u.id !== eff?.unitId)?.id ?? '');
  const [until, setUntil] = useState('');
  const nameOfUnit = (id?: string) => units.find(u => u.id === id)?.name ?? 'No unit';
  const opts = units.map(u => ({ id: u.id, label: u.name }));
  return (
    <Drawer title={name} sub={sub} onClose={onClose}>
      <KV rows={[
        ['Unit today', nameOfUnit(eff?.unitId)],
        ...(eff?.onLoan ? [['On loan until', dateOf(`${mem!.loanUntil}T12:00:00`)] as [string, ReactNode], ['Home unit', nameOfUnit(mem!.homeUnitId)] as [string, ReactNode]] : []),
      ]} />
      {eff?.onLoan && <div style={{ marginTop: 12 }}><FButton small variant="ghost" onClick={onEndLoan}>End loan now</FButton></div>}

      <div style={{ borderTop: `1px solid ${FIELD.line}`, margin: '18px 0 14px' }} />
      <Label>Move for good</Label>
      <div style={{ display: 'flex', gap: 8 }}>
        <Select ariaLabel="Move to" value={moveTo} onChange={setMoveTo} options={opts} style={{ flex: 1 }} />
        <FButton small onClick={() => onMove(moveTo)} disabled={!moveTo || (moveTo === eff?.unitId && !eff?.onLoan)}>Move</FButton>
      </div>

      <div style={{ borderTop: `1px solid ${FIELD.line}`, margin: '18px 0 14px' }} />
      <Label>Loan to another unit</Label>
      {!mem ? <Muted>Put them in a unit first.</Muted> : (
        <>
          <Select ariaLabel="Loan to" value={loanTo} onChange={setLoanTo} options={opts.filter(o => o.id !== (eff?.onLoan ? mem.homeUnitId : eff?.unitId))} style={{ width: '100%', marginBottom: 8 }} />
          <div style={{ display: 'flex', gap: 8 }}>
            <input type="date" aria-label="Loan ends on" value={until} min={tKey} onChange={e => setUntil(e.target.value)} style={{ ...inputStyle, flex: 1 }} />
            <FButton small disabled={!loanTo || !until || until < tKey} onClick={() => onLoan(loanTo, until)}>Loan</FButton>
          </div>
          <div style={{ marginTop: 6 }}><Muted>They show back home the day after this date.</Muted></div>
        </>
      )}
    </Drawer>
  );
}
