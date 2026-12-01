// Sales Ops locked placeholder. Shown when the user is auth-gated (sales_ops_auth=1)
// but does not hold the salesops role. No action buttons per spec.

const INK = '#0D1023';
const SURFACE = '#171B38';
const LINE_HI = 'rgba(255,255,255,0.15)';
const TEXT = '#FFFFFF';
const MUTED = '#8B91B5';
const SUN = '#FAD646';
const SANS = 'var(--font-gibson-sans), -apple-system, system-ui, sans-serif';
const DISPLAY = 'var(--font-gibson-display), "Archivo Black", Impact, sans-serif';
const MONO = 'var(--font-gibson-mono), ui-monospace, monospace';

export default function SalesOpsLockedPlaceholder() {
  return (
    <div
      style={{
        minHeight: '60vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '48px 24px',
        fontFamily: SANS,
      }}
    >
      <div
        style={{
          background: SURFACE,
          border: `1px solid ${LINE_HI}`,
          borderRadius: 16,
          padding: '48px 56px',
          maxWidth: 480,
          textAlign: 'center',
        }}
      >
        <div
          style={{
            fontFamily: MONO,
            fontSize: 11,
            letterSpacing: '0.3em',
            textTransform: 'uppercase',
            color: SUN,
            marginBottom: 20,
          }}
        >
          Access Restricted
        </div>
        <h2
          style={{
            margin: '0 0 16px',
            fontFamily: DISPLAY,
            fontSize: 28,
            letterSpacing: '-0.01em',
            textTransform: 'uppercase',
            color: TEXT,
          }}
        >
          Sales Ops Only
        </h2>
        <p
          style={{
            margin: 0,
            fontSize: 15,
            lineHeight: 1.6,
            color: MUTED,
          }}
        >
          This surface requires the Sales Ops role. Contact an admin if you think you should have access.
        </p>
      </div>
    </div>
  );
}
