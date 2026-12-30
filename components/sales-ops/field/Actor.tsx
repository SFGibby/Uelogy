'use client';
// Who is using Plot right now. There are no logins yet (Sam, 2026-12-11), so
// people pick their name once per browser; every change is credited to them.

import { useCallback, useEffect, useState } from 'react';
import { useField } from './FieldStore';
import { Select } from './ui';
import { FIELD } from '../../../lib/sales-ops/reporting-design';

const KEY = 'plot.actor';
const EVT = 'plot-actor';

export function useActor(): [string, (id: string) => void] {
  const { state } = useField();
  const [id, setId] = useState('');
  useEffect(() => {
    const read = () => setId(window.localStorage.getItem(KEY) ?? '');
    read();
    window.addEventListener(EVT, read);
    return () => window.removeEventListener(EVT, read);
  }, []);
  const set = useCallback((v: string) => {
    window.localStorage.setItem(KEY, v);
    window.dispatchEvent(new Event(EVT));
  }, []);
  const valid = state.users.some(u => u.id === id);
  // Until someone picks, credit the first owner so nothing is anonymous.
  return [valid ? id : state.users.find(u => u.role === 'owner')?.id ?? '', set];
}

export function ActorPicker() {
  const { state } = useField();
  const [id, set] = useActor();
  return (
    <Select
      value={id}
      onChange={set}
      ariaLabel="Who's using Plot"
      options={state.users.filter(u => u.status !== 'paused').map(u => ({ id: u.id, label: u.name }))}
    />
  );
}

// First visit on a device: ask who this is, once, with big buttons. Until they
// pick, everything would be credited to the owner, which is how calls end up
// under the wrong name.
export function WhoAreYou() {
  const { state } = useField();
  const [, set] = useActor();
  const [picked, setPicked] = useState<boolean | null>(null);
  useEffect(() => {
    const read = () => {
      const id = window.localStorage.getItem(KEY) ?? '';
      setPicked(state.users.some(u => u.id === id));
    };
    read();
    window.addEventListener(EVT, read);
    return () => window.removeEventListener(EVT, read);
  }, [state.users]);
  if (picked !== false) return null;
  const people = state.users.filter(u => u.status !== 'paused');
  return (
    <div role="dialog" aria-label="Who are you?" style={{ margin: '12px 12px 0', padding: '14px 16px', border: `1px solid ${FIELD.accent}`, background: FIELD.surface }}>
      <div style={{ fontSize: 18, fontWeight: 700, marginBottom: 4 }}>Who are you?</div>
      <div style={{ fontSize: 13, color: FIELD.inkMuted, marginBottom: 12 }}>Pick your name so your calls and doors count for you. You only do this once on this device.</div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {people.map(u => (
          <button key={u.id} type="button" onClick={() => set(u.id)}
            style={{ minHeight: 44, padding: '0 16px', fontSize: 15, fontWeight: 600, background: 'transparent', color: FIELD.ink, border: `1px solid ${FIELD.lineHi}`, borderRadius: FIELD.radius, cursor: 'pointer', fontFamily: 'inherit' }}>
            {u.name}
          </button>
        ))}
      </div>
    </div>
  );
}
