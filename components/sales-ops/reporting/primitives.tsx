'use client';

// Big Board primitive components
// All visual language comes from the WIN card mocks and blitz planner design system.
// Light paper background, blue accent, hairline borders, monospace numerics.

import type { ReactNode, CSSProperties, MouseEventHandler } from 'react';
import { BIGBOARD } from '../../../lib/sales-ops/reporting-design';
import type { BigBoardChipVariant, BigBoardButtonVariant } from '../../../lib/sales-ops/reporting-design';

// ---------------------------------------------------------------------------
// BBCard
// ---------------------------------------------------------------------------

export interface BBCardProps {
  title?: ReactNode;
  titleRight?: ReactNode;
  accentTop?: string; // color string; if set, draws a 4px top border in that color
  children: ReactNode;
  style?: CSSProperties;
  bodyStyle?: CSSProperties;
  noPad?: boolean;
}

export function BBCard({ title, titleRight, accentTop, children, style, bodyStyle, noPad }: BBCardProps) {
  return (
    <div
      style={{
        background: BIGBOARD.surface,
        border: `1px solid ${BIGBOARD.lineHi}`,
        borderRadius: BIGBOARD.radiusCard,
        boxShadow: BIGBOARD.shadowCard,
        overflow: 'hidden',
        ...(accentTop ? { borderTop: `4px solid ${accentTop}` } : {}),
        ...style,
      }}
    >
      {title != null && (
        <div
          style={{
            padding: '11px 16px',
            borderBottom: `1px solid ${BIGBOARD.line}`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <div
            style={{
              fontFamily: BIGBOARD.fontSans,
              fontSize: 14,
              fontWeight: 700,
              color: BIGBOARD.ink,
              letterSpacing: 0,
            }}
          >
            {title}
          </div>
          {titleRight != null && (
            <div style={{ fontFamily: BIGBOARD.fontSans, fontSize: 13, color: BIGBOARD.inkBody }}>
              {titleRight}
            </div>
          )}
        </div>
      )}
      <div style={noPad ? bodyStyle : { padding: '14px 16px', ...bodyStyle }}>
        {children}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// BBStatTile  (Colten's .stile pattern)
// ---------------------------------------------------------------------------

export interface BBStatTileProps {
  label: string;
  value: ReactNode;
  delta?: ReactNode; // optional chip/badge below the value
  accent?: boolean;  // blue-tinted bg
  style?: CSSProperties;
}

export function BBStatTile({ label, value, delta, accent, style }: BBStatTileProps) {
  return (
    <div
      style={{
        background: accent ? BIGBOARD.chipBg.acc : BIGBOARD.surface,
        border: `1px solid ${accent ? BIGBOARD.accentAlt : BIGBOARD.lineHi}`,
        borderRadius: BIGBOARD.radiusCard,
        padding: '12px 16px',
        display: 'flex',
        flexDirection: 'column',
        gap: 4,
        minWidth: 110,
        ...style,
      }}
    >
      <span
        style={{
          fontFamily: BIGBOARD.fontSans,
          fontSize: 11,
          color: BIGBOARD.inkBody,
          letterSpacing: '0.03em',
          textTransform: 'uppercase',
          fontWeight: 600,
        }}
      >
        {label}
      </span>
      <span
        style={{
          fontFamily: BIGBOARD.fontMono,
          fontSize: 26,
          fontWeight: 700,
          color: BIGBOARD.ink,
          lineHeight: 1.1,
        }}
      >
        {value}
      </span>
      {delta != null && (
        <div style={{ marginTop: 2 }}>
          {delta}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// BBTable
// ---------------------------------------------------------------------------

export interface BBTableProps {
  headers: Array<{ label: ReactNode; align?: 'left' | 'right' | 'center'; mono?: boolean }>;
  rows: Array<{
    cells: Array<ReactNode>;
    isTotal?: boolean;
    onClick?: MouseEventHandler<HTMLTableRowElement>;
  }>;
  style?: CSSProperties;
  compact?: boolean;
}

export function BBTable({ headers, rows, style, compact }: BBTableProps) {
  const pad = compact ? '5px 8px' : '7px 10px';
  const fontSize = compact ? 13 : 14;

  // Wide tables scroll sideways inside their card on phones.
  return (
    <div style={{ overflowX: 'auto', maxWidth: '100%' }}>
    <table
      style={{
        width: '100%',
        borderCollapse: 'collapse',
        fontFamily: BIGBOARD.fontSans,
        fontSize,
        ...style,
      }}
    >
      <thead>
        <tr>
          {headers.map((h, i) => (
            <th
              key={i}
              style={{
                textAlign: h.align ?? (i === 0 ? 'left' : 'right'),
                padding: compact ? '5px 8px' : '6px 10px',
                borderBottom: `1.5px solid ${BIGBOARD.ink}`,
                fontFamily: h.mono ? BIGBOARD.fontMono : BIGBOARD.fontSans,
                fontSize: 13,
                fontWeight: 700,
                color: BIGBOARD.inkBody,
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
            style={{
              background: row.isTotal ? BIGBOARD.surfaceSub : undefined,
              cursor: row.onClick ? 'pointer' : undefined,
            }}
          >
            {row.cells.map((cell, ci) => (
              <td
                key={ci}
                style={{
                  textAlign: headers[ci]?.align ?? (ci === 0 ? 'left' : 'right'),
                  padding: pad,
                  borderBottom: row.isTotal
                    ? 'none'
                    : `1px solid ${BIGBOARD.line}`,
                  borderTop: row.isTotal ? `1.5px solid ${BIGBOARD.ink}` : undefined,
                  fontFamily: headers[ci]?.mono ? BIGBOARD.fontMono : BIGBOARD.fontSans,
                  fontWeight: row.isTotal ? 700 : undefined,
                  color: BIGBOARD.ink,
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
    </div>
  );
}

// ---------------------------------------------------------------------------
// BBChip
// ---------------------------------------------------------------------------

export interface BBChipProps {
  variant: BigBoardChipVariant;
  children: ReactNode;
  style?: CSSProperties;
}

export function BBChip({ variant, children, style }: BBChipProps) {
  return (
    <span
      style={{
        display: 'inline-block',
        fontFamily: BIGBOARD.fontSans,
        fontSize: 12,
        fontWeight: 600,
        padding: '2px 8px',
        borderRadius: 999,
        background: BIGBOARD.chipBg[variant],
        color: BIGBOARD.chipText[variant],
        border: `1px solid ${BIGBOARD.line}`,
        whiteSpace: 'nowrap',
        ...style,
      }}
    >
      {children}
    </span>
  );
}

// ---------------------------------------------------------------------------
// BBTabStrip  (pill tabs, Big Board style)
// ---------------------------------------------------------------------------

export interface BBTabStripProps {
  tabs: Array<{ id: string; label: string }>;
  activeId: string;
  onSelect: (id: string) => void;
  style?: CSSProperties;
}

export function BBTabStrip({ tabs, activeId, onSelect, style }: BBTabStripProps) {
  return (
    <div
      style={{
        display: 'inline-flex',
        border: `1px solid ${BIGBOARD.lineHi}`,
        borderRadius: BIGBOARD.radiusMini,
        overflow: 'hidden',
        ...style,
      }}
    >
      {tabs.map((tab, i) => {
        const active = tab.id === activeId;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onSelect(tab.id)}
            style={{
              border: 'none',
              borderLeft: i > 0 ? `1px solid ${BIGBOARD.lineHi}` : 'none',
              background: BIGBOARD.surface,
              color: active ? BIGBOARD.accent : BIGBOARD.inkBody,
              boxShadow: active ? `inset 0 -3px 0 ${BIGBOARD.accent}` : 'none',
              fontFamily: BIGBOARD.fontSans,
              fontSize: 14,
              fontWeight: active ? 700 : 400,
              padding: '7px 16px',
              cursor: 'pointer',
              transition: 'background 0.12s, color 0.12s',
              whiteSpace: 'nowrap',
            }}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// BBLinkTabStrip  (pill tabs that navigate, using <a> tags)
// ---------------------------------------------------------------------------

export interface BBLinkTabStripProps {
  tabs: Array<{ id: string; label: string; href: string; flag?: string }>;
  activeId: string;
  style?: CSSProperties;
}

export function BBLinkTabStrip({ tabs, activeId, style }: BBLinkTabStripProps) {
  return (
    <div
      style={{
        display: 'inline-flex',
        border: `1px solid ${BIGBOARD.lineHi}`,
        borderRadius: BIGBOARD.radiusMini,
        overflow: 'hidden',
        ...style,
      }}
    >
      {tabs.map((tab, i) => {
        const active = tab.id === activeId;
        return (
          <a
            key={tab.id}
            href={tab.href}
            style={{
              display: 'block',
              borderLeft: i > 0 ? `1px solid ${BIGBOARD.lineHi}` : 'none',
              background: BIGBOARD.surface,
              color: active ? BIGBOARD.accent : BIGBOARD.inkBody,
              boxShadow: active ? `inset 0 -3px 0 ${BIGBOARD.accent}` : 'none',
              fontFamily: BIGBOARD.fontSans,
              fontSize: 14,
              fontWeight: active ? 700 : 400,
              padding: '7px 16px',
              textDecoration: 'none',
              cursor: 'pointer',
              whiteSpace: 'nowrap',
            }}
          >
            {tab.label}
            {tab.flag && (
              <span
                title={tab.flag}
                style={{ marginLeft: 6, padding: '1px 6px', borderRadius: 999, fontSize: 10, fontWeight: 700, letterSpacing: '0.04em', textTransform: 'uppercase', verticalAlign: 2, background: '#FDEFC8', color: '#8A5A00', border: '1px solid #F0D58A' }}
              >
                Not ready
              </span>
            )}
          </a>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// BBButton
// ---------------------------------------------------------------------------

export interface BBButtonProps {
  variant?: BigBoardButtonVariant;
  children: ReactNode;
  onClick?: MouseEventHandler<HTMLButtonElement>;
  disabled?: boolean;
  type?: 'button' | 'submit' | 'reset';
  style?: CSSProperties;
  small?: boolean;
  'aria-label'?: string;
}

export function BBButton({
  variant = 'primary',
  children,
  onClick,
  disabled,
  type = 'button',
  style,
  small,
  'aria-label': ariaLabel,
}: BBButtonProps) {
  const pad = small ? '5px 12px' : '8px 18px';
  const fontSize = small ? 12 : 14;

  const base: CSSProperties = {
    padding: pad,
    borderRadius: BIGBOARD.radius,
    fontFamily: BIGBOARD.fontSans,
    fontSize,
    fontWeight: 600,
    cursor: disabled ? 'not-allowed' : 'pointer',
    opacity: disabled ? 0.5 : 1,
    transition: 'background 0.12s, border-color 0.12s',
    whiteSpace: 'nowrap',
  };

  const variants: Record<BigBoardButtonVariant, CSSProperties> = {
    primary: {
      background: BIGBOARD.accent,
      border: `1px solid ${BIGBOARD.accent}`,
      color: '#ffffff',
    },
    ghost: {
      background: 'transparent',
      border: `1px solid ${BIGBOARD.lineHi}`,
      color: BIGBOARD.inkBody,
    },
    destructive: {
      background: 'transparent',
      border: `1px solid ${BIGBOARD.bad}`,
      color: BIGBOARD.bad,
    },
  };

  return (
    <button
      type={type}
      aria-label={ariaLabel}
      onClick={onClick}
      disabled={disabled}
      style={{ ...base, ...variants[variant], ...style }}
    >
      {children}
    </button>
  );
}

// ---------------------------------------------------------------------------
// BBHelpIcon
// ---------------------------------------------------------------------------

export interface BBHelpIconProps {
  tooltip: string;
  style?: CSSProperties;
}

export function BBHelpIcon({ tooltip, style }: BBHelpIconProps) {
  return (
    <span
      title={tooltip}
      aria-label={tooltip}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: 16,
        height: 16,
        borderRadius: '50%',
        border: `1px solid ${BIGBOARD.lineHi}`,
        background: BIGBOARD.surfaceSub,
        color: BIGBOARD.inkBody,
        fontFamily: BIGBOARD.fontSans,
        fontSize: 10,
        fontWeight: 700,
        cursor: 'default',
        flexShrink: 0,
        ...style,
      }}
    >
      ?
    </span>
  );
}

// ---------------------------------------------------------------------------
// BBDeltaBadge  (the .d.up / .d.dn inline variance from WIN card)
// ---------------------------------------------------------------------------

export interface BBDeltaBadgeProps {
  value: number | string;
  positive?: boolean; // if undefined, infer from sign if numeric
}

export function BBDeltaBadge({ value, positive }: BBDeltaBadgeProps) {
  const numVal = typeof value === 'number' ? value : parseFloat(String(value));
  const isPositive = positive !== undefined ? positive : numVal >= 0;
  const display = typeof value === 'number'
    ? (numVal >= 0 ? `+${numVal}` : String(numVal))
    : String(value);

  return (
    <span
      style={{
        fontFamily: BIGBOARD.fontMono,
        fontSize: 11,
        fontWeight: 700,
        color: isPositive ? BIGBOARD.good : BIGBOARD.bad,
        marginLeft: 5,
      }}
    >
      {display}
    </span>
  );
}

// ---------------------------------------------------------------------------
// BBBulletBar  (actual vs forecast sparkbar, matches .bul pattern in WIN card)
// ---------------------------------------------------------------------------

export interface BBBulletBarProps {
  actual: number;
  forecast: number;
  style?: CSSProperties;
}

export function BBBulletBar({ actual, forecast, style }: BBBulletBarProps) {
  const max = Math.max(actual, forecast, 1) * 1.05;
  const actualPct = Math.min((actual / max) * 100, 100);
  const forecastPct = Math.min((forecast / max) * 100, 100);
  const isAbove = actual >= forecast;

  return (
    <div
      style={{
        position: 'relative',
        height: 10,
        background: BIGBOARD.surfaceSub,
        borderRadius: 2,
        minWidth: 72,
        ...style,
      }}
    >
      <div
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          bottom: 0,
          width: `${actualPct}%`,
          background: isAbove ? BIGBOARD.goodAlt : BIGBOARD.bad,
          borderRadius: 2,
          opacity: 0.75,
        }}
      />
      <div
        style={{
          position: 'absolute',
          left: `${forecastPct}%`,
          top: -3,
          bottom: -3,
          width: 2,
          background: BIGBOARD.ink,
          borderRadius: 1,
          transform: 'translateX(-50%)',
          opacity: 0.6,
        }}
      />
    </div>
  );
}
