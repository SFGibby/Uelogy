'use client';

// Plot / Admin / Visit survey. The list of questions closers answer in the
// in-home report: add, edit, reorder, remove. Visits render the list; this
// screen only edits it. Edits are kept in a draft until Save so typing does
// not write a row per keystroke.

import { useState } from 'react';
import { FIELD } from '../../../lib/sales-ops/reporting-design';
import { FButton, FCard, FChip } from './primitives';
import { Empty, Hint, Label, Muted, SectionHeader, Select, inputStyle, Toast, useToast } from './ui';
import { newId, useField } from './FieldStore';
import { useActor } from './Actor';
import { addAudit } from '../../../lib/sales-ops/field/audit';
import type { SurveyQuestion } from '../../../lib/sales-ops/field/types';

const KIND_LABEL: Record<SurveyQuestion['kind'], string> = { text: 'Written answer', choice: 'Pick one', number: 'Number', yesno: 'Yes or no' };

export default function AdminSurvey() {
  const { state, update } = useField();
  const [me] = useActor();
  const [toast, say] = useToast();
  const [draft, setDraft] = useState<SurveyQuestion[] | null>(null);
  const list = draft ?? state.survey;
  const dirty = draft !== null;

  const edit = (fn: (l: SurveyQuestion[]) => SurveyQuestion[]) => setDraft(fn(list));
  const patch = (id: string, p: Partial<SurveyQuestion>) => edit(l => l.map(q => q.id === id ? { ...q, ...p } : q));
  const move = (i: number, d: number) => edit(l => {
    const j = i + d;
    if (j < 0 || j >= l.length) return l;
    const n = l.slice(); [n[i], n[j]] = [n[j], n[i]];
    return n;
  });

  const problems = list.filter(q => !q.label.trim() || (q.kind === 'choice' && (q.options ?? []).filter(o => o.trim()).length < 2));

  function save() {
    if (!draft || problems.length) return;
    const clean = draft.map(q => {
      const base: SurveyQuestion = { id: q.id, label: q.label.trim(), kind: q.kind, required: q.required };
      return q.kind === 'choice' ? { ...base, options: (q.options ?? []).map(o => o.trim()).filter(Boolean) } : base;
    });
    const before = state.survey;
    const added = clean.filter(q => !before.some(b => b.id === q.id)).length;
    const removed = before.filter(b => !clean.some(q => q.id === b.id)).length;
    update(s => addAudit({ ...s, survey: clean }, me, 'survey.update', 'Visit survey', `${clean.length} questions. ${added} added, ${removed} removed.`));
    setDraft(null);
    say('Survey saved');
  }

  return (
    <div>
      <SectionHeader
        label="Visit survey"
        sub={<>{list.length} questions<Hint>Closers answer these in the report after each visit. Changes apply to reports filed from now on.</Hint></>}
        right={<div style={{ display: 'flex', gap: 8 }}>
          {dirty && <FButton small variant="ghost" onClick={() => setDraft(null)}>Discard</FButton>}
          <FButton small variant="ghost" onClick={() => edit(l => [...l, { id: newId('q'), label: '', kind: 'text', required: false }])}>Add question</FButton>
          <FButton small disabled={!dirty || problems.length > 0} onClick={save}>Save</FButton>
        </div>}
      />
      {list.length === 0 && <Empty>No questions. Closers will only see the standard report.</Empty>}
      <div style={{ display: 'grid', gap: 10 }}>
        {list.map((q, i) => (
          <FCard key={q.id} title={<span style={{ display: 'flex', gap: 8, alignItems: 'center' }}><span style={{ color: FIELD.inkMuted, fontFamily: FIELD.fontMono }}>{i + 1}</span>{q.required && <FChip variant="warn">Required</FChip>}</span>}
            titleRight={<span style={{ display: 'flex', gap: 6 }}>
              <FButton small variant="ghost" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}>Up</FButton>
              <FButton small variant="ghost" aria-label="Move down" disabled={i === list.length - 1} onClick={() => move(i, 1)}>Down</FButton>
              <FButton small variant="destructive" onClick={() => edit(l => l.filter(x => x.id !== q.id))}>Remove</FButton>
            </span>}>
            <div style={{ display: 'grid', gap: 10 }}>
              <div><Label>Question</Label><input aria-label="Question" value={q.label} maxLength={160} onChange={e => patch(q.id, { label: e.target.value })} style={inputStyle} /></div>
              <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
                <Select ariaLabel="Answer type" value={q.kind} onChange={k => patch(q.id, { kind: k, options: k === 'choice' ? (q.options?.length ? q.options : ['', '']) : undefined })} options={(Object.keys(KIND_LABEL) as SurveyQuestion['kind'][]).map(k => ({ id: k, label: KIND_LABEL[k] }))} />
                <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 14, color: FIELD.inkBody }}>
                  <input type="checkbox" checked={q.required} onChange={e => patch(q.id, { required: e.target.checked })} /> Must answer
                </label>
              </div>
              {q.kind === 'choice' && (
                <div>
                  <Label>Choices</Label>
                  <div style={{ display: 'grid', gap: 6 }}>
                    {(q.options ?? []).map((o, j) => (
                      <div key={j} style={{ display: 'flex', gap: 6 }}>
                        <input aria-label={`Choice ${j + 1}`} value={o} maxLength={60} onChange={e => patch(q.id, { options: (q.options ?? []).map((x, k) => k === j ? e.target.value : x) })} style={{ ...inputStyle, flex: 1 }} />
                        <FButton small variant="ghost" aria-label="Remove choice" onClick={() => patch(q.id, { options: (q.options ?? []).filter((_, k) => k !== j) })}>Remove</FButton>
                      </div>
                    ))}
                  </div>
                  <FButton small variant="ghost" style={{ marginTop: 6 }} onClick={() => patch(q.id, { options: [...(q.options ?? []), ''] })}>Add choice</FButton>
                </div>
              )}
            </div>
          </FCard>
        ))}
      </div>
      {dirty && problems.length > 0 && <div style={{ marginTop: 10 }}><Muted style={{ color: FIELD.warn }}>Every question needs wording, and pick-one questions need at least two choices.</Muted></div>}
      <Toast text={toast} />
    </div>
  );
}
