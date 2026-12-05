'use client';

// SignatureTable -- Big Board skin
// One row per envelope. Columns: Document, Recipient(s), Status, Sent, Last update, Link.
// Row click opens the SignuDoc envelope in a new tab.

import { useState } from 'react';
import type { SignatureEnvelope, SignatureStatus } from '../../../lib/sales-ops/fake-signatures-data';
import { BIGBOARD } from '../../../lib/sales-ops/reporting-design';
import { BBCard, BBChip } from '../reporting/primitives';
import type { BigBoardChipVariant } from '../../../lib/sales-ops/reporting-design';

const STATUS_CHIP: Record<SignatureStatus, BigBoardChipVariant> = {
  draft:     'mute',
  sent:      'acc',
  viewed:    'warn',
  signed:    'good',
  declined:  'bad',
  voided:    'mute',
  completed: 'good',
};

const STATUS_LABEL: Record<SignatureStatus, string> = {
  draft:     'DRAFT',
  sent:      'SENT',
  viewed:    'VIEWED',
  signed:    'SIGNED',
  declined:  'DECLINED',
  voided:    'VOIDED',
  completed: 'COMPLETED',
};

function fmt(ts: string | null): string {
  if (!ts) return '--';
  const d = new Date(ts);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) +
    ' ' + d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

interface Props {
  envelopes: SignatureEnvelope[];
}

export default function SignatureTable({ envelopes }: Props) {
  const [sort, setSort] = useState<{ key: 'updatedAt' | 'sentAt' | 'status' | 'docName'; dir: 'asc' | 'desc' }>({
    key: 'updatedAt',
    dir: 'desc',
  });

  const sorted = [...envelopes].sort((a, b) => {
    const av = sort.key === 'status' || sort.key === 'docName' ? String(a[sort.key]) : (a[sort.key] ?? '');
    const bv = sort.key === 'status' || sort.key === 'docName' ? String(b[sort.key]) : (b[sort.key] ?? '');
    const cmp = av < bv ? -1 : av > bv ? 1 : 0;
    return sort.dir === 'asc' ? cmp : -cmp;
  });

  function toggleSort(k: typeof sort.key) {
    setSort(prev => prev.key === k ? { key: k, dir: prev.dir === 'asc' ? 'desc' : 'asc' } : { key: k, dir: 'desc' });
  }

  function sortArrow(k: typeof sort.key): string {
    if (sort.key !== k) return '';
    return sort.dir === 'asc' ? ' \u2191' : ' \u2193';
  }

  if (envelopes.length === 0) {
    return (
      <BBCard>
        <div style={{ textAlign: 'center', padding: '32px 0' }}>
          <div style={{ fontFamily: BIGBOARD.fontSans, fontSize: 15, fontWeight: 600, color: BIGBOARD.inkBody, marginBottom: 8 }}>
            No signature envelopes yet
          </div>
          <div style={{ fontFamily: BIGBOARD.fontSans, fontSize: 13, color: BIGBOARD.inkBody }}>
            Send a doc through SignuDoc and it'll show up here.
          </div>
        </div>
      </BBCard>
    );
  }

  const thBase: React.CSSProperties = {
    textAlign: 'left',
    padding: '7px 12px',
    borderBottom: `1px solid ${BIGBOARD.line}`,
    fontFamily: BIGBOARD.fontSans,
    fontSize: 12,
    fontWeight: 600,
    color: BIGBOARD.inkBody,
    textTransform: 'uppercase',
    letterSpacing: '0.04em',
    cursor: 'pointer',
    userSelect: 'none',
  };
  const tdBase: React.CSSProperties = {
    padding: '8px 12px',
    borderBottom: `1px solid ${BIGBOARD.line}`,
    color: BIGBOARD.ink,
    fontFamily: BIGBOARD.fontSans,
    fontSize: 13,
  };

  return (
    <BBCard noPad>
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead>
          <tr style={{ background: BIGBOARD.surfaceSub }}>
            <th style={thBase} onClick={() => toggleSort('docName')}>Document{sortArrow('docName')}</th>
            <th style={thBase}>Recipient(s)</th>
            <th style={thBase} onClick={() => toggleSort('status')}>Status{sortArrow('status')}</th>
            <th style={thBase} onClick={() => toggleSort('sentAt')}>Sent{sortArrow('sentAt')}</th>
            <th style={thBase} onClick={() => toggleSort('updatedAt')}>Last update{sortArrow('updatedAt')}</th>
            <th style={{ ...thBase, textAlign: 'right', cursor: 'default' }} aria-label="Link" />
          </tr>
        </thead>
        <tbody>
          {sorted.map(env => {
            const topRecipient = env.recipients[0];
            const extraRecipients = env.recipients.length - 1;
            return (
              <tr
                key={env.id}
                onClick={() => window.open(env.link, '_blank', 'noopener,noreferrer')}
                style={{ cursor: 'pointer' }}
              >
                <td style={{ ...tdBase, fontWeight: 500 }}>
                  {env.docName}
                  {env.notes && (
                    <div style={{ fontFamily: BIGBOARD.fontMono, fontSize: 10, color: BIGBOARD.inkSubtle, marginTop: 2, letterSpacing: '0.02em' }}>
                      {env.notes}
                    </div>
                  )}
                </td>
                <td style={{ ...tdBase, color: BIGBOARD.inkBody }}>
                  {topRecipient?.name ?? '--'}
                  {extraRecipients > 0 && (
                    <span style={{ fontFamily: BIGBOARD.fontMono, fontSize: 11, color: BIGBOARD.inkSubtle, marginLeft: 6 }}>
                      +{extraRecipients}
                    </span>
                  )}
                </td>
                <td style={tdBase}>
                  <BBChip variant={STATUS_CHIP[env.status]}>{STATUS_LABEL[env.status]}</BBChip>
                </td>
                <td style={{ ...tdBase, fontFamily: BIGBOARD.fontMono, fontSize: 12, color: BIGBOARD.inkBody, whiteSpace: 'nowrap' }}>
                  {fmt(env.sentAt)}
                </td>
                <td style={{ ...tdBase, fontFamily: BIGBOARD.fontMono, fontSize: 12, color: BIGBOARD.inkBody, whiteSpace: 'nowrap' }}>
                  {fmt(env.updatedAt)}
                </td>
                <td style={{ ...tdBase, textAlign: 'right' }}>
                  <a
                    href={env.link}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={e => e.stopPropagation()}
                    style={{
                      fontFamily: BIGBOARD.fontMono,
                      fontSize: 11,
                      color: BIGBOARD.accent,
                      textDecoration: 'none',
                      letterSpacing: '0.04em',
                      textTransform: 'uppercase',
                    }}
                  >
                    Open \u2197
                  </a>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </BBCard>
  );
}
