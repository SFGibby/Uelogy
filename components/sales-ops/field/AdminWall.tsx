'use client';

// Plot / office wallboard (/sales-ops/plot/wall). Full screen for a TV:
// today's and this week's leaderboard and the weekly goals in big type. It
// covers the page chrome, cycles setters, closers and callers every 20
// seconds, picks up other people's changes through the store's polling, and
// reloads itself once an hour and when the day changes so "today" stays true.
// Ranking and goal math come from AdminShared.ts, same as Today.

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { FIELD } from '../../../lib/sales-ops/reporting-design';
import { useField } from './FieldStore';
import { dayKey } from '../../../lib/sales-ops/field/mock-data';
import AdminGoalProgress from './AdminGoalProgress';
import { BOARD_LABEL, METRICS, boardPeople, fmtMetric, rangeBounds, rankBoard, type Board } from './AdminShared';

const BOARDS: Board[] = ['setters', 'closers', 'dialers'];
const CYCLE_MS = 20_000;
const SHOW = 8;

function useClock() {
  const [t, setT] = useState<Date | null>(null);
  useEffect(() => {
    const first = setTimeout(() => setT(new Date()), 0);
    const i = setInterval(() => setT(new Date()), 15_000);
    return () => { clearTimeout(first); clearInterval(i); };
  }, []);
  return t;
}

export default function AdminWall() {
  const { state, stats, today, lastSync } = useField();
  const clock = useClock();
  const [i, setI] = useState(0);
  const board = BOARDS[i % BOARDS.length];
  const metric = METRICS[board][0];
  const people = boardPeople(state.users, board);

  useEffect(() => {
    const c = setInterval(() => setI(n => n + 1), CYCLE_MS);
    const started = Date.now();
    const day = dayKey(today);
    const r = setInterval(() => {
      if (dayKey(new Date()) !== day || Date.now() - started > 3600_000) window.location.reload();
    }, 60_000);
    // Keep the screen in charge: no page scroll behind the board.
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { clearInterval(c); clearInterval(r); document.body.style.overflow = prev; };
  }, [today]);

  const [tFrom, tTo] = rangeBounds('today', today);
  const [wFrom, wTo] = rangeBounds('week', today);
  const todayRows = rankBoard(stats, people, tFrom, tTo, metric.id).slice(0, SHOW);
  const weekRows = rankBoard(stats, people, wFrom, wTo, metric.id).slice(0, SHOW);

  const col = (title: string, rows: typeof todayRows) => (
    <div style={{ minWidth: 0 }}>
      <div style={{ fontSize: 'clamp(18px, 1.6vw, 30px)', color: FIELD.inkMuted, textTransform: 'uppercase', letterSpacing: '0.12em', marginBottom: 12 }}>{title}</div>
      {rows.length === 0 ? <div style={{ fontSize: 28, color: FIELD.inkSubtle }}>Nobody on this board yet.</div> : rows.map((r, n) => (
        <div key={r.p.id} style={{ display: 'grid', gridTemplateColumns: '1.6em minmax(0, 1fr) auto', gap: '0.6em', alignItems: 'baseline', padding: '0.28em 0', borderBottom: `1px solid ${FIELD.line}`, fontSize: 'clamp(20px, min(2.1vw, 3.6vh), 46px)' }}>
          <span style={{ fontFamily: FIELD.fontMono, color: n < 3 && r.v > 0 ? FIELD.accent : FIELD.inkMuted }}>{n + 1}</span>
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: n === 0 && r.v > 0 ? 700 : 400 }}>{r.p.name}</span>
          <span style={{ fontFamily: FIELD.fontMono, fontVariantNumeric: 'tabular-nums', fontWeight: 600, color: n === 0 && r.v > 0 ? FIELD.accent : FIELD.ink }}>{fmtMetric(metric.id, r.v)}</span>
        </div>
      ))}
    </div>
  );

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 1000, background: FIELD.paper, color: FIELD.ink, fontFamily: FIELD.fontSans, display: 'flex', flexDirection: 'column', padding: 'clamp(16px, 2.5vw, 48px)', gap: 'clamp(16px, 2.5vw, 40px)', overflow: 'auto', colorScheme: 'dark' }}>
      <header style={{ display: 'flex', alignItems: 'baseline', gap: 24, flexWrap: 'wrap' }}>
        <span style={{ fontWeight: 700, letterSpacing: '0.06em', fontSize: 'clamp(26px, 2.6vw, 52px)' }}>PLOT</span>
        <span style={{ fontSize: 'clamp(20px, 2vw, 40px)', color: FIELD.accent }}>{BOARD_LABEL[board]}, by {metric.label.toLowerCase()}</span>
        <span style={{ display: 'flex', gap: 8 }} aria-hidden>
          {BOARDS.map(b => <span key={b} style={{ width: 28, height: 4, background: b === board ? FIELD.accent : FIELD.lineHi }} />)}
        </span>
        <span style={{ marginLeft: 'auto', fontFamily: FIELD.fontMono, fontSize: 'clamp(20px, 2vw, 40px)', color: FIELD.inkBody }}>
          {clock ? clock.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : ''}
        </span>
        <Link href="/sales-ops/plot" style={{ fontSize: 13, color: FIELD.inkMuted }}>Exit</Link>
      </header>

      <main style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 420px), 1fr))', gap: 'clamp(20px, 4vw, 80px)', flex: 1, alignContent: 'start' }}>
        {col('Today', todayRows)}
        {col('This week', weekRows)}
      </main>

      <section>
        <div style={{ fontSize: 'clamp(18px, 1.6vw, 30px)', color: FIELD.inkMuted, textTransform: 'uppercase', letterSpacing: '0.12em', marginBottom: 14 }}>Weekly goals</div>
        <AdminGoalProgress big />
      </section>

      <footer style={{ fontSize: 13, color: FIELD.inkMuted }}>
        {lastSync ? `Updated ${new Date(lastSync).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}` : 'This screen only'}
      </footer>
    </div>
  );
}
