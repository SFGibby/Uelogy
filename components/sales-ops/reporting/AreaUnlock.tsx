'use client';

// Password box for a locked Reporting tab. The action checks the password on
// the server and sets that area's cookie (lib/area-auth.ts).

import { useActionState } from 'react';
import { BIGBOARD } from '../../../lib/sales-ops/reporting-design';

type Action = (prev: { error: string | null }, fd: FormData) => Promise<{ error: string | null }>;

export default function AreaUnlock({ title, action }: { title: string; action: Action }) {
  const [state, submit, pending] = useActionState(action, { error: null });
  return (
    <div style={{ display: 'flex', justifyContent: 'center', padding: '64px 16px', fontFamily: BIGBOARD.fontSans }}>
      <form action={submit} style={{ width: 'min(360px, 100%)', background: BIGBOARD.surface, border: `1px solid ${BIGBOARD.lineHi}`, borderRadius: BIGBOARD.radiusCard, padding: 24, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ fontSize: 17, fontWeight: 700, color: BIGBOARD.ink }}>{title}</div>
        <div style={{ fontSize: 13, color: BIGBOARD.inkSubtle }}>Enter the password to open this page.</div>
        <input name="password" type="password" autoFocus required autoComplete="current-password" aria-label="Password"
          style={{ height: 38, border: `1px solid ${BIGBOARD.lineHi}`, borderRadius: 6, padding: '0 10px', fontSize: 14, fontFamily: BIGBOARD.fontSans }} />
        {state.error && <div role="alert" style={{ fontSize: 13, color: BIGBOARD.bad }}>{state.error}</div>}
        <button type="submit" disabled={pending}
          style={{ height: 38, border: 'none', borderRadius: 6, background: BIGBOARD.accent, color: '#fff', fontWeight: 700, fontSize: 14, cursor: 'pointer', opacity: pending ? 0.6 : 1 }}>
          {pending ? 'Checking' : 'Open'}
        </button>
      </form>
    </div>
  );
}
