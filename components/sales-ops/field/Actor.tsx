'use client';
// Who is using Plot right now. There are no logins yet (Sam, 2026-12-11), so
// people pick their name once per browser; every change is credited to them.

import { useCallback, useEffect, useState } from 'react';
import { useField } from './FieldStore';
import { Select } from './ui';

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
