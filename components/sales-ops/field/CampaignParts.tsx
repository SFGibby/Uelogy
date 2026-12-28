'use client';

// Plot / Campaign parts
// Small pieces shared by the campaign table and the campaign page: the
// territory outline thumbnail, big numbers, the lead pipeline bar and legend
// (lead pool buckets), the status picker and the settings form (name, spend,
// visits per hour, team, notes).

import { FIELD } from '../../../lib/sales-ops/reporting-design';
import { FChip } from './primitives';
import { useField } from './FieldStore';
import { useActor } from './Actor';
import { Mono, Select, inputStyle } from './ui';
import { allUsers } from '../../../lib/sales-ops/field/mock-data';
import { money } from '../../../lib/sales-ops/field/labels';
import { addAudit } from '../../../lib/sales-ops/field/audit';
import { bounds, inRing } from '../../../lib/sales-ops/field/geo';
import type { Campaign, CampaignStatus, FieldState } from '../../../lib/sales-ops/field/types';
import { POOLS, STATUS_LABEL, STATUS_ORDER, shapesOf, statusOf, type Numbers } from './CampaignRules';

export const per = (spend: number, n: number) => (spend > 0 && n > 0 ? money(spend / n) : '–');
export const ratio = (a: number, b: number) => (a > 0 && b > 0 ? (a / b).toFixed(1) : '–');

// Territory outline drawn to scale, with homes as dots. All shapes.
export function Outline({ c, s, size = 40 }: { c: Campaign; s: FieldState; size?: number }) {
  const rings = shapesOf(c).map(x => x.ring);
  const b = bounds(rings.flat());
  if (!b) return <div title="No territory drawn" style={{ width: size, height: size, border: `1px dashed ${FIELD.lineHi}`, flexShrink: 0 }} />;
  const [[w, so], [e, n]] = b;
  const span = Math.max(e - w, (n - so) * 1.2) || 1;
  const pad = 4;
  const x = (lng: number) => pad + ((lng - w) / span) * (size - pad * 2);
  const y = (lat: number) => size - pad - ((lat - so) / span) * (size - pad * 2) * 1.2;
  const homes = s.homes.filter(h => rings.some(r => inRing([h.lng, h.lat], r)));
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden style={{ flexShrink: 0, background: '#11152D' }}>
      {rings.map((ring, i) => (
        <polygon key={i} points={ring.map(([lng, lat]) => `${x(lng)},${y(lat)}`).join(' ')} fill="rgba(250,214,70,0.14)" stroke={FIELD.accent} strokeWidth={1.2} />
      ))}
      {homes.map(h => <circle key={h.id} cx={x(h.lng)} cy={y(h.lat)} r={0.9} fill={FIELD.inkBody} />)}
    </svg>
  );
}

export function Num({ v, label }: { v: string | number; label: string }) {
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ fontFamily: FIELD.fontMono, fontSize: 20, fontWeight: 700, lineHeight: 1.1, fontVariantNumeric: 'tabular-nums' }}>{v}</div>
      <div style={{ fontSize: 11, color: FIELD.inkSubtle, whiteSpace: 'nowrap', marginTop: 2 }}>{label}</div>
    </div>
  );
}

// Lead pipeline as one thin stacked bar; the legend shows on hover (title).
export function PipelineBar({ n, width = '100%' }: { n: Numbers; width?: number | string }) {
  const total = Object.values(n.inv).reduce((a, b) => a + b, 0);
  if (!total) return <div style={{ width, height: 4, background: FIELD.surfaceSub }} />;
  return (
    <div style={{ display: 'flex', width, height: 4, overflow: 'hidden', background: FIELD.surfaceSub }}>
      {POOLS.map(b => n.inv[b.key] > 0 && (
        <div key={b.key} title={`${b.label}: ${n.inv[b.key]}`} style={{ width: `${(n.inv[b.key] / total) * 100}%`, background: b.color }} />
      ))}
    </div>
  );
}

export function PipelineLegend({ n }: { n: Numbers }) {
  return (
    <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
      {POOLS.map(b => (
        <span key={b.key} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, color: n.inv[b.key] ? FIELD.inkBody : FIELD.inkMuted }}>
          <span style={{ width: 7, height: 7, background: b.color, opacity: n.inv[b.key] ? 1 : 0.35 }} /><Mono>{n.inv[b.key]}</Mono> {b.label.toLowerCase()}
        </span>
      ))}
    </div>
  );
}

export function StatusChip({ c }: { c: Campaign }) {
  const st = STATUS_LABEL[statusOf(c)];
  return <FChip variant={st.chip}>{st.label}</FChip>;
}

