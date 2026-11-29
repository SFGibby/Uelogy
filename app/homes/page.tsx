// Stub "coming soon" screen for HOMES cabinet. Mirrors /hustle style.

import Link from 'next/link';

export const metadata = {
  title: 'HOMES · Coming Soon',
};

export default function HomesPage() {
  return (
    <main
      style={{
        minHeight: '100vh',
        background:
          'radial-gradient(120% 80% at 50% 0%, #0e0808 0%, #060405 60%, #000 100%)',
        color: '#b07a8a',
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
          background: '#0a0608',
          border: '1px solid #4a2030',
          borderRadius: 6,
          boxShadow: `inset 0 0 22px rgba(0,0,0,0.7), 0 0 40px rgba(176,122,138,0.08)`,
          textAlign: 'center',
        }}
      >
        <div
          style={{
            fontFamily: 'var(--font-press-start), monospace',
            fontSize: 18,
            letterSpacing: '0.16em',
            color: '#c08098',
            textShadow: '0 0 6px #b07a8a, 0 0 18px #b07a8a88',
          }}
        >
          HOMES
        </div>
        <div
          style={{
            marginTop: 18,
            fontSize: 22,
            letterSpacing: '0.24em',
            color: '#b07a8a',
            animation: 'blink 1.2s steps(2) infinite',
          }}
        >
          COMING SOON
        </div>
        <div
          style={{
            marginTop: 24,
            fontSize: 15,
            color: '#886070',
            lineHeight: 1.5,
            letterSpacing: '0.03em',
          }}
        >
          Cameron&apos;s assisted living portfolio.
          <br />
          Six sites. Insert coin later.
        </div>
        <div style={{ marginTop: 28 }}>
          <Link
            href="/"
            style={{
              display: 'inline-block',
              padding: '8px 16px',
              border: '1px solid #b07a8a55',
              borderRadius: 3,
              color: '#b07a8a',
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
