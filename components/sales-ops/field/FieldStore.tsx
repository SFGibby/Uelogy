'use client';

// Field Desk store.
// Shared mode: state lives in Supabase behind /api/sales-ops/field/sync. Every
// change is diffed into rows and pushed (batched every ~0.7s); other people's
// changes arrive by polling every 12 seconds.
// Local mode: if the shared table does not exist yet (or the server is
// unreachable on first load), the store keeps the old behavior: a demo seed
// held in this browser's localStorage, regenerated when the day changes.

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { DailyStat, FieldState } from '../../../lib/sales-ops/field/types';
import { dayKey, migrateDoorColor, emptyState as seedState, setRegistry } from '../../../lib/sales-ops/field/mock-data';
import { computeDailyStats } from '../../../lib/sales-ops/field/metrics';
import { applyRows, diffState, rowKey, rowsToState, stateToRows, type FieldRow } from '../../../lib/sales-ops/field/sync';

const KEY = 'fielddesk.v1'; // kept from the Field Desk days so saved demos survive the rename
const API = '/api/sales-ops/field/sync';
const POLL_MS = 12_000;
const FLUSH_MS = 700;

export type SyncMode = 'shared' | 'local';
export type SyncHealth = 'ok' | 'saving' | 'error';

interface FieldCtx {
  state: FieldState;
  update: (fn: (s: FieldState) => FieldState) => void;
  reset: () => Promise<void>;
  stats: DailyStat[];
  today: Date;
  now: number; // ticks once a minute so "due now" and "next 24 hours" stay fresh
  mode: SyncMode;
  health: SyncHealth;
  lastSync: number | null;
}

const Ctx = createContext<FieldCtx | null>(null);

function loadLocal(today: Date): FieldState {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as FieldState;
      const geoHomes = Array.isArray(parsed.homes) && parsed.homes.every(h => typeof h.lat === 'number');
      if (parsed.seedDay === dayKey(today) && (geoHomes || !parsed.homes)) {
        // Older saves had no team, campaigns or homes, and kept do-not-contact as a list.
        const seed = seedState(today);
        const legacyDnc = (parsed as unknown as { dnc?: string[] }).dnc;
        const leads = Array.isArray(legacyDnc)
          ? parsed.leads.map(l => legacyDnc.includes(l.id) && !l.dnc ? { ...l, dnc: { by: '', at: today.toISOString() } } : l)
          : parsed.leads;
        return {
          ...seed,
          ...parsed,
          users: parsed.users ?? seed.users,
          campaigns: parsed.campaigns ?? seed.campaigns,
          homes: geoHomes ? parsed.homes : seed.homes,
          knocks: geoHomes ? parsed.knocks : seed.knocks,
          leads,
          doorStatuses: parsed.doorStatuses.map(d => ({ ...d, color: migrateDoorColor(d.color) })),
        };
      }
    }
  } catch { /* fall through to a fresh seed */ }
  return seedState(today);
}

async function getJson(url: string): Promise<{ mode?: string; rows?: FieldRow[]; serverTime?: string } | null> {
  try {
    const r = await fetch(url, { cache: 'no-store' });
    if (!r.ok) return null;
    return await r.json();
  } catch {
    return null;
  }
}

async function postJson(body: unknown): Promise<{ ok?: boolean; mode?: string } | null> {
  try {
    const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!r.ok) return null;
    return await r.json();
  } catch {
    return null;
  }
}

// Load shared rows; seed the table from the demo if it is empty.
async function loadShared(today: Date): Promise<{ state: FieldState; cursor: string } | null> {
  const first = await getJson(API);
  if (!first || first.mode !== 'shared' || !Array.isArray(first.rows)) return null;
  const base = seedState(today);
  let rows = first.rows;
  let cursor = first.serverTime ?? new Date().toISOString();
  if (rows.length === 0) {
    const seeded = await postJson({ action: 'seed', rows: stateToRows(base) });
    if (!seeded?.ok) return null;
    const again = await getJson(API);
    if (!again || again.mode !== 'shared' || !Array.isArray(again.rows)) return null;
    rows = again.rows;
    cursor = again.serverTime ?? cursor;
  }
  return { state: rowsToState(rows, base), cursor };
}

