// Shared "coming soon" screen for arcade cabinets that link to sites still
// being built (RSU, WH). One component, a palette per cabinet.

import Link from 'next/link';

export interface ComingSoonPalette { accent: string; bright: string; muted: string; glow: string; deep: string; panel: string; edge: string }

export default function ComingSoon({ name, tagline, palette: p }: { name: string; tagline: string; palette: ComingSoonPalette }) {
  return (
    <main
      style={{
        minHeight: '100vh',
        background:
          `radial-gradient(120% 80% at 50% 0%, ${p.glow} 0%, ${p.deep} 60%, #000 100%)`,
        color: p.accent,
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
          background: p.panel,
          border: `1px solid ${p.edge}`,
          borderRadius: 6,
          boxShadow: `inset 0 0 22px rgba(0,0,0,0.7), 0 0 40px ${p.accent}14`,
          textAlign: 'center',
        }}
      >
        <div
          style={{
            fontFamily: 'var(--font-press-start), monospace',
            fontSize: 18,
            letterSpacing: '0.16em',
            color: p.bright,
            textShadow: `0 0 6px ${p.accent}, 0 0 18px ${p.accent}88`,
          }}
        >
          {name}
        </div>
        <div
          style={{
            marginTop: 18,
            fontSize: 22,
            letterSpacing: '0.24em',
            color: p.accent,
            animation: 'blink 1.2s steps(2) infinite',
          }}
        >
          COMING SOON
        </div>
        <div
          style={{
            marginTop: 24,
            fontSize: 15,
            color: p.muted,
            lineHeight: 1.5,
            letterSpacing: '0.03em',
          }}
        >
          {tagline}
          <br />
          Insert coin later.
        </div>
        <div style={{ marginTop: 28 }}>
          <Link
            href="/"
            style={{
              display: 'inline-block',
              padding: '8px 16px',
              border: `1px solid ${p.accent}55`,
              borderRadius: 3,
              color: p.accent,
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
