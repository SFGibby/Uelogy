'use client';
// Dropdown that sets ?st= on the URL. A dropdown, not a button row: there are too many states for buttons.
import { useParamPush } from './WindowBar';
import { BIGBOARD } from '../../../lib/sales-ops/reporting-design';

export default function StateSelect({ value, options, unit = 'signed' }: { value: string; options: { code: string; signed: number; label?: string }[]; unit?: string }) {
  const push = useParamPush();
  return (
    <select
      aria-label="State"
      value={value}
      onChange={e => push({ st: e.target.value === 'all' ? null : e.target.value })}
      style={{
        padding: '5px 8px', background: BIGBOARD.surface, border: `1px solid ${value === 'all' ? BIGBOARD.lineHi : BIGBOARD.ink}`,
        borderRadius: BIGBOARD.radius, fontFamily: BIGBOARD.fontSans, fontSize: 13, color: BIGBOARD.ink, minWidth: 150,
      }}
    >
      <option value="all">All states</option>
      {options.map(o => <option key={o.code} value={o.code}>{o.label ?? o.code} ({o.signed.toLocaleString('en-US')} {o.signed === 1 && unit.endsWith('s') ? unit.slice(0, -1) : unit})</option>)}
    </select>
  );
}
