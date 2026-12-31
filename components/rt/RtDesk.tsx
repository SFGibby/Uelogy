// RT Management agreements desk (server component, shown only when unlocked).

import { lockRt } from '../../app/rt-management/actions';
import { TEMPLATES, SAMPLE_ENVELOPES, W9_FIELDS, type EnvelopeStatus, type TemplateId } from '../../lib/rt/agreements';
import { RT } from './theme';
import RtPipeline from './RtPipeline';
import type { PipelineSnapshot } from '../../lib/rt/pipeline';

const STATUS: Record<EnvelopeStatus, { label: string; color: string; ink: number }> = {
  draft:    { label: 'Draft, not sent', color: RT.muted, ink: 0 },
  sent:     { label: 'Sent, not opened', color: RT.waiting, ink: 0.25 },
  viewed:   { label: 'Opened, not signed', color: RT.waiting, ink: 0.6 },
  signed:   { label: 'Signed', color: RT.signed, ink: 1 },
  declined: { label: 'Declined', color: RT.declined, ink: 0 },
};

const TEMPLATE_NAME: Record<TemplateId, string> = Object.fromEntries(TEMPLATES.map(t => [t.id, t.name])) as Record<TemplateId, string>;

function fmtDate(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(`${iso}T12:00:00`);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

const H2: React.CSSProperties = { fontFamily: RT.serif, fontSize: 20, fontWeight: 600, margin: '0 0 4px', color: RT.ink };
const LEAD: React.CSSProperties = { fontSize: 14, color: RT.body, margin: '0 0 16px' };
const TH: React.CSSProperties = { textAlign: 'left', fontSize: 12.5, fontWeight: 600, color: RT.body, padding: '8px 12px', borderBottom: `1px solid ${RT.ink}` };
const TD: React.CSSProperties = { fontSize: 14, padding: '12px', borderBottom: `1px solid ${RT.rule}`, color: RT.ink, verticalAlign: 'middle' };

// The signature line fills with pen ink as the envelope moves toward signed.
function SignatureLine({ status }: { status: EnvelopeStatus }) {
  const s = STATUS[status];
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      <div aria-hidden style={{ position: 'relative', width: 72, height: 2, background: RT.rule }}>
        <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${s.ink * 100}%`, background: status === 'signed' ? RT.pen : RT.waiting }} />
      </div>
      <span style={{ fontSize: 13.5, color: s.color, fontWeight: status === 'signed' ? 600 : 500 }}>{s.label}</span>
    </div>
  );
}

export default function RtDesk({ signudocUrl, pipeline }: { signudocUrl: string | null; pipeline: PipelineSnapshot | null }) {
  const connected = !!signudocUrl;
  const envelopes = SAMPLE_ENVELOPES;
  const waiting = envelopes.filter(e => e.status === 'sent' || e.status === 'viewed').length;
  const w9 = TEMPLATES.find(t => t.id === 'w9')!;

  return (
    <main style={{ minHeight: '100vh', background: RT.paper, color: RT.ink, fontFamily: RT.sans }}>
      <div style={{ maxWidth: 1120, margin: '0 auto', padding: '40px 24px 80px' }}>
        <header style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap', paddingBottom: 20, borderBottom: `1px solid ${RT.rule}` }}>
          <div>
            <h1 style={{ fontFamily: RT.serif, fontSize: 34, fontWeight: 600, margin: 0, letterSpacing: '-0.01em' }}>RT Management</h1>
            <p style={{ fontSize: 15, color: RT.body, margin: '4px 0 0' }}>
              Pipeline and agreements. {waiting === 0 ? 'Nothing is waiting on a signature.' : `${waiting} waiting on a signature.`}
            </p>
          </div>
          <form action={lockRt}>
            <button type="submit" style={{ fontSize: 13.5, padding: '7px 14px', background: 'transparent', color: RT.body, border: `1px solid ${RT.rule}`, borderRadius: 4, cursor: 'pointer' }}>
              Lock page
            </button>
          </form>
        </header>

        {pipeline ? <RtPipeline snap={pipeline} /> : (
          <p role="status" style={{ margin: '20px 0 0', fontSize: 14, color: RT.body }}>The pipeline hasn&apos;t loaded. Run scripts/load-rt-pipeline.py on a new Peak pull.</p>
        )}

        {!connected && (
          <p role="status" style={{ margin: '20px 0 0', fontSize: 14, color: RT.waiting, background: '#FBF4E6', border: '1px solid #EFDDB8', borderRadius: 4, padding: '10px 14px' }}>
            SignuDoc isn&apos;t connected yet, so sending is off and the list below is sample data.
          </p>
        )}

        <section style={{ marginTop: 56 }}>
          <h2 style={H2}>Send an agreement</h2>
          <p style={LEAD}>Pick what to send. It opens in SignuDoc, where you add the consultant&apos;s name and email.</p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 14 }}>
            {TEMPLATES.map(t => (
              <article key={t.id} style={{ background: RT.sheet, border: `1px solid ${RT.rule}`, borderRadius: 6, padding: '18px 18px 16px', display: 'flex', flexDirection: 'column' }}>
                <h3 style={{ fontFamily: RT.serif, fontSize: 18, fontWeight: 600, margin: 0 }}>{t.name}</h3>
                <p style={{ fontSize: 13.5, color: RT.body, margin: '6px 0 10px', flex: 1 }}>{t.purpose}</p>
                <p style={{ fontSize: 12.5, color: RT.muted, margin: '0 0 14px' }}>
                  Signed by {t.signers.join(', then ')}. {t.statusNote}
                </p>
                {connected ? (
                  <a
                    href={signudocUrl!}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ textAlign: 'center', fontSize: 14, fontWeight: 600, padding: '9px 12px', background: RT.pen, color: '#fff', borderRadius: 4, textDecoration: 'none' }}
                  >
                    Send {t.name}
                  </a>
                ) : (
                  <button type="button" disabled style={{ fontSize: 14, fontWeight: 600, padding: '9px 12px', background: RT.penSoft, color: RT.pen, border: 'none', borderRadius: 4, cursor: 'not-allowed' }}>
                    Send {t.name}
                  </button>
                )}
              </article>
            ))}
          </div>
        </section>

        <section style={{ marginTop: 44 }}>
          <h2 style={H2}>Sent agreements</h2>
          <p style={LEAD}>Newest first. Status updates come from SignuDoc.</p>
          <div style={{ background: RT.sheet, border: `1px solid ${RT.rule}`, borderRadius: 6, overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 620 }}>
              <thead>
                <tr>
                  <th style={TH}>Consultant</th>
                  <th style={TH}>Agreement</th>
                  <th style={TH}>Status</th>
                  <th style={TH}>Sent</th>
                  <th style={TH}>Last change</th>
                </tr>
              </thead>
              <tbody>
                {[...envelopes].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).map(e => (
                  <tr key={e.id}>
                    <td style={{ ...TD, fontWeight: 500 }}>{e.recipient}</td>
                    <td style={TD}>{TEMPLATE_NAME[e.template]}</td>
                    <td style={TD}><SignatureLine status={e.status} /></td>
                    <td style={{ ...TD, color: RT.body, fontVariantNumeric: 'tabular-nums' }}>{fmtDate(e.sentAt)}</td>
                    <td style={{ ...TD, color: RT.body, fontVariantNumeric: 'tabular-nums' }}>{fmtDate(e.updatedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section style={{ marginTop: 44 }}>
          <h2 style={H2}>W-9 template</h2>
          <p style={LEAD}>
            Every field on the IRS form (Rev. March 2024), who fills it in, and whether it&apos;s required. Tax ID numbers are entered and kept in SignuDoc only. They never touch this site.
          </p>
          <div style={{ background: RT.sheet, border: `1px solid ${RT.rule}`, borderRadius: 6, overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 620 }}>
              <thead>
                <tr>
                  <th style={TH}>Field</th>
                  <th style={TH}>Filled in by</th>
                  <th style={TH}>Required</th>
                  <th style={TH}>Notes</th>
                </tr>
              </thead>
              <tbody>
                {W9_FIELDS.map(f => (
                  <tr key={f.label}>
                    <td style={{ ...TD, fontWeight: 500 }}>{f.label}</td>
                    <td style={{ ...TD, color: RT.body }}>{f.who}</td>
                    <td style={{ ...TD, color: f.required ? RT.ink : RT.muted }}>{f.required ? 'Yes' : 'No'}</td>
                    <td style={{ ...TD, fontSize: 13, color: RT.body, whiteSpace: 'normal' }}>{f.note ?? ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p style={{ fontSize: 12.5, color: RT.muted, margin: '10px 0 0' }}>{w9.statusNote}</p>
        </section>
      </div>
    </main>
  );
}
