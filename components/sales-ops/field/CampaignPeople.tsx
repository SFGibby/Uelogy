'use client';

// Plot / Campaign people
// Who works the campaign. Callers (phone setters, campaign.dialerIds) work one
// campaign at a time, so adding a caller here takes them off any other
// campaign, and the picker says where they are now. The field team (closers
// and door setters, campaign.teamIds) can be on as many campaigns as needed.
// People who were invited but haven't started yet are marked. Changes are
// written to the change log.

import { FIELD } from '../../../lib/sales-ops/reporting-design';
import { FChip } from './primitives';
import { useField } from './FieldStore';
import { useActor } from './Actor';
import { Hint, Muted, Select } from './ui';
import { addAudit } from '../../../lib/sales-ops/field/audit';
import { ROLE_LABEL } from '../../../lib/sales-ops/field/labels';
import type { Campaign, FieldState, FieldUser } from '../../../lib/sales-ops/field/types';
import { useIsPlotNarrow } from '../useBreakpoint';

const head: React.CSSProperties = { fontSize: 11, color: FIELD.inkSubtle, letterSpacing: '0.04em', textTransform: 'uppercase', marginBottom: 8, display: 'flex', alignItems: 'center' };

function callerHome(s: FieldState, userId: string, selfId: string): Campaign | undefined {
  return s.campaigns.find(c => c.id !== selfId && (c.dialerIds ?? []).includes(userId));
}

export default function CampaignPeople({ c }: { c: Campaign }) {
  const { state, update } = useField();
  const [me] = useActor();
  const narrow = useIsPlotNarrow();
  const label = c.name || 'Untitled';
  const dialerIds = c.dialerIds ?? [];
  const byId = (id: string) => state.users.find(u => u.id === id);

  const callers = dialerIds.map(byId).filter((u): u is FieldUser => !!u);
  const team = c.teamIds.map(byId).filter((u): u is FieldUser => !!u);
  const callerChoices = state.users.filter(u => u.role === 'phone_setter' && u.status !== 'paused' && !dialerIds.includes(u.id));
  const teamChoices = state.users.filter(u => (u.role === 'closer' || u.role === 'door_setter') && u.status !== 'paused' && !c.teamIds.includes(u.id));
  const invited = [...callers, ...team].filter(u => u.status === 'invited');

  function addCaller(id: string) {
    const u = byId(id);
    if (!u) return;
    const from = callerHome(state, id, c.id);
    update(s => addAudit(
      {
        ...s,
        campaigns: s.campaigns.map(x => {
          if (x.id === c.id) return { ...x, dialerIds: [...(x.dialerIds ?? []).filter(d => d !== id), id] };
          if ((x.dialerIds ?? []).includes(id)) return { ...x, dialerIds: (x.dialerIds ?? []).filter(d => d !== id) };
          return x;
        }),
      },
      me, 'campaign.callers', label, from ? `Moved ${u.name} here from ${from.name}` : `Added ${u.name} as a caller`,
    ));
  }
  function removeCaller(u: FieldUser) {
    update(s => addAudit(
      { ...s, campaigns: s.campaigns.map(x => (x.id === c.id ? { ...x, dialerIds: (x.dialerIds ?? []).filter(d => d !== u.id) } : x)) },
      me, 'campaign.callers', label, `Took ${u.name} off the callers`,
    ));
  }
  function addTeam(id: string) {
    const u = byId(id);
    if (!u) return;
    update(s => addAudit(
      { ...s, campaigns: s.campaigns.map(x => (x.id === c.id ? { ...x, teamIds: [...x.teamIds.filter(t => t !== id), id] } : x)) },
      me, 'campaign.team', label, `Added ${u.name} to the field team`,
    ));
  }
  function removeTeam(u: FieldUser) {
    update(s => addAudit(
      { ...s, campaigns: s.campaigns.map(x => (x.id === c.id ? { ...x, teamIds: x.teamIds.filter(t => t !== u.id) } : x)) },
      me, 'campaign.team', label, `Took ${u.name} off the field team`,
    ));
  }

  return (
    <div style={{ display: 'grid', gridTemplateColumns: narrow ? '1fr' : '1fr 1fr', gap: 28 }}>
      <section>
        <div style={head}>Callers ({callers.length})<Hint>A caller works one campaign at a time. Adding someone here takes them off the campaign they are on now.</Hint></div>
        {callers.length === 0 && <Muted style={{ display: 'block', marginBottom: 8 }}>No callers yet.</Muted>}
        {callers.map(u => <Person key={u.id} u={u} onRemove={() => removeCaller(u)} />)}
        <div style={{ marginTop: 10 }}>
          <Select
            ariaLabel="Add a caller"
            value=""
            onChange={v => { if (v) addCaller(v); }}
            options={[{ id: '', label: '+ Add a caller' }, ...callerChoices.map(u => {
              const from = callerHome(state, u.id, c.id);
              return { id: u.id, label: `${u.name}${from ? ` (moves off ${from.name})` : ''}${u.status === 'invited' ? ', not started yet' : ''}` };
            })]}
            style={{ fontSize: 13, padding: '5px 8px', borderRadius: 2, maxWidth: '100%' }}
          />
        </div>
      </section>
      <section>
        <div style={head}>Field team ({team.length})<Hint>Closers and door setters. They can be on more than one campaign.</Hint></div>
        {team.length === 0 && <Muted style={{ display: 'block', marginBottom: 8 }}>Nobody on the field team yet.</Muted>}
        {team.map(u => <Person key={u.id} u={u} onRemove={() => removeTeam(u)} />)}
        <div style={{ marginTop: 10 }}>
          <Select
            ariaLabel="Add to the field team"
            value=""
            onChange={v => { if (v) addTeam(v); }}
            options={[{ id: '', label: '+ Add a closer or door setter' }, ...teamChoices.map(u => ({ id: u.id, label: `${u.name}, ${ROLE_LABEL[u.role].toLowerCase()}${u.status === 'invited' ? ', not started yet' : ''}` }))]}
            style={{ fontSize: 13, padding: '5px 8px', borderRadius: 2, maxWidth: '100%' }}
          />
        </div>
      </section>
      {invited.length > 0 && (
        <section style={{ gridColumn: '1 / -1' }}>
          <div style={head}>Invited, not started ({invited.length})</div>
          <Muted>{invited.map(u => u.name).join(', ')} {invited.length === 1 ? 'has' : 'have'} an invite but {invited.length === 1 ? 'hasn\'t' : 'haven\'t'} signed in yet. They stay on this campaign and see it as soon as they sign in.</Muted>
        </section>
      )}
    </div>
  );
}

function Person({ u, onRemove }: { u: FieldUser; onRemove: () => void }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 0', borderBottom: `1px solid ${FIELD.line}` }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 14, fontWeight: 600 }}>{u.name}</div>
        <Muted>{ROLE_LABEL[u.role]} · {u.team}</Muted>
      </div>
      {u.status === 'invited' && <FChip variant="warn">Not started</FChip>}
      {u.status === 'paused' && <FChip variant="mute">Paused</FChip>}
      <button type="button" aria-label={`Remove ${u.name}`} onClick={onRemove} style={{ background: 'none', border: 0, color: FIELD.inkMuted, cursor: 'pointer', fontSize: 16, padding: '2px 6px' }}>×</button>
    </div>
  );
}
