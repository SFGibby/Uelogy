// Stub "coming soon" screen for FIELD cabinet. Mirrors /hustle style.

import Link from 'next/link';

export const metadata = {
  title: 'FIELD · Coming Soon',
};

export default function FieldPage() {
  return (
    <main
      style={{
        minHeight: '100vh',
        background:
          'radial-gradient(120% 80% at 50% 0%, #0d0804 0%, #060402 60%, #000 100%)',
        color: '#c4622d',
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
          background: '#0a0602',
          border: '1px solid #4a2010',
          borderRadius: 6,
          boxShadow: `inset 0 0 22px rgba(0,0,0,0.7), 0 0 40px rgba(196,98,45,0.08)`,
          textAlign: 'center',
        }}
      >
        <div
          style={{
            fontFamily: 'var(--font-press-start), monospace',
            fontSize: 18,
            letterSpacing: '0.16em',
            color: '#e07040',
            textShadow: '0 0 6px #c4622d, 0 0 18px #c4622d88',
          }}
        >
          FIELD
        </div>
        <div
          style={{
            marginTop: 18,
            fontSize: 22,
            letterSpacing: '0.24em',
            color: '#c4622d',
            animation: 'blink 1.2s steps(2) infinite',
          }}
        >
          COMING SOON
        </div>
        <div
          style={{
            marginTop: 24,
            fontSize: 15,
            color: '#a05030',
            lineHeight: 1.5,
            letterSpacing: '0.03em',
          }}
        >
          Ride Southern Utah · race ops · event site.
          <br />
          Insert coin later.
        </div>
        <div style={{ marginTop: 28 }}>
          <Link
            href="/"
            style={{
              display: 'inline-block',
              padding: '8px 16px',
              border: '1px solid #c4622d55',
              borderRadius: 3,
              color: '#c4622d',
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
