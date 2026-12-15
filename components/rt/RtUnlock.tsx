'use client';

import { useActionState } from 'react';
import { unlockRt, type UnlockState } from '../../app/rt-management/actions';
import { RT } from './theme';
import styles from './rt.module.css';

export default function RtUnlock() {
  const [state, action, pending] = useActionState<UnlockState, FormData>(unlockRt, { error: null });

  return (
    <main style={{ minHeight: '100vh', background: RT.paper, display: 'grid', placeItems: 'center', padding: 24, fontFamily: RT.sans, color: RT.ink }}>
      <form action={action} style={{ width: '100%', maxWidth: 360, background: RT.sheet, border: `1px solid ${RT.rule}`, borderRadius: 6, padding: '32px 28px' }}>
        <h1 style={{ fontFamily: RT.serif, fontSize: 26, fontWeight: 600, margin: 0 }}>RT Management</h1>
        <p style={{ fontSize: 14, color: RT.body, margin: '6px 0 24px' }}>Agreements desk. Enter your password to open it.</p>

        <label htmlFor="rt-password" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>Password</label>
        <input
          id="rt-password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          autoFocus
          disabled={pending}
          aria-invalid={!!state.error}
          aria-describedby={state.error ? 'rt-error' : undefined}
          className={styles.input}
        />
        {state.error && <p id="rt-error" role="alert" style={{ fontSize: 13, color: RT.declined, margin: '8px 0 0' }}>{state.error}</p>}

        <button
          type="submit"
          disabled={pending}
          style={{ marginTop: 18, width: '100%', padding: '10px 12px', fontSize: 15, fontWeight: 600, background: RT.pen, color: '#fff', border: 'none', borderRadius: 4, cursor: pending ? 'not-allowed' : 'pointer', opacity: pending ? 0.6 : 1 }}
        >
          {pending ? 'Opening…' : 'Open'}
        </button>
      </form>
    </main>
  );
}