export function FieldStoreProvider({ children, fallback }: { children: ReactNode; fallback: ReactNode }) {
  const [state, setState] = useState<FieldState | null>(null);
  const [mode, setMode] = useState<SyncMode>('local');
  const [health, setHealth] = useState<SyncHealth>('ok');
  const [lastSync, setLastSync] = useState<number | null>(null);
  const [today] = useState(() => new Date());
  const [now, setNow] = useState(() => today.getTime());

  const stateRef = useRef<FieldState | null>(null);
  const modeRef = useRef<SyncMode>('local');
  const cursorRef = useRef<string>('');
  const pendingRef = useRef(new Map<string, FieldRow>()); // queued, not sent yet
  const inflightRef = useRef(new Set<string>()); // sent, waiting for the answer
  const flushTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flushRef = useRef<() => Promise<void>>(async () => {});
  const schedule = useCallback((ms: number) => { flushTimer.current = setTimeout(() => { void flushRef.current(); }, ms); }, []);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);

  // First load: try shared, fall back to this browser.
  useEffect(() => {
    let dead = false;
    (async () => {
      const shared = await loadShared(today);
      if (dead) return;
      if (shared) {
        modeRef.current = 'shared';
        cursorRef.current = shared.cursor;
        stateRef.current = shared.state;
        setMode('shared');
        setLastSync(Date.now());
        setState(shared.state);
      } else {
        const local = loadLocal(today);
        stateRef.current = local;
        setState(local);
      }
    })();
    return () => { dead = true; };
  }, [today]);

  // Local mode mirrors to localStorage.
  useEffect(() => {
    if (!state || mode !== 'local') return;
    try { window.localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* quota or private mode */ }
  }, [state, mode]);

  const flush = useCallback(async () => {
    flushTimer.current = null;
    const pending = pendingRef.current;
    if (pending.size === 0) return;
    const batch = Array.from(pending.values()).slice(0, 200);
    for (const r of batch) {
      const k = rowKey(r.collection, r.id);
      pending.delete(k);
      inflightRef.current.add(k);
    }
    setHealth('saving');
    const res = await postJson({ rows: batch });
    for (const r of batch) inflightRef.current.delete(rowKey(r.collection, r.id));
    if (!res?.ok) {
      // Put them back unless a newer edit replaced them, and try again shortly.
      for (const r of batch) {
        const k = rowKey(r.collection, r.id);
        if (!pending.has(k)) pending.set(k, r);
      }
      setHealth('error');
      schedule(5000);
      return;
    }
    setHealth(pending.size ? 'saving' : 'ok');
    setLastSync(Date.now());
    if (pending.size) schedule(50);
  }, [schedule]);
  useEffect(() => { flushRef.current = flush; }, [flush]);

  const queue = useCallback((rows: FieldRow[]) => {
    for (const r of rows) pendingRef.current.set(rowKey(r.collection, r.id), r);
    if (!flushTimer.current) schedule(FLUSH_MS);
  }, [schedule]);

  // Poll for other people's changes.
  const poll = useCallback(async () => {
    if (modeRef.current !== 'shared' || !cursorRef.current) return;
    // Step back 5s so writes that landed while the last poll was in flight are not missed.
    const since = new Date(Date.parse(cursorRef.current) - 5000).toISOString();
    const res = await getJson(`${API}?since=${encodeURIComponent(since)}`);
    if (!res || res.mode !== 'shared' || !Array.isArray(res.rows)) return;
    cursorRef.current = res.serverTime ?? cursorRef.current;
    setLastSync(Date.now());
    if (res.rows.length === 0 || !stateRef.current) return;
    const skip = new Set<string>([...pendingRef.current.keys(), ...inflightRef.current]);
    const next = applyRows(stateRef.current, res.rows, skip);
    if (next !== stateRef.current) {
      stateRef.current = next;
      setState(next);
    }
  }, []);

  useEffect(() => {
    if (mode !== 'shared') return;
    const t = setInterval(() => { if (document.visibilityState === 'visible') void poll(); }, POLL_MS);
    const onVis = () => { if (document.visibilityState === 'visible') void poll(); };
    document.addEventListener('visibilitychange', onVis);
    // Last-chance save when the tab closes.
    const onHide = () => {
      if (pendingRef.current.size === 0) return;
      const rows = Array.from(pendingRef.current.values()).slice(0, 200);
      try { navigator.sendBeacon(API, new Blob([JSON.stringify({ rows })], { type: 'application/json' })); } catch { /* ignore */ }
    };
    window.addEventListener('pagehide', onHide);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', onVis); window.removeEventListener('pagehide', onHide); };
  }, [mode, poll]);

  const update = useCallback((fn: (s: FieldState) => FieldState) => {
    const prev = stateRef.current;
    if (!prev) return;
    const next = fn(prev);
    if (next === prev) return;
    stateRef.current = next;
    setState(next);
    if (modeRef.current === 'shared') {
      const rows = diffState(prev, next);
      if (rows.length) queue(rows);
    }
  }, [queue]);

  const reset = useCallback(async () => {
    if (modeRef.current === 'local') {
      window.localStorage.removeItem(KEY);
      const fresh = seedState(today);
      stateRef.current = fresh;
      setState(fresh);
      return;
    }
    pendingRef.current.clear();
    const wiped = await postJson({ action: 'reset' });
    if (!wiped?.ok) { setHealth('error'); return; }
    const shared = await loadShared(today);
    if (!shared) { setHealth('error'); return; }
    cursorRef.current = shared.cursor;
    stateRef.current = shared.state;
    setState(shared.state);
    setHealth('ok');
    setLastSync(Date.now());
  }, [today]);

  const stats = useMemo(() => (state ? computeDailyStats(state) : []), [state]);

  if (!state) return <>{fallback}</>;
  setRegistry(state.users, state.campaigns);
  return <Ctx.Provider value={{ state, update, reset, stats, today, now, mode, health, lastSync }}>{children}</Ctx.Provider>;
}

export function useField(): FieldCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error('useField must be used inside FieldStoreProvider');
  return v;
}

let idCounter = 0;
export function newId(prefix: string): string {
  idCounter += 1;
  const rand = Math.random().toString(36).slice(2, 7);
  return `${prefix}-${Date.now().toString(36)}-${rand}${idCounter}`;
}
