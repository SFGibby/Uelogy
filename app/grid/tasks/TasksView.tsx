'use client';

// HQ Task Board -- wrapper page rendered after password gate clears.
// Shares the same Tron aesthetic (dark bg, hairline borders, monospace)
// as the main Grid, but uses GridBackground directly.

import GridBackground from '../../../components/grid/GridBackground';
import TasksBoard from '../../../components/grid/TasksBoard';

const MONO     = 'ui-monospace, "SF Mono", Menlo, Consolas, monospace';
const CYAN     = '#00f0ff';
const CYAN_DIM = 'rgba(0,240,255,0.55)';

export default function TasksView() {
  return (
    <main
      style={{
        background: '#000',
        color: CYAN,
        minHeight: '100vh',
        position: 'relative',
        overflow: 'hidden',
        fontFamily: MONO,
      }}
    >
      <GridBackground />

      {/* Header bar */}
      <section
        style={{
          position: 'relative',
          zIndex: 2,
          width: '100%',
          maxWidth: 1800,
          margin: '0 auto',
          padding: 'clamp(24px, 4vw, 48px) clamp(16px, 2.5vw, 28px) 0',
        }}
      >
        <div
          style={{
            fontSize: 11,
            letterSpacing: '0.36em',
            color: CYAN_DIM,
            textTransform: 'uppercase',
            marginBottom: 8,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 16 }}>
            <span>HQ Tasks</span>
            <span style={{ opacity: 0.4, fontSize: 9 }}>all lanes</span>
          </div>
          <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
            <a
              href="/grid"
              style={{
                fontFamily: MONO,
                fontSize: 9,
                letterSpacing: '0.2em',
                textTransform: 'uppercase',
                color: CYAN_DIM,
                textDecoration: 'none',
                border: '1px solid rgba(0,240,255,0.2)',
                padding: '5px 10px',
              }}
            >
              Grid
            </a>
            <a
              href="/"
              style={{
                fontFamily: '"Geist Mono", ui-monospace, monospace',
                fontSize: 18,
                fontWeight: 900,
                letterSpacing: '0.06em',
                color: '#ffe1c8',
                textDecoration: 'none',
                textShadow: '0 0 6px #ff8a3a, 0 0 18px #ff6a18, 0 0 34px rgba(255,106,24,0.55)',
                textTransform: 'uppercase',
              }}
            >
              Sam&apos;s
            </a>
          </div>
        </div>

        {/* Page title */}
        <div
          style={{
            fontFamily: MONO,
            fontSize: 22,
            fontWeight: 700,
            letterSpacing: '0.08em',
            color: CYAN,
            textShadow: `0 0 12px ${CYAN}`,
            marginTop: 4,
            marginBottom: 20,
          }}
        >
          Task Board
        </div>
      </section>

      {/* Board */}
      <section
        style={{
          position: 'relative',
          zIndex: 2,
          width: '100%',
          maxWidth: 1800,
          margin: '0 auto',
          padding: '0 clamp(16px, 2.5vw, 28px) 80px',
        }}
      >
        <TasksBoard />
      </section>
    </main>
  );
}
