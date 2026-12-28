'use client';

// Plot / Canvass areas
// A manager outlines a patch of streets on the map, names it, ties it to a
// campaign and gives it to one rep or a whole crew. Reps see their own areas
// outlined on the map. Each area shows how far along it is: homes inside,
// homes knocked, people talked to and visits set. Areas can be given to
// someone else, put away (archived) and brought back. Giving and putting away
// are written to the change log.

import { useState } from 'react';
import type { ReactNode } from 'react';
import { FIELD } from '../../../lib/sales-ops/reporting-design';
import { FButton, FCard } from './primitives';
import { newId, useField } from './FieldStore';
import { Drawer, Hint, Label, Mono, Muted, Segmented, Select, inputStyle } from './ui';
import { addAudit } from '../../../lib/sales-ops/field/audit';
import type { CanvassArea, DoorStatus, FieldState } from '../../../lib/sales-ops/field/types';
import { areaCounts, givenTo, isMine } from './CanvassRules';

export const MY_AREA_COLOR = '#FFD54F';
export const AREA_COLOR = '#7F9CFF';

type Who = 'rep' | 'crew';

function repChoices(state: FieldState) {
  return state.users
    .filter(u => (u.role === 'door_setter' || u.role === 'team_lead') && u.status !== 'paused')
    .sort((a, b) => (a.role === 'door_setter' ? 0 : 1) - (b.role === 'door_setter' ? 0 : 1))
    .map(u => ({ id: u.id, label: u.name }));
}

