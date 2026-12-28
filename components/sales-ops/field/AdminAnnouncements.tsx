'use client';

// Plot / Admin / Announcements. Post a message to everyone or to one role
// with an end date, end it early, and see who has seen it. The newest live
// one for a person's role shows as a banner at the top of Plot
// (AdminBanner.tsx); dismissing it adds them to seenBy.

import { useState } from 'react';
import { FIELD } from '../../../lib/sales-ops/reporting-design';
import { FButton, FCard, FChip } from './primitives';
import { Empty, Hint, Label, ListRow, Muted, SectionHeader, Select, inputStyle, Toast, useToast } from './ui';
import { newId, useField } from './FieldStore';
import { useActor } from './Actor';
import { addAudit } from '../../../lib/sales-ops/field/audit';
import { ROLE_LABEL, dayLabel } from '../../../lib/sales-ops/field/labels';
import { addDays, dayKey, nameOf } from '../../../lib/sales-ops/field/mock-data';
import type { Announcement, FieldRole } from '../../../lib/sales-ops/field/types';

export function isLive(a: Announcement, now: number): boolean {
  return !a.endsAt || new Date(a.endsAt).getTime() > now;
}

export default function AdminAnnouncements() {
  const { state, update, now, today } = useField();
  const [me] = useActor();
  const [toast, say] = useToast();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [audience, setAudience] = useState<'everyone' | FieldRole>('everyone');
  const [ends, setEnds] = useState(dayKey(addDays(today, 7)));
  const [openId, setOpenId] = useState<string | null>(null);

  const list = [...state.announcements].sort((a, b) => b.at.localeCompare(a.at));
  const audienceLabel = (a: Announcement['audience']) => a === 'everyone' ? 'Everyone' : `${ROLE_LABEL[a]}s`;
  const reach = (a: Announcement) => state.users.filter(u => u.status !== 'paused' && (a.audience === 'everyone' || u.role === a.audience));

  function post() {
    if (!title.trim() || !body.trim()) return;
    const end = ends ? new Date(`${ends}T23:59:00`).toISOString() : null;
    const a: Announcement = { id: newId('an'), title: title.trim(), body: body.trim(), audience, by: me, at: new Date().toISOString(), endsAt: end, seenBy: [] };
    update(s => addAudit({ ...s, announcements: [...s.announcements, a] }, me, 'announce.post', a.title, `To ${audienceLabel(audience).toLowerCase()}${ends ? `, until ${dayLabel(end!)}` : ''}.`));
    setTitle(''); setBody('');
    say('Posted');
  }

  function endNow(a: Announcement) {
    update(s => addAudit({ ...s, announcements: s.announcements.map(x => x.id === a.id ? { ...x, endsAt: new Date().toISOString() } : x) }, me, 'announce.end', a.title, 'Ended early.'));
    say('Ended');
  }

  return (
    <div>
      <SectionHeader label="Announcements" sub={<>{list.filter(a => isLive(a, now)).length} live<Hint>A live announcement shows as a banner at the top of Plot for the people it is meant for, until they close it.</Hint></>} />
      <FCard title="New announcement">
        <div style={{ display: 'grid', gap: 10 }}>
          <div><Label>Title</Label><input aria-label="Title" value={title} maxLength={80} onChange={e => setTitle(e.target.value)} style={inputStyle} /></div>
          <div><Label>Message</Label><textarea aria-label="Message" value={body} maxLength={600} rows={3} onChange={e => setBody(e.target.value)} style={{ ...inputStyle, resize: 'vertical' }} /></div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
            <div><Label>Who sees it</Label><Select ariaLabel="Who sees it" value={audience} onChange={setAudience} options={[{ id: 'everyone' as const, label: 'Everyone' }, ...(Object.keys(ROLE_LABEL) as FieldRole[]).map(r => ({ id: r, label: `${ROLE_LABEL[r]}s` }))]} /></div>
            <div><Label optional>Ends on</Label><input type="date" aria-label="Ends on" value={ends} min={dayKey(today)} onChange={e => setEnds(e.target.value)} style={{ ...inputStyle, width: 170, padding: '7px 10px', fontSize: 14 }} /></div>
            <FButton onClick={post} disabled={!title.trim() || !body.trim()} style={{ marginLeft: 'auto' }}>Post</FButton>
          </div>
        </div>
      </FCard>

      <div style={{ marginTop: 18 }}>
        {list.length === 0 ? <Empty>Nothing posted yet.</Empty> : (
          <FCard noPad>
            {list.map(a => {
              const live = isLive(a, now);
              const people = reach(a);
              const seen = people.filter(u => a.seenBy.includes(u.id));
              const open = openId === a.id;
              return (
                <ListRow key={a.id}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', alignItems: 'flex-start' }}>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                        <span style={{ fontSize: 15, fontWeight: 600 }}>{a.title}</span>
                        <FChip variant={live ? 'good' : 'mute'}>{live ? 'Live' : 'Ended'}</FChip>
                        <FChip variant="acc">{audienceLabel(a.audience)}</FChip>
                      </div>
                      <div style={{ fontSize: 13, color: FIELD.inkBody, margin: '4px 0' }}>{a.body}</div>
                      <Muted>{nameOf(a.by)} · {dayLabel(a.at)}{a.endsAt ? ` · ${live ? 'ends' : 'ended'} ${dayLabel(a.endsAt)}` : ''}</Muted>
                    </div>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      <FButton small variant="ghost" onClick={() => setOpenId(open ? null : a.id)}>Seen by {seen.length} of {people.length}</FButton>
                      {live && <FButton small variant="destructive" onClick={() => endNow(a)}>End now</FButton>}
                    </div>
                  </div>
                  {open && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                      {people.map(u => <FChip key={u.id} variant={a.seenBy.includes(u.id) ? 'good' : 'mute'}>{u.name}{a.seenBy.includes(u.id) ? '' : ', not yet'}</FChip>)}
                    </div>
                  )}
                </ListRow>
              );
            })}
          </FCard>
        )}
      </div>
      <Toast text={toast} />
    </div>
  );
}
