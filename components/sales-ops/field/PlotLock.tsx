'use client';
// Plot's door: one password box (the Sales Ops password, same as the Lead page
// addresses). The server decides via /api/sales-ops/unlock; on success the page
// refreshes and the layout lets Plot through.
import { useState } from 'react';
import { useRouter } from 'next/navigation';

const NAVY = '#0D1023';
const SUN = '#FAD646';

export default function PlotLock() {
  const router = useRouter();
  const [pw, setPw] = useState('');
  const [state, setState] = useState<'idle' | 'busy' | 'bad' | 'slow'>('idle');

  return (
    <main style={{ minHeight: '80vh', display: 'grid', placeItems: 'center', background: NAVY, color: '#E9EAF2', fontFamily: 'var(--plot-sans)', padding: 24 }}>
      <form
        style={{ width: 'min(360px, 100%)', display: 'grid', gap: 14 }}
        onSubmit={async e => {
          e.preventDefault();
          setState('busy');
          const r = await fetch('/api/sales-ops/unlock', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: pw }) });
          if (r.ok) { router.refresh(); return; }
          setState(r.status === 429 ? 'slow' : 'bad');
        }}
      >
        <div style={{ fontFamily: 'var(--plot-mono)', fontSize: 12, letterSpacing: '0.18em', color: SUN }}>PLOT</div>
        <h1 style={{ margin: 0, fontSize: 28, fontWeight: 600, lineHeight: 1.1 }}>Enter the team password</h1>
        <p style={{ margin: 0, fontSize: 14, color: '#A3A6BD' }}>Plot has real homeowner info in it, so it&apos;s locked. Ask Sam if you don&apos;t have the password. You only need it once on this device.</p>
        <input
          type="password" autoFocus autoComplete="current-password" value={pw} aria-label="Plot password"
          onChange={e => { setPw(e.target.value); setState('idle'); }}
          style={{ fontSize: 18, padding: '12px 14px', borderRadius: 2, background: '#161A33', color: '#fff', border: `1px solid ${state === 'bad' ? '#E5484D' : '#2C3156'}`, outline: 'none' }}
        />
        <button
          type="submit" disabled={!pw || state === 'busy'}
          style={{ fontSize: 16, fontWeight: 600, padding: '12px 14px', borderRadius: 2, border: 'none', background: SUN, color: NAVY, cursor: 'pointer', opacity: !pw || state === 'busy' ? 0.6 : 1 }}
        >
          {state === 'busy' ? 'Checking…' : 'Open Plot'}
        </button>
        {state === 'bad' && <p role="alert" style={{ margin: 0, fontSize: 14, color: '#FF8A8E' }}>That password didn&apos;t work. Try again.</p>}
        {state === 'slow' && <p role="alert" style={{ margin: 0, fontSize: 14, color: '#FF8A8E' }}>Too many tries. Wait a few minutes and try again.</p>}
      </form>
    </main>
  );
}
