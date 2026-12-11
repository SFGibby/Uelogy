'use client';

// Field Desk store. In-memory state, mirrored to localStorage so a reload keeps
// your knocks, calls and dispatch edits. Nothing is sent to a server.
// The seed is regenerated when the calendar day changes so the demo stays current.

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import type { DailyStat, FieldState } from '../../../lib/sales-ops/field/types';
import { buildDailyStats, dayKey, migrateDoorColor, seedState } from '../../../lib/sales-ops/field/mock-data';

const KEY = 'fielddesk.v1';

interface FieldCtx {
  state: FieldState;
  update: (fn: (s: FieldState) => FieldState) => void;
  reset: () => void;
  stats: DailyStat[];
  today: Date;
  now: number; // ticks once a minute so "due now" and "next 24 hours" stay fresh
}

const Ctx = createContext<FieldCtx | null>(null);

export function FieldStoreProvider({ children, fallback }: { children: ReactNode; fallback: ReactNode }) {
  const [state, setState] = useState<FieldState | null>(null);
  const [today] = useState(() => new Date());
  const [now, setNow] = useState(() => today.getTime());

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    let loaded: FieldState | null = null;
    try {
      const raw = window.localStorage.getItem(KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as FieldState;
        if (parsed.seedDay === dayKey(today)) {
          loaded = { ...parsed, doorStatuses: parsed.doorStatuses.map(d => ({ ...d, color: migrateDoorColor(d.color) })) };
        }
      }
    } catch {
      loaded = null;
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time client hydrate from localStorage
    setState(loaded ?? seedState(today));
  }, [today]);

  useEffect(() => {
    if (!state) return;
    try { window.localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* quota or private mode */ }
  }, [state]);

  const update = useCallback((fn: (s: FieldState) => FieldState) => {
    setState(s => (s ? fn(s) : s));
  }, []);

  const reset = useCallback(() => {
    window.localStorage.removeItem(KEY);
    setState(seedState(today));
  }, [today]);

  const stats = useMemo(() => buildDailyStats(today), [today]);

  if (!state) return <>{fallback}</>;
  return <Ctx.Provider value={{ state, update, reset, stats, today, now }}>{children}</Ctx.Provider>;
}

export function useField(): FieldCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error('useField must be used inside FieldStoreProvider');
  return v;
}

let idCounter = 0;
export function newId(prefix: string): string {
  idCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${idCounter}`;
}
