'use client';

import { useEffect } from 'react';
import { mapsLinks } from './data';
import type { MapsTarget } from './useMock';
import { useIsDesktop } from './useMock';
import s from './MapsChooser.module.css';

// Tapping any address opens this: Google Maps or Apple Maps.
// Phone: a sheet from the bottom edge. Desktop: a popover under the address.
// Each direction themes it with --mc-* variables on its root.
export default function MapsChooser({ target, onClose }: { target: MapsTarget | null; onClose: () => void }) {
  const desk = useIsDesktop();
  useEffect(() => {
    if (!target) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [target, onClose]);
  if (!target) return null;
  const l = mapsLinks(target.lat, target.lng);
  const left = Math.min(target.x, (typeof window !== 'undefined' ? window.innerWidth : 1440) - 260);
  const top = Math.min(target.y + 6, (typeof window !== 'undefined' ? window.innerHeight : 900) - 140);
  return (
    <div className={s.scrim} onClick={onClose} data-desk={desk ? '1' : '0'}>
      <div
        className={desk ? s.pop : s.sheet}
        style={desk ? { left, top } : undefined}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label={`Open ${target.label} in maps`}
      >
        <p className={s.addr}>{target.label}</p>
        <a className={s.opt} href={l.google} target="_blank" rel="noreferrer" onClick={onClose}>
          <span className={s.mark} aria-hidden>G</span>Google Maps
        </a>
        <a className={s.opt} href={l.apple} target="_blank" rel="noreferrer" onClick={onClose}>
          <span className={s.mark} aria-hidden>A</span>Apple Maps
        </a>
      </div>
    </div>
  );
}
