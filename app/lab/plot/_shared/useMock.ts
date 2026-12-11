'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ACTIVE_STREET,
  APPTS,
  buildDoors,
  LEADS,
  type Appt,
  type CallResult,
  type Door,
  type Result,
  type Section,
} from './data';

export interface MapsTarget {
  label: string;
  lat: number;
  lng: number;
  x: number; // anchor, viewport px (desktop popover)
  y: number;
}

export function useIsDesktop(min = 900) {
  const [desk, setDesk] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(`(min-width: ${min}px)`);
    const on = () => setDesk(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [min]);
  return desk;
}

// Press-and-hold to commit. Returns pointer handlers and 0..1 progress.
export function useHold(onCommit: (key: string) => void, ms = 600) {
  const [holding, setHolding] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const raf = useRef<number | null>(null);
  const start = useRef(0);

  const stop = useCallback(() => {
    if (raf.current) cancelAnimationFrame(raf.current);
    raf.current = null;
    setHolding(null);
    setProgress(0);
  }, []);

  const begin = useCallback(
    (key: string) => {
      start.current = performance.now();
      setHolding(key);
      const tick = (t: number) => {
        const p = Math.min(1, (t - start.current) / ms);
        setProgress(p);
        if (p >= 1) {
          stop();
          onCommit(key);
          return;
        }
        raf.current = requestAnimationFrame(tick);
      };
      raf.current = requestAnimationFrame(tick);
    },
    [ms, onCommit, stop],
  );

  useEffect(() => () => { if (raf.current) cancelAnimationFrame(raf.current); }, []);

  const bind = (key: string, needsHold: boolean) =>
    needsHold
      ? {
          onPointerDown: (e: React.PointerEvent) => { e.preventDefault(); begin(key); },
          onPointerUp: stop,
          onPointerLeave: stop,
          onPointerCancel: stop,
          onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onCommit(key); } },
          onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
        }
      : { onClick: () => onCommit(key) };

  return { holding, progress, bind };
}

export function useMock(initial: Section = 'canvass') {
  const [section, setSection] = useState<Section>(initial);
  const [help, setHelp] = useState(false);
  const [maps, setMaps] = useState<MapsTarget | null>(null);

  // ----- Canvass
  const [doors, setDoors] = useState<Door[]>(() => buildDoors());
  const [hidden, setHidden] = useState<Set<Result>>(new Set());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [justLogged, setJustLogged] = useState<string | null>(null);

  const street = useMemo(
    () => doors.filter((d) => d.street === ACTIVE_STREET).sort((a, b) => a.x - b.x || a.num - b.num),
    [doors],
  );
  const counts = useMemo(() => {
    const c: Record<Result, number> = { nh: 0, talk: 0, set: 0, sold: 0, dnk: 0 };
    for (const d of doors) if (d.today && d.result) c[d.result]++;
    return c;
  }, [doors]);
  const streetDone = street.filter((d) => d.result).length;
  const nextDoor = street.find((d) => !d.result) ?? null;
  const selected = doors.find((d) => d.id === selectedId) ?? null;

  const toggleLayer = (r: Result) =>
    setHidden((h) => {
      const n = new Set(h);
      if (n.has(r)) n.delete(r);
      else n.add(r);
      return n;
    });

  const logDoor = useCallback(
    (id: string, r: Result) => {
      setDoors((ds) => {
        const now = new Date();
        const next = ds.map((d) =>
          d.id === id
            ? { ...d, result: r, today: true, attempts: d.attempts + 1, lastAt: `${now.getHours() % 12 || 12}:${String(now.getMinutes()).padStart(2, '0')}` }
            : d,
        );
        const st = next.filter((d) => d.street === ACTIVE_STREET).sort((a, b) => a.x - b.x || a.num - b.num);
        const nd = st.find((d) => !d.result);
        setSelectedId(nd ? nd.id : null);
        return next;
      });
      setJustLogged(id);
      window.setTimeout(() => setJustLogged(null), 900);
    },
    [],
  );

  // ----- Dialer
  type CallState = 'idle' | 'ringing' | 'live' | 'wrap';
  const [queue, setQueue] = useState(LEADS);
  const [done, setDone] = useState<{ id: string; name: string; result: CallResult; secs: number }[]>([]);
  const [activeIdx, setActiveIdx] = useState(0);
  const [call, setCall] = useState<CallState>('idle');
  const [secs, setSecs] = useState(0);
  const [step, setStep] = useState(0);
  const lead = queue[activeIdx] ?? null;

  useEffect(() => {
    if (call === 'ringing') {
      const t = window.setTimeout(() => setCall('live'), 1400);
      return () => window.clearTimeout(t);
    }
    if (call === 'live') {
      const t = window.setInterval(() => setSecs((s) => s + 1), 1000);
      return () => window.clearInterval(t);
    }
  }, [call]);

  const dial = () => {
    if (!lead) return;
    setSecs(0);
    setStep(0);
    setCall('ringing');
  };
  const hangUp = () => setCall('wrap');
  const nextStep = () => setStep((s) => Math.min(s + 1, 4));
  const logCall = useCallback(
    (r: CallResult) => {
      if (!lead) return;
      setDone((d) => [{ id: lead.id, name: lead.name, result: r, secs }, ...d]);
      setQueue((q) => q.filter((l) => l.id !== lead.id));
      setActiveIdx(0);
      setCall('idle');
      setSecs(0);
      setStep(0);
    },
    [lead, secs],
  );
  const callStats = useMemo(() => {
    const conn = done.filter((d) => !['na', 'vm', 'bad'].includes(d.result));
    const avg = conn.length ? Math.round(conn.reduce((a, b) => a + b.secs, 0) / conn.length) : 161;
    return { queued: queue.length, connected: 4 + conn.length, avg, booked: 2 + done.filter((d) => d.result === 'bk').length };
  }, [done, queue.length]);

  // ----- Calendar
  const [appts, setAppts] = useState<Appt[]>(APPTS);
  const [pickedAppt, setPickedAppt] = useState<string | null>(null);
  const assign = (closer: string) => {
    if (!pickedAppt) return;
    setAppts((as) => as.map((a) => (a.id === pickedAppt ? { ...a, closer, state: 'booked' } : a)));
    setPickedAppt(null);
  };

  const openMaps = (e: React.MouseEvent | React.KeyboardEvent, label: string, lat: number, lng: number) => {
    e.preventDefault();
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    setMaps({ label, lat, lng, x: r.left, y: r.bottom });
  };

  return {
    section, setSection, help, setHelp, maps, setMaps, openMaps,
    doors, street, counts, streetDone, nextDoor, selected, selectedId, setSelectedId,
    hidden, toggleLayer, logDoor, justLogged,
    queue, done, activeIdx, setActiveIdx, lead, call, secs, step, dial, hangUp, nextStep, setStep, logCall, callStats,
    appts, pickedAppt, setPickedAppt, assign,
  };
}

export type Mock = ReturnType<typeof useMock>;

export function fmtSecs(s: number) {
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
