// Themed locked screen for /ledger. Shown when the site login cookie is missing.
// Replaces the old silent redirect to /.

import Link from 'next/link';

export default function LedgerLocked() {
  return (
    <main
      style={{
        minHeight: '100vh',
        background:
          'radial-gradient(120% 80% at 50% 0%, #060a04 0%, #030602 60%, #000 100%)',
        color: '#6b8e4e',
        fontFamily: 'var(--font-vt323), ui-monospace, monospace',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '48px 16px',
      }}
    >
      <div
        style={{
          maxWidth: 520,
          width: '100%',
          padding: '32px 28px',
          background: '#040802',
          border: '1px solid #2a3a18',
          borderRadius: 6,
          boxShadow: `inset 0 0 22px rgba(0,0,0,0.7), 0 0 40px rgba(107,142,78,0.08)`,
          textAlign: 'center',
        }}
      >
        <div
          style={{
            fontFamily: 'var(--font-press-start), monospace',
            fontSize: 18,
            letterSpacing: '0.16em',
            color: '#8aaa60',
            textShadow: '0 0 6px #6b8e4e, 0 0 18px #6b8e4e88',
          }}
        >
          LEDGER
        </div>
        <div
          style={{
            marginTop: 18,
            fontSize: 22,
            letterSpacing: '0.24em',
            color: '#6b8e4e',
            animation: 'blink 1.2s steps(2) infinite',
          }}
        >
          LOCKED
        </div>
        <div
          style={{
            marginTop: 24,
            fontSize: 15,
            color: '#4a6630',
            lineHeight: 1.5,
            letterSpacing: '0.03em',
          }}
        >
          RT Management · private.
          <br />
          A brass key turns in the leaded-glass door.
        </div>
        <div style={{ marginTop: 28 }}>
          <Link
            href="/"
            style={{
              display: 'inline-block',
              padding: '8px 16px',
              border: '1px solid #6b8e4e55',
              borderRadius: 3,
              color: '#6b8e4e',
              textDecoration: 'none',
              fontSize: 14,
              letterSpacing: '0.14em',
            }}
          >
            &larr; BACK TO ARCADE
          </Link>
        </div>
      </div>
      <style>{`
        @keyframes blink {
          0%, 49% { opacity: 1; }
          50%, 100% { opacity: 0.25; }
        }
      `}</style>
    </main>
  );
}
