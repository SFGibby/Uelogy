'use client';

// Plot / Phones: the contact record for one household. Lists every logged
// call, text, result, agreement and opt-out (state.consent), newest first, and
// lets the caller log that the homeowner agreed after reading them the
// wording. Used in the Dialer lead panel and the web lead drawer.

import { useState } from 'react';
import { FIELD } from '../../../lib/sales-ops/reporting-design';
import { FButton } from './primitives';
import { useField } from './FieldStore';
import { Label, Mono, Muted } from './ui';
import { firstName } from '../../../lib/sales-ops/field/mock-data';
import { dayLabel, timeOf } from '../../../lib/sales-ops/field/labels';
import { CONSENT_LABEL, CONSENT_WORDING, addConsent, consentFor } from '../../../lib/sales-ops/field/phones';

const TONE: Partial<Record<string, string>> = {
  agreed: FIELD.good, agreed_texts: FIELD.good, contact_allowed_again: FIELD.good, opted_out: FIELD.bad,
};

export default function PhonesContactLog({ leadId, phone, me, source, blocked }: {
  leadId: string;
  phone: string;
  me: string;
  source: string;
  blocked?: boolean;
}) {
  const { state, update } = useField();
  const [asking, setAsking] = useState(false);
  const [all, setAll] = useState(false);
  const events = consentFor(state, leadId, phone);
  const agreed = events.some(e => e.kind === 'agreed' || e.kind === 'agreed_texts');
  const shown = all ? events : events.slice(0, 6);

  return (
    <div data-testid="contact-log">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
        <Label>Contact record{agreed ? ' · agreed to contact' : ''}</Label>
        {!blocked && !asking && (
          <FButton small variant="ghost" style={{ borderRadius: 2 }} onClick={() => setAsking(true)}>They agreed</FButton>
        )}
      </div>
      {asking && (
        <div style={{ border: `1px solid ${FIELD.lineHi}`, padding: '10px 12px', marginBottom: 8 }}>
          <div style={{ fontSize: 12, color: FIELD.inkMuted, marginBottom: 4 }}>Read this to them first</div>
          <div style={{ fontSize: 14, marginBottom: 10 }}>&ldquo;{CONSENT_WORDING}&rdquo;</div>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            <FButton small variant="ghost" style={{ borderRadius: 2 }} onClick={() => setAsking(false)}>Back</FButton>
            <FButton small style={{ borderRadius: 2 }} onClick={() => {
              update(s => addConsent(s, { leadId, phone, kind: 'agreed', text: CONSENT_WORDING, source, by: me }));
              setAsking(false);
            }}>They said yes</FButton>
          </div>
        </div>
      )}
      {events.length === 0 ? <Muted>Nothing logged yet</Muted> : shown.map(e => (
        <div key={e.id} style={{ display: 'flex', gap: 8, alignItems: 'baseline', flexWrap: 'wrap', fontSize: 13, padding: '4px 0', borderBottom: `1px solid ${FIELD.line}` }}>
          <Mono style={{ fontSize: 12, color: FIELD.inkSubtle }}>{dayLabel(e.at)} {timeOf(e.at)}</Mono>
          <span style={{ fontWeight: 600, color: TONE[e.kind] ?? FIELD.ink }}>{CONSENT_LABEL[e.kind]}</span>
          <Muted>{firstName(e.by)} · {e.source}</Muted>
          {e.text && e.text !== CONSENT_LABEL[e.kind] && <div style={{ width: '100%', fontSize: 12, color: FIELD.inkBody }}>{e.text}</div>}
        </div>
      ))}
      {events.length > 6 && (
        <button type="button" onClick={() => setAll(a => !a)} style={{ background: 'none', border: 'none', color: FIELD.accent, fontSize: 12, padding: '6px 0', cursor: 'pointer' }}>
          {all ? 'Show fewer' : `Show all ${events.length}`}
        </button>
      )}
    </div>
  );
}
