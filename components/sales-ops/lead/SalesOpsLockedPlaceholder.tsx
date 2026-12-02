// SalesOpsLockedPlaceholder -- Big Board skin
import { BIGBOARD } from '../../../lib/sales-ops/reporting-design';

export default function SalesOpsLockedPlaceholder() {
  return (
    <div
      style={{
        minHeight: '60vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '48px 24px',
        fontFamily: BIGBOARD.fontSans,
      }}
    >
      <div
        style={{
          background: BIGBOARD.surface,
          border: `1px solid ${BIGBOARD.lineHi}`,
          borderRadius: BIGBOARD.radiusDrawer,
          boxShadow: BIGBOARD.shadowCard,
          padding: '48px 56px',
          maxWidth: 480,
          textAlign: 'center',
        }}
      >
        <div
          style={{
            fontFamily: BIGBOARD.fontSans,
            fontSize: 11,
            fontWeight: 600,
            letterSpacing: '0.08em',
            textTransform: 'uppercase',
            color: BIGBOARD.inkBody,
            marginBottom: 16,
          }}
        >
          Access Restricted
        </div>
        <h2
          style={{
            margin: '0 0 14px',
            fontFamily: BIGBOARD.fontSans,
            fontSize: 22,
            fontWeight: 700,
            color: BIGBOARD.ink,
          }}
        >
          Sales Ops Only
        </h2>
        <p
          style={{
            margin: 0,
            fontFamily: BIGBOARD.fontSans,
            fontSize: 14,
            lineHeight: 1.6,
            color: BIGBOARD.inkBody,
          }}
        >
          This surface requires the Sales Ops role. Contact an admin if you think you should have access.
        </p>
      </div>
    </div>
  );
}
