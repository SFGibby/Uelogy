'use client';

// ConfirmModal -- Big Board skin
// White surface card, light scrim, blue neutral confirm, red destructive confirm.
// Used by both SpendEntryDrawer and BlitzEntryDrawer.

import { useEffect } from 'react';
import { BIGBOARD } from '../../lib/sales-ops/reporting-design';
import { BBButton } from './reporting/primitives';

export interface ConfirmModalProps {
  title: string;
  body: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'destructive' | 'neutral';
  onConfirm: () => void;
  onCancel: () => void;
}

export default function ConfirmModal({
  title,
  body,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'neutral',
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onCancel();
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onCancel]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(238,241,245,0.75)',
        backdropFilter: 'blur(2px)',
        zIndex: 200,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontFamily: BIGBOARD.fontSans,
        padding: '0 16px',
      }}
      onClick={onCancel}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: BIGBOARD.surface,
          border: `1px solid ${BIGBOARD.lineHi}`,
          borderRadius: BIGBOARD.radiusDrawer,
          boxShadow: BIGBOARD.shadowDrawer,
          padding: '28px 28px 24px',
          width: '100%',
          maxWidth: 400,
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
        }}
      >
        <h2
          id="confirm-modal-title"
          style={{
            margin: 0,
            fontFamily: BIGBOARD.fontSans,
            fontSize: 18,
            fontWeight: 700,
            color: BIGBOARD.ink,
            lineHeight: 1.2,
          }}
        >
          {title}
        </h2>
        <p
          style={{
            margin: 0,
            fontFamily: BIGBOARD.fontSans,
            fontSize: 14,
            color: BIGBOARD.inkBody,
            lineHeight: 1.5,
          }}
        >
          {body}
        </p>
        <div
          style={{
            display: 'flex',
            gap: 10,
            justifyContent: 'flex-end',
            marginTop: 4,
          }}
        >
          <BBButton variant="ghost" onClick={onCancel}>
            {cancelLabel}
          </BBButton>
          <BBButton
            variant={variant === 'destructive' ? 'destructive' : 'primary'}
            onClick={onConfirm}
            style={variant === 'destructive' ? { background: BIGBOARD.bad, border: `1px solid ${BIGBOARD.bad}`, color: '#fff' } : {}}
          >
            {confirmLabel}
          </BBButton>
        </div>
      </div>
    </div>
  );
}
