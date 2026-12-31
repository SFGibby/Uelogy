'use client';

import type { FilterState } from './types';
import ZipGroupHelp from './ZipGroupHelp';

const MONO = 'var(--font-gibson-mono), ui-monospace, monospace';
const DISPLAY = 'var(--font-gibson-display), "Archivo Black", Impact, sans-serif';

const SUBTLE = '#CED3E8';
const MUTED = '#8B91B5';
const SUN = '#FAD646';

interface Props {
  filter: FilterState;
  onChange: (patch: Partial<FilterState>) => void;
  meta?: string | null;
}

export default function Breadcrumb({ filter, onChange, meta }: Props) {
  const items: Array<{ label: string; onClick: (() => void) | null }> = [];
  if (filter.stateAbbr) items.push({ label: filter.stateAbbr, onClick: filter.zip3 ? () => onChange({ zip3: null, level: 'STATE' }) : () => onChange({ stateAbbr: null, zip3: null, level: 'US' }) });
  if (filter.zip3) items.push({ label: `Zip Group ${filter.zip3}XX`, onClick: null });
  if (items.length === 0) return null;

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 20px', fontFamily: MONO, fontSize: 12, color: MUTED, letterSpacing: '0.08em' }}>
      {items.map((it, i) => (
        <span key={i} style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
          {i > 0 && <span style={{ color: MUTED }}>&rsaquo;</span>}
          {it.onClick ? (
            <button
              onClick={it.onClick}
              style={{ background: 'transparent', border: 0, color: SUN, cursor: 'pointer', fontFamily: DISPLAY, fontSize: 12, letterSpacing: '0.14em', textTransform: 'uppercase', padding: 0 }}
            >
              {it.label}
            </button>
          ) : (
            <span style={{ color: SUBTLE, fontFamily: DISPLAY, fontSize: 12, letterSpacing: '0.14em', textTransform: 'uppercase' }}>
              {it.label}
            </span>
          )}
        </span>
      ))}
      {meta && (
        <span style={{ color: MUTED, fontFamily: MONO, fontSize: 11, letterSpacing: '0.12em', textTransform: 'uppercase' }}>
          · {meta}
        </span>
      )}
      {filter.stateAbbr && (
        <span style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: 8, color: MUTED, fontFamily: MONO, fontSize: 11, letterSpacing: '0.12em', textTransform: 'uppercase' }}>
          {filter.zip3 ? 'ZIP codes' : 'Numbers = Zip Groups'}
          <ZipGroupHelp align="right" />
        </span>
      )}
    </div>
  );
}
