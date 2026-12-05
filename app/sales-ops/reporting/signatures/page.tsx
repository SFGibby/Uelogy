// /sales-ops/reporting/signatures
// Signature envelope tracker. Phase 1: reads mock data from fake-signatures-data.
// Phase 2: swap to a fetch from the deployed SignuDoc instance's envelope API
// (self-hosted Vercel + Neon).

import SignatureTable from '../../../../components/sales-ops/signatures/SignatureTable';
import { MOCK_SIGNATURES } from '../../../../lib/sales-ops/fake-signatures-data';
import { BIGBOARD } from '../../../../lib/sales-ops/reporting-design';

export const dynamic = 'force-dynamic';

export default function SignaturesPage() {
  const envelopes = MOCK_SIGNATURES;

  // Quick KPI roll-up for the header: counts per status so the tracker
  // reads at a glance ("you have 1 declined, 2 out awaiting signature").
  const by = envelopes.reduce((acc, e) => {
    acc[e.status] = (acc[e.status] ?? 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  const kpiRow: Array<{ label: string; value: number; color: string }> = [
    { label: 'Draft',     value: by.draft     ?? 0, color: BIGBOARD.inkSubtle },
    { label: 'Out',       value: (by.sent ?? 0) + (by.viewed ?? 0), color: BIGBOARD.accent },
    { label: 'Signed',    value: (by.signed ?? 0) + (by.completed ?? 0), color: BIGBOARD.good },
    { label: 'Declined',  value: by.declined ?? 0, color: BIGBOARD.bad },
    { label: 'Voided',    value: by.voided   ?? 0, color: BIGBOARD.inkMuted },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20, padding: '24px 32px' }}>
      <div>
        <div style={{ fontFamily: BIGBOARD.fontSans, fontSize: 15, fontWeight: 700, letterSpacing: '0.04em', textTransform: 'uppercase', color: BIGBOARD.ink }}>
          Signatures
        </div>
        <div style={{ fontFamily: BIGBOARD.fontSans, fontSize: 12, color: BIGBOARD.inkSubtle, marginTop: 4 }}>
          Envelopes sent via SignuDoc. Phase 1: mock data so Samuel can preview the surface while the self-hosted deploy comes up.
        </div>
      </div>

      {/* KPI strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 10 }}>
        {kpiRow.map(k => (
          <div
            key={k.label}
            style={{
              background: BIGBOARD.surface,
              border: `1px solid ${BIGBOARD.line}`,
              borderRadius: BIGBOARD.radiusCard,
              padding: '10px 14px',
            }}
          >
            <div style={{ fontFamily: BIGBOARD.fontMono, fontSize: 10, letterSpacing: '0.14em', textTransform: 'uppercase', color: BIGBOARD.inkSubtle }}>
              {k.label}
            </div>
            <div style={{ fontFamily: BIGBOARD.fontMono, fontSize: 22, fontWeight: 700, color: k.color, marginTop: 4 }}>
              {k.value}
            </div>
          </div>
        ))}
      </div>

      <SignatureTable envelopes={envelopes} />
    </div>
  );
}
