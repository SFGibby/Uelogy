'use client';
// Small password box for the Sales Ops reporting login. Unlocks addresses in the
// Lead page click-through and the internal Scorecard; the server decides (cookie set
// by /api/sales-ops/unlock).
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { BIGBOARD } from '../../../lib/sales-ops/reporting-design';

export default function SalesOpsUnlock({ unlocked, placeholder = 'Password for addresses', lockLabel = 'Hide addresses' }: { unlocked: boolean; placeholder?: string; lockLabel?: string }) {
  const router = useRouter();
  const [pw, setPw] = useState('');
  const [state, setState] = useState<'idle' | 'busy' | 'bad'>('idle');
  const btn = { fontSize: 12, padding: '5px 10px', borderRadius: 6, border: `1px solid ${BIGBOARD.line}`, background: BIGBOARD.ink, color: '#fff', cursor: 'pointer' } as const;

  if (unlocked) {
    return (
      <button type="button" style={{ ...btn, background: 'transparent', color: BIGBOARD.inkSubtle }}
        onClick={async () => { await fetch('/api/sales-ops/unlock', { method: 'DELETE' }); router.refresh(); }}>
        {lockLabel}
      </button>
    );
  }
  return (
    <form style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}
      onSubmit={async e => {
        e.preventDefault(); setState('busy');
        const r = await fetch('/api/sales-ops/unlock', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: pw }) });
        if (r.ok) { setPw(''); setState('idle'); router.refresh(); setTimeout(() => window.location.reload(), 300); } else setState('bad');
      }}>
      <input type="password" value={pw} onChange={e => { setPw(e.target.value); setState('idle'); }} placeholder={placeholder} aria-label="Sales Ops password"
        style={{ fontSize: 12, padding: '5px 8px', borderRadius: 6, border: `1px solid ${state === 'bad' ? '#d14343' : BIGBOARD.line}`, width: 170 }} />
      <button type="submit" style={btn} disabled={state === 'busy' || !pw}>{state === 'bad' ? 'Try again' : 'Show'}</button>
    </form>
  );
}
