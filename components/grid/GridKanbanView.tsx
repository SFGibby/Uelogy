'use client';

// The Grid — Tron-themed project tracker.
// Rendered inside GridEntry after Digitize + Lightcycle run.

import { useState } from 'react';
import GridBackground from './GridBackground';
import GridMusic from './GridMusic';
import KanbanBoard from './KanbanBoard';
import SettingsMenu from './SettingsMenu';

const CYAN = '#00f0ff';
const CYAN_DIM = 'rgba(0,240,255,0.55)';
const MONO = 'ui-monospace, "SF Mono", Menlo, Consolas, monospace';

export default function GridKanbanView() {
  const [openStageManager, setOpenStageManager] = useState(false);
  const [openTypeManager, setOpenTypeManager] = useState(false);
  const [openBin, setOpenBin] = useState(false);
  // The header and the board are sibling stacking contexts; the board comes
  // later in the DOM, so it would paint over the settings dropdown. Lift the
  // header only while the menu is open, so board modals still cover it.
  const [menuOpen, setMenuOpen] = useState(false);

  async function exitToHome() {
    await fetch('/api/grid/lock', { method: 'POST' });
    window.location.href = '/';
  }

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

      <section
        style={{
          position: 'relative',
          zIndex: menuOpen ? 3 : 2,
          width: '100%',
          maxWidth: 1800,
          margin: '0 auto',
          padding: 'clamp(24px, 4vw, 48px) clamp(16px, 2.5vw, 28px) 16px',
        }}
      >
        <div
          style={{
            fontSize: 11,
            letterSpacing: '0.36em',
            color: CYAN_DIM,
            textTransform: 'uppercase',
            marginBottom: 14,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 16,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 12 }}>
            <SettingsMenu
              onManageStages={() => setOpenStageManager(true)}
              onManageOwners={() => setOpenTypeManager(true)}
              onOpenBin={() => setOpenBin(true)}
              onOpenChange={setMenuOpen}
            />
            <span style={{ lineHeight: 1 }}>
              User Program
            </span>
          </div>
          <button
            onClick={exitToHome}
            style={{
              background: 'transparent',
              border: 'none',
              color: '#ffe1c8',
              padding: '2px 6px',
              fontFamily: '"Geist Mono", ui-monospace, monospace',
              fontSize: 18,
              fontWeight: 900,
              letterSpacing: '0.06em',
              cursor: 'pointer',
              minHeight: 44,
              textShadow:
                '0 0 6px #ff8a3a, 0 0 18px #ff6a18, 0 0 34px rgba(255,106,24,0.55)',
              textTransform: 'uppercase',
            }}
            aria-label="Exit to Sam's"
          >
            Sam&apos;s
          </button>
        </div>
      </section>

      <section
        style={{
          position: 'relative',
          zIndex: 2,
          width: '100%',
          maxWidth: 1800,
          margin: '0 auto',
          padding: '8px clamp(16px, 2.5vw, 28px) 80px',
        }}
      >
        <KanbanBoard
          openStageManager={openStageManager}
          openTypeManager={openTypeManager}
          openBin={openBin}
          onStageManagerClose={() => setOpenStageManager(false)}
          onTypeManagerClose={() => setOpenTypeManager(false)}
          onBinClose={() => setOpenBin(false)}
        />
      </section>

      <GridMusic />
    </main>
  );
}
