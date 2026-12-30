'use client';

// Plot / Admin / Goals. Weekly company goals and optional per-person goals for
// doors, dials, sets, sits, signed and kW. Edited as a draft and saved once.
// Progress shown here uses the same math as Today and the wallboard.

import { useState } from 'react';
import { FIELD } from '../../../lib/sales-ops/reporting-design';
import { FButton, FCard } from './primitives';
import { Empty, Hint, Label, Muted, Mono, SectionHeader, Select, inputStyle, Toast, useToast } from './ui';
import { useField } from './FieldStore';
import { useActor } from './Actor';
import { addAudit } from '../../../lib/sales-ops/field/audit';
import { ROLE_LABEL } from '../../../lib/sales-ops/field/labels';
import type { Goals } from '../../../lib/sales-ops/field/types';
import { GOAL_KEYS, GOAL_LABEL, fmtGoal, rangeBounds, totalsByRep, type GoalKey } from './AdminShared';
import AdminGoalProgress from './AdminGoalProgress';
import { useIsPlotNarrow } from '../useBreakpoint';

type GoalSet = Partial<Record<GoalKey, number>>;

function clean(g: GoalSet): GoalSet {
  const out: GoalSet = {};
  for (const k of GOAL_KEYS) if ((g[k] ?? 0) > 0) out[k] = g[k];
  return out;
}

export default function AdminGoals() {
  const { state, update, stats, today } = useField();
  const [me] = useActor();
  const [toast, say] = useToast();
  const narrow = useIsPlotNarrow();
  const [draft, setDraft] = useState<Goals | null>(null);
  const [pick, setPick] = useState('');
  const g = draft ?? state.goals;
  const [from, to] = rangeBounds('week', today);
  const week = totalsByRep(stats, from, to);

  const setCompany = (k: GoalKey, v: string) => setDraft({ ...g, company: { ...g.company, [k]: v === '' ? undefined : Number(v) } });
  const setRep = (id: string, k: GoalKey, v: string) => setDraft({ ...g, perRep: { ...g.perRep, [id]: { ...g.perRep[id], [k]: v === '' ? undefined : Number(v) } } });
  const dropRep = (id: string) => { const perRep = { ...g.perRep }; delete perRep[id]; setDraft({ ...g, perRep }); };

  function save() {
    if (!draft) return;
    const perRep: Goals['perRep'] = {};
    for (const [id, set] of Object.entries(draft.perRep)) { const c = clean(set); if (Object.keys(c).length) perRep[id] = c; }
    const next: Goals = { company: clean(draft.company), perRep };
    const summary = GOAL_KEYS.filter(k => next.company[k]).map(k => `${GOAL_LABEL[k]} ${next.company[k]}`).join(', ') || 'none';
    update(s => addAudit({ ...s, goals: next }, me, 'goals.update', 'Weekly goals', `Company: ${summary}. ${Object.keys(perRep).length} people with their own goals.`));
    setDraft(null);
    say('Goals saved');
  }

  const num = (v: number | undefined, on: (v: string) => void, label: string) => (
    <input aria-label={label} value={v ?? ''} inputMode="numeric" placeholder="None" onChange={e => on(e.target.value.replace(/[^0-9.]/g, ''))} style={{ ...inputStyle, fontFamily: FIELD.fontMono, padding: '7px 9px' }} />
  );
  const cols = narrow ? 'repeat(3, minmax(0, 1fr))' : 'repeat(6, minmax(0, 1fr))';
  const withGoals = Object.keys(g.perRep);
  const candidates = state.users.filter(u => !withGoals.includes(u.id) && u.status !== 'paused');

  return (
    <div>
      <SectionHeader
        label="Goals"
        sub={<>Per week, Sunday to Saturday<Hint>Leave a box empty for no goal. The company goals show on Today and the office wallboard.</Hint></>}
        right={<div style={{ display: 'flex', gap: 8 }}>
          {draft && <FButton small variant="ghost" onClick={() => setDraft(null)}>Discard</FButton>}
          <FButton small disabled={!draft} onClick={save}>Save</FButton>
        </div>}
      />
      <FCard title="Company, each week">
        <div style={{ display: 'grid', gridTemplateColumns: cols, gap: 10 }}>
          {GOAL_KEYS.map(k => <div key={k}><Label>{GOAL_LABEL[k]}</Label>{num(g.company[k], v => setCompany(k, v), `Company ${GOAL_LABEL[k]}`)}</div>)}
        </div>
      </FCard>
      <div style={{ marginTop: 14 }}><AdminGoalProgress /></div>

      <div style={{ marginTop: 26 }}>
        <SectionHeader label="Personal goals" sub="Optional, for anyone who should aim higher or lower than the rest"
          right={<div style={{ display: 'flex', gap: 8 }}>
            <Select ariaLabel="Person" value={pick} onChange={setPick} options={[{ id: '', label: 'Pick a person' }, ...candidates.map(u => ({ id: u.id, label: u.name }))]} />
            <FButton small variant="ghost" disabled={!pick} onClick={() => { setDraft({ ...g, perRep: { ...g.perRep, [pick]: {} } }); setPick(''); }}>Add</FButton>
          </div>}
        />
        {withGoals.length === 0 ? <Empty>Nobody has a personal goal.</Empty> : (
          <div style={{ display: 'grid', gap: 10 }}>
            {withGoals.map(id => {
              const u = state.users.find(x => x.id === id);
              const t = week.get(id);
              return (
                <FCard key={id} title={u?.name ?? 'Removed person'} titleRight={<span style={{ display: 'flex', gap: 8, alignItems: 'center' }}>{u && <Muted>{ROLE_LABEL[u.role]}</Muted>}<FButton small variant="destructive" onClick={() => dropRep(id)}>Remove</FButton></span>}>
                  <div style={{ display: 'grid', gridTemplateColumns: cols, gap: 10 }}>
                    {GOAL_KEYS.map(k => (
                      <div key={k}>
                        <Label>{GOAL_LABEL[k]}</Label>
                        {num(g.perRep[id]?.[k], v => setRep(id, k, v), `${u?.name ?? ''} ${GOAL_LABEL[k]}`)}
                        {(g.perRep[id]?.[k] ?? 0) > 0 && <div style={{ fontSize: 12, color: FIELD.inkSubtle, marginTop: 4 }}><Mono>{fmtGoal(k, t?.[k] ?? 0)}</Mono> so far</div>}
                      </div>
                    ))}
                  </div>
                </FCard>
              );
            })}
          </div>
        )}
      </div>
      <Toast text={toast} />
    </div>
  );
}
