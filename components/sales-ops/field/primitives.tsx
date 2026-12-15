'use client';

// Field Desk primitives. Same props as the Big Board primitives so the views
// read the same, but drawn in the dark Gibson skin used by Map, Scorecard and
// Resources: ink page, navy panels, sun accent, mono uppercase labels.

import type { ReactNode, CSSProperties, MouseEventHandler } from 'react';
import { FIELD } from '../../../lib/sales-ops/reporting-design';
import type { BigBoardChipVariant, BigBoardButtonVariant } from '../../../lib/sales-ops/reporting-design';

// Labels are plain condensed Plex now; mono is kept for numbers.
const MONO_LABEL: CSSProperties = {
  fontFamily: FIELD.fontSans,
  fontSize: 12,
};

export interface FCardProps {
  title?: ReactNode;
  titleRight?: ReactNode;
  accentTop?: string;
  children: ReactNode;
  style?: CSSProperties;
  bodyStyle?: CSSProperties;
  noPad?: boolean;
}

export function FCard({ title, titleRight, accentTop, children, style, bodyStyle, noPad }: FCardProps) {
  return (
    <div
      style={{
        background: FIELD.surface,
        border: `1px solid ${FIELD.line}`,
        borderRadius: FIELD.radiusCard,
        overflow: 'hidden',
        ...(accentTop ? { borderTop: `3px solid ${accentTop}` } : {}),
        ...style,
      }}
    >
      {title != null && (
        <div
          style={{
            padding: '12px 16px',
            borderBottom: `1px solid ${FIELD.line}`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <div style={{ fontFamily: FIELD.fontSans, fontSize: 15, fontWeight: 600, color: FIELD.ink }}>{title}</div>
          {titleRight != null && (
            <div style={{ fontFamily: FIELD.fontSans, fontSize: 13, color: FIELD.inkBody }}>{titleRight}</div>
          )}
        </div>
      )}
      <div style={noPad ? bodyStyle : { padding: '14px 16px', ...bodyStyle }}>{children}</div>
    </div>
  );
}

export interface FStatTileProps {
  label: string;
  value: ReactNode;
  delta?: ReactNode;
  accent?: boolean;
  style?: CSSProperties;
}

export function FStatTile({ label, value, delta, accent, style }: FStatTileProps) {
  return (
    <div
      style={{
        background: FIELD.surface,
        border: `1px solid ${accent ? 'rgba(250,214,70,0.45)' : FIELD.line}`,
        borderRadius: FIELD.radiusCard,
        padding: '12px 16px',
        display: 'flex',
        flexDirection: 'column',
        gap: 6,
        minWidth: 110,
        ...style,
      }}
    >
      <span style={{ ...MONO_LABEL, color: FIELD.inkMuted }}>{label}</span>
      <span
        style={{
          fontFamily: FIELD.fontMono,
          fontVariantNumeric: 'tabular-nums',
          fontSize: 28,
          color: accent ? FIELD.accent : FIELD.ink,
          lineHeight: 1,
          letterSpacing: '-0.01em',
        }}
      >
        {value}
      </span>
      {delta != null && <div style={{ marginTop: 2 }}>{delta}</div>}
    </div>
  );
}

export interface FTableProps {
  headers: Array<{ label: ReactNode; align?: 'left' | 'right' | 'center'; mono?: boolean }>;
  rows: Array<{
    cells: Array<ReactNode>;
    isTotal?: boolean;
    onClick?: MouseEventHandler<HTMLTableRowElement>;
  }>;
  style?: CSSProperties;
  compact?: boolean;
}

export function FTable({ headers, rows, style, compact }: FTableProps) {
  const pad = compact ? '7px 10px' : '9px 12px';
  const fontSize = compact ? 13 : 14;
  return (
    <table style={{ width: '100%', borderCollapse: 'collapse', fontFamily: FIELD.fontSans, fontSize, ...style }}>
      <thead>
        <tr>
          {headers.map((h, i) => (
            <th
              key={i}
              style={{
                ...MONO_LABEL,
                textAlign: h.align ?? (i === 0 ? 'left' : 'right'),
                padding: compact ? '8px 10px' : '10px 12px',
                borderBottom: `1px solid ${FIELD.lineHi}`,
                fontWeight: 400,
                color: FIELD.inkMuted,
                whiteSpace: 'nowrap',
                verticalAlign: 'bottom',
              }}
            >
              {h.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, ri) => (
          <tr
            key={ri}
            onClick={row.onClick}
            style={{ background: row.isTotal ? FIELD.surfaceSub : undefined, cursor: row.onClick ? 'pointer' : undefined }}
          >
            {row.cells.map((cell, ci) => (
              <td
                key={ci}
                style={{
                  textAlign: headers[ci]?.align ?? (ci === 0 ? 'left' : 'right'),
                  padding: pad,
                  borderBottom: row.isTotal ? 'none' : `1px solid ${FIELD.line}`,
                  borderTop: row.isTotal ? `1px solid ${FIELD.lineHi}` : undefined,
                  fontFamily: headers[ci]?.mono ? FIELD.fontMono : FIELD.fontSans,
                  fontVariantNumeric: headers[ci]?.mono ? 'tabular-nums' : undefined,
                  fontWeight: row.isTotal ? 700 : undefined,
                  color: FIELD.ink,
                  whiteSpace: 'nowrap',
                }}
              >
                {cell}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export interface FChipProps {
  variant: BigBoardChipVariant;
  children: ReactNode;
  style?: CSSProperties;
}

export function FChip({ variant, children, style }: FChipProps) {
  return (
    <span
      style={{
        display: 'inline-block',
        fontFamily: FIELD.fontSans,
        fontSize: 12,
        fontWeight: 600,
        padding: '2px 8px',
        borderRadius: FIELD.radius,
        background: FIELD.chipBg[variant],
        color: FIELD.chipText[variant],
        whiteSpace: 'nowrap',
        ...style,
      }}
    >
      {children}
    </span>
  );
}

export interface FButtonProps {
  variant?: BigBoardButtonVariant;
  children: ReactNode;
  onClick?: MouseEventHandler<HTMLButtonElement>;
  disabled?: boolean;
  type?: 'button' | 'submit' | 'reset';
  style?: CSSProperties;
  small?: boolean;
  'aria-label'?: string;
}

export function FButton({
  variant = 'primary', children, onClick, disabled, type = 'button', style, small, 'aria-label': ariaLabel,
}: FButtonProps) {
  const base: CSSProperties = {
    padding: small ? '6px 12px' : '10px 18px',
    borderRadius: FIELD.radius,
    fontFamily: FIELD.fontSans,
    fontSize: small ? 12 : 14,
    fontWeight: 600,
    cursor: disabled ? 'not-allowed' : 'pointer',
    opacity: disabled ? 0.45 : 1,
    transition: 'background 0.12s, border-color 0.12s',
    whiteSpace: 'nowrap',
  };
  const variants: Record<BigBoardButtonVariant, CSSProperties> = {
    primary: { background: FIELD.accent, border: `1px solid ${FIELD.accent}`, color: FIELD.accentInk },
    ghost: { background: 'transparent', border: `1px solid ${FIELD.lineHi}`, color: FIELD.inkBody },
    destructive: { background: 'transparent', border: `1px solid ${FIELD.bad}`, color: FIELD.bad },
  };
  return (
    <button type={type} aria-label={ariaLabel} onClick={onClick} disabled={disabled} style={{ ...base, ...variants[variant], ...style }}>
      {children}
    </button>
  );
}
