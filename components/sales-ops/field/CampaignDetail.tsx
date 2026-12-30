'use client';

// Plot / Campaign page
// One campaign, four parts: Area (its shapes on the map and the overlap
// note), People (callers and field team), Leads (list, import, moves) and
// Settings (the same form the table row opens). The status can be changed
// from the header.

import { useMemo } from 'react';
import { FIELD } from '../../../lib/sales-ops/reporting-design';
import { useField } from './FieldStore';
import { Mono, Segmented } from './ui';
import type { Campaign } from '../../../lib/sales-ops/field/types';
import CampaignArea from './CampaignArea';
import CampaignPeople from './CampaignPeople';
import CampaignLeads from './CampaignLeads';
import { Num, Outline, PipelineBar, Settings, StatusPick, per, ratio } from './CampaignParts';
import { callsByLeadMap, campaignNumbers } from './CampaignRules';
import { useIsPlotNarrow } from '../useBreakpoint';

export type Section = 'area' | 'people' | 'leads' | 'settings';

export default function CampaignDetail({ id, section, setSection, onBack }: { id: string; section: Section; setSection: (s: Section) => void; onBack: () => void }) {
  const { state, update } = useField();
  const narrow = useIsPlotNarrow();
  const c = state.campaigns.find(x => x.id === id);
  const knocked = useMemo(() => new Set(state.knocks.filter(k => !k.undoneAt).map(k => k.homeId)), [state.knocks]);
  const byLead = useMemo(() => callsByLeadMap(state.calls), [state.calls]);

  if (!c) {
    return (
      <div>
        <BackLink onBack={onBack} />
        <div style={{ color: FIELD.inkSubtle, marginTop: 12 }}>That campaign is gone or not loaded yet.</div>
      </div>
    );
  }
  const n = campaignNumbers(c, state, knocked, byLead);
  const patch = (p: Partial<Campaign>) => update(s => ({ ...s, campaigns: s.campaigns.map(x => (x.id === c.id ? { ...x, ...p } : x)) }));

  return (
    <div>
      <BackLink onBack={onBack} />
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, margin: '10px 0 14px', flexWrap: 'wrap' }}>
        <Outline c={c} s={state} size={48} />
        <div style={{ flex: 1, minWidth: 180 }}>
          <div style={{ fontSize: 24, fontWeight: 600, letterSpacing: '-0.01em', lineHeight: 1.1 }}>{c.name || 'Untitled'}</div>
          <div style={{ fontSize: 13, color: FIELD.inkMuted, marginTop: 4 }}>
            <Mono>{n.homes}</Mono> homes · <Mono>{n.leads}</Mono> leads · <Mono>{(c.dialerIds ?? []).length}</Mono> callers · <Mono>{c.teamIds.length}</Mono> in the field
          </div>
        </div>
        <StatusPick c={c} />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: narrow ? 'repeat(3, 1fr)' : 'repeat(7, auto)', justifyContent: 'start', gap: narrow ? '14px 18px' : '0 36px', padding: '2px 0 14px' }}>
        <Num v={n.visits} label="Visits" />
        <Num v={n.sat} label="Sat" />
        <Num v={n.signed} label="Signed" />
        <Num v={per(c.spend, n.signed)} label="Per sale" />
        <Num v={per(c.spend, n.leads)} label="Per lead" />
        <Num v={ratio(n.calls, n.phoneSets)} label="Calls per set" />
        <Num v={ratio(n.phoneSets, n.callers)} label="Sets per caller" />
      </div>
      <PipelineBar n={n} />
      <Segmented<Section>
        options={[{ id: 'area', label: 'Area' }, { id: 'people', label: 'People' }, { id: 'leads', label: `Leads (${n.leads})` }, { id: 'settings', label: 'Settings' }]}
        value={section}
        onChange={setSection}
        style={{ margin: '18px 0 16px' }}
      />
      {section === 'area' && <CampaignArea c={c} />}
      {section === 'people' && <CampaignPeople c={c} />}
      {section === 'leads' && <CampaignLeads c={c} />}
      {section === 'settings' && <Settings c={c} n={n} patch={patch} showTeam={false} />}
    </div>
  );
}

function BackLink({ onBack }: { onBack: () => void }) {
  return (
    <button type="button" onClick={onBack} style={{ background: 'none', border: 0, padding: 0, color: FIELD.inkMuted, cursor: 'pointer', fontFamily: FIELD.fontSans, fontSize: 13 }}>
      ‹ All campaigns
    </button>
  );
}
