'use client';
// Ticks down to opening under the closed book, then lets her in.
import { useEffect, useState } from 'react';
import g from './gate.module.css';

const pad = (n: number) => String(n).padStart(2, '0');

export default function Countdown({ to }: { to: number }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => { const t = Date.now(); setNow(t); if (t >= to) window.location.reload(); };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [to]);
  if (now === null) return <p className={g.count} aria-hidden>&nbsp;</p>;
  const left = Math.max(0, Math.floor((to - now) / 1000));
  const h = Math.floor(left / 3600), m = Math.floor((left % 3600) / 60), sec = left % 60;
  return (
    <p className={g.count} role="timer" aria-label={`Opens in ${h} hours ${m} minutes`}>
      <span className={g.digits}>{h}<i>h</i> {pad(m)}<i>m</i> {pad(sec)}<i>s</i></span>
    </p>
  );
}
