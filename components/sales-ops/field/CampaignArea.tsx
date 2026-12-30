'use client';

// Plot / Campaign area
// The shapes a campaign covers, on the map and as a list: add one, move its
// corners, remove it. Under the map, the overlap note: homes another campaign
// also covers (by campaign, with counts) and homes someone already reached by
// door or phone in the last 365 days. Every shape change goes in the change log.

import { useMemo, useState } from 'react';
import { FIELD } from '../../../lib/sales-ops/reporting-design';
import { FButton } from './primitives';
import { useField } from './FieldStore';
import { useActor } from './Actor';
import { Mono, Muted } from './ui';
import { addAudit } from '../../../lib/sales-ops/field/audit';
import type { Campaign, FieldState } from '../../../lib/sales-ops/field/types';
import CampaignMap, { EditBar, liveRingsOf, type EditMode } from './CampaignMap';
import { homesInRings, overlapFor, shapesOf, withShapes, type Overlap, type Shape } from './CampaignRules';
import { useIsPlotNarrow } from '../useBreakpoint';

export function OverlapNote({ o, drawing }: { o: Overlap; drawing?: boolean }) {
  if (!o.homes) {
    return <Muted style={{ display: 'block', padding: '8px 0' }}>{drawing ? 'No homes inside yet. Keep adding corners.' : 'No homes on the map inside these shapes yet.'}</Muted>;
  }
  const sharedTotal = o.sharedHomes.size;
  const clean = !sharedTotal && !o.contacted;
  return (
    <div style={{ borderLeft: `2px solid ${clean ? FIELD.good : FIELD.warn}`, padding: '8px 12px', background: FIELD.surface, fontSize: 13, display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div><Mono style={{ fontWeight: 700 }}>{o.homes}</Mono> home{o.homes === 1 ? '' : 's'} inside{clean ? ', none shared and none reached this past year.' : '.'}</div>
      {sharedTotal > 0 && (
        <div>
          <Mono style={{ color: '#FF8FA3', fontWeight: 700 }}>{sharedTotal}</Mono> also sit in another campaign:{' '}
          {o.shared.map((x, i) => <span key={x.id}>{i ? ', ' : ''}{x.name} (<Mono>{x.count}</Mono>)</span>)}.
          <div style={{ color: FIELD.inkSubtle, fontSize: 12, marginTop: 3 }}>
            A home inside two campaigns belongs to both. If one campaign puts it on hold or marks it do not contact, it is held in the other one too.
          </div>
        </div>
      )}
      {o.contacted > 0 && (
        <div><Mono style={{ color: '#2DD4BF', fontWeight: 700 }}>{o.contacted}</Mono> were knocked or called in the last 365 days.</div>
      )}
    </div>
  );
}

export default function CampaignArea({ c }: { c: Campaign }) {
  const { state, update } = useField();
  const [me] = useActor();
  const narrow = useIsPlotNarrow();
  const [mode, setMode] = useState<EditMode>(null);
  const shapes = useMemo(() => shapesOf(c), [c]);
  const rings = useMemo(() => liveRingsOf(shapes, mode), [shapes, mode]);
  const overlap = useMemo(() => overlapFor(state, rings, c.id), [state, rings, c.id]);

  function save(next: Shape[], what: string) {
    update(s => addAudit(
      { ...s, campaigns: s.campaigns.map(x => (x.id === c.id ? withShapes(x, next) : x)) },
      me, 'campaign.area', c.name || 'Untitled', what,
    ));
  }

  function onSave(ring: Shape['ring']) {
    if (!mode) return;
    if (mode.kind === 'add') {
      const n = shapes.length + 1;
      save([...shapes, { id: `sh-${Date.now().toString(36)}`, name: n === 1 ? 'Main shape' : `Shape ${n}`, ring }], `Added a shape with ${ring.length} corners`);
    } else {
      const sh = shapes.find(x => x.id === mode.id);
      save(shapes.map(x => (x.id === mode.id ? { ...x, ring } : x)), `Moved the corners of ${sh?.name ?? 'a shape'}`);
    }
    setMode(null);
  }

  function remove(sh: Shape) {
    if (!window.confirm(`Remove ${sh.name}? Homes stay on the map; they just stop counting for this campaign.`)) return;
    save(shapes.filter(x => x.id !== sh.id), `Removed ${sh.name}`);
  }

  return (
    <div style={{ display: 'grid', gridTemplateColumns: narrow ? '1fr' : 'minmax(0, 1fr) 300px', gap: 18, alignItems: 'start' }}>
      <div>
        <CampaignMap state={state} selfId={c.id} shapes={shapes} mode={mode} setMode={setMode} overlap={overlap} height={narrow ? 360 : 480} />
        <EditBar mode={mode} setMode={setMode} onSave={onSave} />
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <span style={{ fontSize: 11, color: FIELD.inkSubtle, letterSpacing: '0.04em', textTransform: 'uppercase' }}>Shapes ({shapes.length})</span>
            <FButton small onClick={() => setMode({ kind: 'add', pts: [] })} disabled={!!mode} style={{ borderRadius: 2 }}>Add a shape</FButton>
          </div>
          {shapes.length === 0 && <Muted>No shapes yet. Add one to say which streets this campaign covers.</Muted>}
          {shapes.map(sh => (
            <ShapeRow key={sh.id} sh={sh} state={state} busy={!!mode} editing={mode?.kind === 'edit' && mode.id === sh.id}
              onEdit={() => setMode({ kind: 'edit', id: sh.id, pts: sh.ring, pick: null })} onRemove={() => remove(sh)} />
          ))}
        </div>
        <div>
          <div style={{ fontSize: 11, color: FIELD.inkSubtle, letterSpacing: '0.04em', textTransform: 'uppercase', marginBottom: 8 }}>Overlap</div>
          <OverlapNote o={overlap} drawing={!!mode} />
        </div>
      </div>
    </div>
  );
}

function ShapeRow({ sh, state, busy, editing, onEdit, onRemove }: { sh: Shape; state: FieldState; busy: boolean; editing: boolean; onEdit: () => void; onRemove: () => void }) {
  const n = homesInRings(state.homes, [sh.ring]).length;
  return (
    <div style={{ padding: '9px 0', borderBottom: `1px solid ${FIELD.line}`, display: 'flex', gap: 8, alignItems: 'center' }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 14, fontWeight: 600 }}>{sh.name}{editing && <span style={{ color: FIELD.accent, fontWeight: 400 }}> · editing</span>}</div>
        <Muted><Mono>{n}</Mono> homes · <Mono>{sh.ring.length}</Mono> corners</Muted>
      </div>
      <FButton small variant="ghost" onClick={onEdit} disabled={busy} style={{ borderRadius: 2 }}>Edit corners</FButton>
      <FButton small variant="destructive" onClick={onRemove} disabled={busy} aria-label={`Remove ${sh.name}`} style={{ borderRadius: 2 }}>Remove</FButton>
    </div>
  );
}