// Status picker. Changes are written to the change log.
export function StatusPick({ c, compact }: { c: Campaign; compact?: boolean }) {
  const { update } = useField();
  const [me] = useActor();
  const cur = statusOf(c);
  function set(v: CampaignStatus) {
    if (v === cur) return;
    update(s => addAudit(
      { ...s, campaigns: s.campaigns.map(x => (x.id === c.id ? { ...x, status: v, ...(v === 'done' ? { archivedAt: new Date().toISOString() } : {}) } : x)) },
      me, 'campaign.status', c.name || 'Untitled', `${STATUS_LABEL[cur].label} to ${STATUS_LABEL[v].label}`,
    ));
  }
  const color = { setup: FIELD.warn, live: FIELD.good, paused: FIELD.inkSubtle, done: FIELD.inkMuted }[cur];
  return (
    <span onClick={e => e.stopPropagation()} style={{ display: 'inline-flex' }}>
      <Select<CampaignStatus>
        ariaLabel={`Status of ${c.name || 'campaign'}`}
        value={cur}
        onChange={set}
        options={STATUS_ORDER.map(s => ({ id: s, label: STATUS_LABEL[s].label }))}
        style={{ fontSize: compact ? 12 : 13, padding: compact ? '2px 6px' : '5px 8px', borderRadius: 2, color, borderColor: color }}
      />
    </span>
  );
}

const fieldLabel: React.CSSProperties = { fontSize: 11, color: FIELD.inkSubtle, display: 'block', marginBottom: 4, letterSpacing: '0.02em' };

export function Settings({ c, n, patch, showTeam = true }: { c: Campaign; n: Numbers; patch: (p: Partial<Campaign>) => void; showTeam?: boolean }) {
  const team = c.teamIds.map(id => allUsers().find(u => u.id === id)).filter(Boolean);
  const others = allUsers().filter(u => !c.teamIds.includes(u.id) && (u.role === 'closer' || u.role === 'door_setter') && u.status !== 'paused');
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '18px 28px', padding: '16px 0 4px' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <label>
          <span style={fieldLabel}>Name</span>
          <input value={c.name} maxLength={80} onChange={e => patch({ name: e.target.value })} style={{ ...inputStyle, borderRadius: 2, fontSize: 14, padding: '6px 10px', width: '100%' }} />
        </label>
        <div style={{ display: 'flex', gap: 14 }}>
          <label style={{ flex: 1 }}>
            <span style={fieldLabel}>Spend ($)</span>
            <input inputMode="numeric" value={c.spend ? String(c.spend) : ''} placeholder="0" onChange={e => patch({ spend: Number(e.target.value.replace(/[^0-9]/g, '')) || 0 })} style={{ ...inputStyle, borderRadius: 2, fontSize: 14, padding: '6px 10px', width: '100%', fontFamily: FIELD.fontMono }} />
          </label>
          <label style={{ width: 120 }}>
            <span style={fieldLabel}>Visits per hour</span>
            <input inputMode="numeric" value={String(c.hourlyCap)} onChange={e => patch({ hourlyCap: Math.min(50, Number(e.target.value.replace(/[^0-9]/g, '')) || 1) })} style={{ ...inputStyle, borderRadius: 2, fontSize: 14, padding: '6px 10px', width: '100%', fontFamily: FIELD.fontMono }} />
          </label>
        </div>
      </div>
      {showTeam && (
        <div>
          <span style={fieldLabel}>Team ({team.length})</span>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            {team.map(u => (
              <span key={u!.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 2, fontSize: 12, padding: '3px 2px 3px 8px', background: FIELD.surfaceSub, color: FIELD.inkBody }}>
                {u!.name}
                <button type="button" aria-label={`Remove ${u!.name}`} onClick={() => patch({ teamIds: c.teamIds.filter(x => x !== u!.id) })} style={{ background: 'none', border: 'none', color: FIELD.inkMuted, cursor: 'pointer', fontSize: 14, lineHeight: 1, padding: '0 5px' }}>×</button>
              </span>
            ))}
            <Select
              ariaLabel="Add to team"
              value=""
              onChange={v => { if (v) patch({ teamIds: [...c.teamIds, v] }); }}
              options={[{ id: '', label: '+ Add person' }, ...others.map(u => ({ id: u.id, label: u.name }))]}
              style={{ fontSize: 12, padding: '3px 6px', borderRadius: 2 }}
            />
          </div>
        </div>
      )}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <label>
          <span style={fieldLabel}>Notes</span>
          <textarea value={c.notes} maxLength={300} rows={2} placeholder="Who it targets, what to say" onChange={e => patch({ notes: e.target.value })} style={{ ...inputStyle, borderRadius: 2, fontSize: 13, padding: '6px 10px', width: '100%', resize: 'vertical', fontFamily: FIELD.fontSans }} />
        </label>
        <div>
          <span style={fieldLabel}>Leads ({n.leads})</span>
          <PipelineLegend n={n} />
        </div>
      </div>
    </div>
  );
}
