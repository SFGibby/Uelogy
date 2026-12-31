// Shown where a page would otherwise draw made-up numbers. Sales Ops shows
// real data or nothing (Sam 2026-12-30: all mock data off the site for now).

import { BIGBOARD } from '../../../lib/sales-ops/reporting-design';

export default function AwaitingData({ title, lines, dark }: { title: string; lines: string[]; dark?: boolean }) {
  const ink = dark ? '#FFFFFF' : BIGBOARD.ink;
  const sub = dark ? '#CED3E8' : BIGBOARD.inkSubtle;
  return (
    <div style={{
      border: `1px dashed ${dark ? 'rgba(206,211,232,0.35)' : BIGBOARD.lineHi}`, borderRadius: 12,
      background: dark ? 'rgba(255,255,255,0.03)' : BIGBOARD.surface, padding: '28px 28px 24px', maxWidth: 760,
      fontFamily: dark ? 'var(--font-gibson-sans), system-ui, sans-serif' : BIGBOARD.fontSans,
    }}>
      <div style={{ fontSize: 16, fontWeight: 700, color: ink, marginBottom: 8 }}>{title}</div>
      {lines.map(l => <p key={l} style={{ margin: '0 0 6px', fontSize: 14, lineHeight: 1.5, color: sub }}>{l}</p>)}
    </div>
  );
}