// New area from a drawn outline (ring given), or re-give an existing one.
export function GiveAreaDrawer({ me, ring, area, onClose, onSaved, top }: {
  me: string;
  top?: ReactNode;
  ring?: Array<[number, number]>;
  area?: CanvassArea;
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const { state, update } = useField();
  const reps = repChoices(state);
  const units = state.orgUnits ?? [];
  const [name, setName] = useState(area?.name ?? '');
  const [campaignId, setCampaignId] = useState(area?.campaignId ?? state.campaigns.find(c => !c.archivedAt)?.id ?? '');
  const [who, setWho] = useState<Who>(area?.teamId ? 'crew' : 'rep');
  const [repId, setRepId] = useState(area?.ownerId ?? reps[0]?.id ?? '');
  const [unitId, setUnitId] = useState(area?.teamId ?? units.find(u => u.kind === 'crew' || u.kind === 'market')?.id ?? units[0]?.id ?? '');
  const [notes, setNotes] = useState(area?.notes ?? '');
  const statusById = new Map(state.doorStatuses.map(s => [s.id, s]));
  const theRing = area?.ring ?? ring ?? [];
  const counts = areaCounts(state, theRing, statusById);
  const ok = name.trim().length > 0 && !!campaignId && (who === 'rep' ? !!repId : !!unitId);

  function save() {
    const ownerId = who === 'rep' ? repId : null;
    const teamId = who === 'crew' ? unitId : null;
    const toName = who === 'rep' ? reps.find(r => r.id === repId)?.label ?? 'a rep' : units.find(u => u.id === unitId)?.name ?? 'a crew';
    if (area) {
      update(s => addAudit(
        { ...s, areas: s.areas.map(a => a.id === area.id ? { ...a, name: name.trim(), campaignId, ownerId, teamId, notes: notes.trim() } : a) },
        me, 'area.give', name.trim(), `Gave to ${toName}${area.ownerId !== ownerId || area.teamId !== teamId ? ` (was ${givenTo(state, area)})` : ''}`,
      ));
      onSaved(`${name.trim()} is with ${toName}`);
    } else {
      const a: CanvassArea = {
        id: newId('ar'), name: name.trim(), ring: theRing, campaignId, ownerId, teamId, notes: notes.trim(),
        createdBy: me, createdAt: new Date().toISOString(), archived: false,
      };
      update(s => addAudit({ ...s, areas: [...(s.areas ?? []), a] }, me, 'area.give', a.name, `New area, ${counts.homes} homes, given to ${toName}`));
      onSaved(`${a.name} given to ${toName}, ${counts.homes} homes inside`);
    }
  }

  return (
    <Drawer
      title={area ? 'Give this area' : 'New area'}
      sub={`${counts.homes} homes inside`}
      onClose={onClose}
      footer={<><FButton variant="ghost" onClick={onClose}>Back</FButton><FButton disabled={!ok} onClick={save}>{area ? 'Save' : 'Give it out'}</FButton></>}
    >
      {top}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div><Label>Name</Label><input aria-label="Area name" value={name} onChange={e => setName(e.target.value)} style={inputStyle} placeholder="Ray Rd south blocks" maxLength={60} /></div>
        <div>
          <Label>Campaign</Label>
          <Select ariaLabel="Campaign" value={campaignId} onChange={setCampaignId} options={state.campaigns.filter(c => !c.archivedAt || c.id === campaignId).map(c => ({ id: c.id, label: c.name }))} style={{ width: '100%' }} />
        </div>
        <div>
          <Label>Give it to</Label>
          <Segmented<Who> options={[{ id: 'rep', label: 'One rep' }, { id: 'crew', label: 'A crew' }]} value={who} onChange={setWho} style={{ marginBottom: 8 }} />
          {who === 'rep'
            ? <Select ariaLabel="Rep" value={repId} onChange={setRepId} options={reps} style={{ width: '100%' }} />
            : <Select ariaLabel="Crew" value={unitId} onChange={setUnitId} options={units.map(u => ({ id: u.id, label: u.name }))} style={{ width: '100%' }} />}
        </div>
        <div><Label optional>Notes for the rep</Label><input aria-label="Notes for the rep" value={notes} onChange={e => setNotes(e.target.value)} style={inputStyle} placeholder="Start at the park end" maxLength={140} /></div>
      </div>
    </Drawer>
  );
}

// The areas card. Managers see every area with give and archive controls;
// reps see only theirs.
export function AreaList({ me, rep, manager, statusById, onShow, onGive }: {
  me: string;
  rep: string;
  manager: boolean;
  statusById: Map<string, DoorStatus>;
  onShow: (a: CanvassArea) => void;
  onGive: (a: CanvassArea) => void;
}) {
  const { state, update } = useField();
  const [tab, setTab] = useState<'active' | 'archived'>('active');
  const all = state.areas ?? [];
  const mine = all.filter(a => !a.archived && isMine(state, a, rep));
  const list = manager ? all.filter(a => tab === 'archived' ? a.archived : !a.archived) : mine;

  function setArchived(a: CanvassArea, archived: boolean) {
    update(s => addAudit(
      { ...s, areas: s.areas.map(x => x.id === a.id ? { ...x, archived } : x) },
      me, archived ? 'area.archive' : 'area.restore', a.name, archived ? 'Put away' : 'Brought back',
    ));
  }

  return (
    <FCard
      title={manager ? 'Areas' : 'My areas'}
      titleRight={<Mono style={{ fontSize: 13 }}>{manager ? all.filter(a => !a.archived).length : mine.length}</Mono>}
      noPad
    >
      {manager && (
        <div style={{ padding: '6px 12px 0', display: 'flex', alignItems: 'center', gap: 6 }}>
          <Segmented options={[{ id: 'active', label: 'In use' }, { id: 'archived', label: 'Put away' }]} value={tab} onChange={setTab} />
          <Hint>Draw an area above the map and hand it to a rep or a crew. Their areas are outlined in yellow on their map.</Hint>
        </div>
      )}
      {list.length === 0 ? (
        <div style={{ padding: 12 }}>
          <Muted>{manager ? (tab === 'archived' ? 'Nothing put away.' : 'No areas handed out yet. Use Draw area above the map.') : 'No areas given to you yet.'}</Muted>
        </div>
      ) : list.map(a => {
        const c = areaCounts(state, a.ring, statusById);
        const own = isMine(state, a, rep);
        const camp = state.campaigns.find(x => x.id === a.campaignId)?.name;
        return (
          <div key={a.id} style={{ padding: '10px 12px', borderBottom: `1px solid ${FIELD.line}` }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ width: 10, height: 10, border: `2px solid ${own ? MY_AREA_COLOR : AREA_COLOR}`, flexShrink: 0 }} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.name}</div>
                <Muted>{givenTo(state, a)}{camp ? `, ${camp}` : ''}</Muted>
              </div>
              <FButton small variant="ghost" onClick={() => onShow(a)}>Show</FButton>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6, marginTop: 8, paddingLeft: 20 }}>
              <Count k="Homes" v={c.homes} />
              <Count k="Knocked" v={c.knocked} />
              <Count k="Talked" v={c.contacts} />
              <Count k="Set" v={c.sets} />
            </div>
            {a.notes && <div style={{ fontSize: 12, color: FIELD.inkBody, marginTop: 6, paddingLeft: 20 }}>{a.notes}</div>}
            {manager && (
              <div style={{ display: 'flex', gap: 6, marginTop: 8, paddingLeft: 20 }}>
                {!a.archived && <FButton small variant="ghost" onClick={() => onGive(a)}>Give to someone else</FButton>}
                <FButton small variant="ghost" onClick={() => setArchived(a, !a.archived)}>{a.archived ? 'Bring back' : 'Put away'}</FButton>
              </div>
            )}
          </div>
        );
      })}
    </FCard>
  );
}

function Count({ k, v }: { k: string; v: number }) {
  return (
    <span style={{ display: 'flex', flexDirection: 'column' }}>
      <Mono style={{ fontSize: 16, color: FIELD.ink }}>{v}</Mono>
      <span style={{ fontSize: 11, color: FIELD.inkMuted }}>{k}</span>
    </span>
  );
}
