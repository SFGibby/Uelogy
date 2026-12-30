'use client';

// Plot / Dialer: do-not-contact review.
// Callers ask; a call desk lead or owner decides. Shows requests waiting for
// review (stop contact, or allow contact again), every blocked household with
// a way to ask for a lift, and the last few decisions. The reviewer is whoever
// is picked as "You are" at the top of Plot. Approving a lift is logged as
// high risk (lib/sales-ops/field/phones.ts).

import { useState } from 'react';
import { FIELD } from '../../../lib/sales-ops/reporting-design';
import { FButton, FChip } from './primitives';
import { useField } from './FieldStore';
import { useActor } from './Actor';
import { Hint, Mono, Muted, inputStyle } from './ui';
import { firstName, nameOf, userById } from '../../../lib/sales-ops/field/mock-data';
import { dayLabel, timeOf } from '../../../lib/sales-ops/field/labels';
import { canReviewDnc, pendingDnc, requestLift, reviewDnc } from '../../../lib/sales-ops/field/phones';
import type { DncRequest } from '../../../lib/sales-ops/field/types';

const rowStyle: React.CSSProperties = { padding: '10px 0', borderBottom: `1px solid ${FIELD.line}` };
const KIND: Record<DncRequest['kind'], string> = { add: 'Stop contact', lift: 'Allow contact again' };

export default function PhonesDncReview({ caller }: { caller: string }) {
  const { state, update } = useField();
  const [actor] = useActor();
  const reviewer = userById(actor);
  const canReview = canReviewDnc(reviewer);
  const [liftFor, setLiftFor] = useState<string | null>(null);
  const [why, setWhy] = useState('');
  const [showAll, setShowAll] = useState(false);

  const leadName = (r: DncRequest) => state.leads.find(l => l.id === r.leadId)?.name ?? r.phone;
  const pending = state.dncRequests.filter(r => r.state === 'pending').sort((a, b) => a.at.localeCompare(b.at));
  const decided = state.dncRequests.filter(r => r.state !== 'pending').sort((a, b) => (b.reviewedAt ?? b.at).localeCompare(a.reviewedAt ?? a.at)).slice(0, 5);
  const blocked = state.leads.filter(l => l.dnc);
  const blockedShown = showAll ? blocked : blocked.slice(0, 8);

  function decide(r: DncRequest, approve: boolean) {
    if (!canReview) return;
    if (approve && r.kind === 'lift' && !window.confirm(`Allow contact with ${leadName(r)} again? This is logged as a high-risk change. Only approve if they asked to hear from us.`)) return;
    update(s => reviewDnc(s, actor, r.id, approve));
  }

  return (
    <section data-testid="dnc-review" style={{ borderTop: `2px solid ${pending.length ? FIELD.warn : FIELD.lineHi}`, paddingTop: 10 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
        <div style={{ fontFamily: FIELD.fontMono, fontSize: 11, letterSpacing: '0.18em', textTransform: 'uppercase', color: FIELD.inkBody }}>
          Do not contact
          <Hint>A caller&apos;s request takes the household off every list right away. A call desk lead or owner then approves or declines it. Allowing contact again also needs approval.</Hint>
        </div>
        <Mono style={{ fontSize: 13 }}>{blocked.length} blocked · {pending.length} to review</Mono>
      </div>

      <div style={{ fontSize: 12, color: FIELD.inkSubtle, marginBottom: 4 }}>
        {canReview ? `Reviewing as ${reviewer?.name}` : 'Only a call desk lead or owner can decide. Pick your name at the top of Plot.'}
      </div>

      {pending.length === 0 ? <div style={{ ...rowStyle, fontSize: 13, color: FIELD.inkSubtle }}>Nothing waiting</div> : pending.map(r => (
        <div key={r.id} data-testid="dnc-request" style={{ ...rowStyle, borderLeft: `3px solid ${r.kind === 'lift' ? FIELD.accent : FIELD.warn}`, paddingLeft: 8 }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'baseline', flexWrap: 'wrap' }}>
            <span style={{ fontSize: 14, fontWeight: 600 }}>{leadName(r)}</span>
            <FChip variant={r.kind === 'lift' ? 'acc' : 'warn'}>{KIND[r.kind]}</FChip>
          </div>
          <Muted>{r.reason || 'No reason given'} · {firstName(r.by)}, {dayLabel(r.at)} {timeOf(r.at)}</Muted>
          {canReview && (
            <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
              <FButton small variant={r.kind === 'lift' ? 'destructive' : 'primary'} style={{ borderRadius: 2 }} onClick={() => decide(r, true)}>Approve</FButton>
              <FButton small variant="ghost" style={{ borderRadius: 2 }} onClick={() => decide(r, false)}>Decline</FButton>
            </div>
          )}
        </div>
      ))}

      {blocked.length > 0 && <div style={{ fontSize: 12, color: FIELD.inkMuted, margin: '14px 0 2px' }}>Blocked</div>}
      {blockedShown.map(l => {
        const lift = pendingDnc(state, l.id, 'lift');
        return (
          <div key={l.id} style={{ ...rowStyle }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 14 }}>{l.name}</div>
                <Muted>{l.dnc?.reason ?? 'No reason given'} · {nameOf(l.dnc?.by)}</Muted>
              </div>
              {lift ? <FChip variant="mute">Lift asked</FChip> : liftFor !== l.id && (
                <FButton small variant="ghost" style={{ borderRadius: 2 }} onClick={() => { setLiftFor(l.id); setWhy(''); }}>Ask to lift</FButton>
              )}
            </div>
            {liftFor === l.id && !lift && (
              <div style={{ display: 'flex', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
                <input
                  aria-label="Why allow contact again"
                  value={why}
                  onChange={e => setWhy(e.target.value)}
                  maxLength={300}
                  placeholder="They called us and asked for a follow-up"
                  style={{ ...inputStyle, borderRadius: 2, fontSize: 14, flex: '1 1 200px' }}
                />
                <FButton small style={{ borderRadius: 2 }} disabled={!why.trim()} onClick={() => {
                  update(s => requestLift(s, caller || actor, l, why));
                  setLiftFor(null);
                }}>Send</FButton>
                <FButton small variant="ghost" style={{ borderRadius: 2 }} onClick={() => setLiftFor(null)}>Back</FButton>
              </div>
            )}
          </div>
        );
      })}
      {blocked.length > 8 && (
        <button type="button" onClick={() => setShowAll(a => !a)} style={{ background: 'none', border: 'none', color: FIELD.accent, fontSize: 12, padding: '6px 0', cursor: 'pointer' }}>
          {showAll ? 'Show fewer' : `Show all ${blocked.length}`}
        </button>
      )}

      {decided.length > 0 && (
        <>
          <div style={{ fontSize: 12, color: FIELD.inkMuted, margin: '14px 0 2px' }}>Recent decisions</div>
          {decided.map(r => (
            <div key={r.id} style={{ ...rowStyle, fontSize: 13 }}>
              <span style={{ fontWeight: 600 }}>{leadName(r)}</span>{' '}
              <Muted>{KIND[r.kind]} {r.state === 'approved' ? 'approved' : 'declined'} by {firstName(r.reviewedBy)}{r.reviewedAt ? `, ${dayLabel(r.reviewedAt)}` : ''}</Muted>
            </div>
          ))}
        </>
      )}
    </section>
  );
}
