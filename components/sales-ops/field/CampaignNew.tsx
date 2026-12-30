'use client';

// Plot / New campaign
// Name it, jot what it's for and draw where it is. The overlap note updates
// as each corner goes down, so you see shared homes and recent contact before
// you save. A new campaign starts as "Getting ready" (status 'setup'), and the
// creation goes in the change log.

import { useMemo, useState } from 'react';
import { FIELD } from '../../../lib/sales-ops/reporting-design';
import { FButton } from './primitives';
import { newId, useField } from './FieldStore';
import { useActor } from './Actor';
import { Label, Muted, SectionHeader, inputStyle } from './ui';
import { addAudit } from '../../../lib/sales-ops/field/audit';
import CampaignMap, { liveRingsOf, type EditMode } from './CampaignMap';
import { OverlapNote } from './CampaignArea';
import { blankCampaign, overlapFor, type Shape } from './CampaignRules';
import { useIsPlotNarrow } from '../useBreakpoint';

const NO_SHAPES: Shape[] = [];

export default function CampaignNew({ initialName, onCancel, onCreated }: { initialName: string; onCancel: () => void; onCreated: (id: string) => void }) {
  const { state, update } = useField();
  const [me] = useActor();
  const narrow = useIsPlotNarrow();
  const [name, setName] = useState(initialName);
  const [notes, setNotes] = useState('');
  const [mode, setMode] = useState<EditMode>({ kind: 'add', pts: [] });
  const rings = useMemo(() => liveRingsOf(NO_SHAPES, mode), [mode]);
  const overlap = useMemo(() => overlapFor(state, rings, null), [state, rings]);
  const pts = mode?.pts ?? [];
  const ok = name.trim().length > 0 && pts.length >= 3;

  function create() {
    if (!ok) return;
    const c = { ...blankCampaign(newId('cp'), name.trim()), notes: notes.trim(), area: pts };
    update(s => addAudit({ ...s, campaigns: [...s.campaigns, c] }, me, 'campaign.create', c.name, `New campaign with ${overlap.homes} homes inside`));
    onCreated(c.id);
  }

  return (
    <div>
      <SectionHeader label="New campaign" sub="Name it, then tap the map at each corner of the area." />
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? '1fr' : 'minmax(0, 1fr) 300px', gap: 18, alignItems: 'start' }}>
        <div>
          <CampaignMap state={state} selfId={null} shapes={NO_SHAPES} mode={mode} setMode={m => setMode(m ?? { kind: 'add', pts: [] })} overlap={overlap} height={narrow ? 340 : 480} />
          <div style={{ display: 'flex', gap: 8, padding: '10px 0' }}>
            <FButton small variant="ghost" onClick={() => setMode({ kind: 'add', pts: pts.slice(0, -1) })} disabled={!pts.length} style={{ borderRadius: 2 }}>Undo corner</FButton>
            <FButton small variant="ghost" onClick={() => setMode({ kind: 'add', pts: [] })} disabled={!pts.length} style={{ borderRadius: 2 }}>Start over</FButton>
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <label>
            <Label>Name</Label>
            <input aria-label="Campaign name" value={name} onChange={e => setName(e.target.value)} maxLength={80} placeholder="Mesa east, spring push" style={{ ...inputStyle, borderRadius: 2 }} />
          </label>
          <label>
            <Label optional>Notes</Label>
            <textarea aria-label="Notes" value={notes} onChange={e => setNotes(e.target.value)} maxLength={300} rows={3} placeholder="Who it targets, what to say" style={{ ...inputStyle, borderRadius: 2, resize: 'vertical', fontSize: 14 }} />
          </label>
          <div>
            <Label>Overlap</Label>
            <OverlapNote o={overlap} drawing />
          </div>
          <Muted>It starts as getting ready. Add people and leads on its page, then set it to running.</Muted>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', borderTop: `1px solid ${FIELD.line}`, paddingTop: 12 }}>
            <FButton variant="ghost" onClick={onCancel} style={{ borderRadius: 2 }}>Cancel</FButton>
            <FButton onClick={create} disabled={!ok} style={{ borderRadius: 2 }}>Create campaign</FButton>
          </div>
        </div>
      </div>
    </div>
  );
}
