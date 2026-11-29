'use client';

// GridEntry: boots straight to the board.
// Intro sequence (Digitize + Lightcycle) is opt-in via ?intro=1 for fun/demo purposes.

import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';
import Digitize from './Digitize';
import GridKanbanView from './GridKanbanView';

const Lightcycle = dynamic(() => import('./Lightcycle'), { ssr: false });

type Phase = 'digitize' | 'intro' | 'board';

export default function GridEntry() {
  const [phase, setPhase] = useState<Phase>('board');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('intro') === '1') {
      setPhase('digitize');
    }
  }, []);

  return (
    <>
      {phase === 'board' && <GridKanbanView />}
      {phase === 'intro' && (
        <Lightcycle
          onEnd={() => setPhase('board')}
          onSkip={() => setPhase('board')}
        />
      )}
      {phase === 'digitize' && <Digitize onComplete={() => setPhase('intro')} />}
    </>
  );
}
