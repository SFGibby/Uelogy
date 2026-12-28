'use client';

// Plot inner chrome, Theodolite style.
// Desktop: one masthead row of hairline cells (brand, date, today's live
// counts, sections with a line glyph and a sun underline on the active one).
// Phones: a thin top line, then a dock pinned to the bottom with the four
// sections a rep lives in and a More sheet for the rest.
// Sections use next/link so the in-memory store survives tab changes.
// Under the masthead: the live announcement banner; next to the name picker:
// the notices bell (both in AdminBanner.tsx).

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { FIELD } from '../../../lib/sales-ops/reporting-design';
import { ActorPicker } from '../../../components/sales-ops/field/Actor';
import { AnnouncementBanner, NoticesBell } from '../../../components/sales-ops/field/AdminBanner';
import { FieldStoreProvider, useField } from '../../../components/sales-ops/field/FieldStore';
import { useIsNarrow } from '../../../components/sales-ops/useBreakpoint';
import { dayKey } from '../../../lib/sales-ops/field/mock-data';

type TabId = 'today' | 'canvass' | 'dialer' | 'calendar' | 'my-day' | 'deals' | 'campaigns' | 'team';

const TABS: { id: TabId; label: string; href: string }[] = [
  { id: 'today',     label: 'Today',     href: '/sales-ops/plot' },
  { id: 'canvass',   label: 'Canvass',   href: '/sales-ops/plot/canvass' },
  { id: 'dialer',    label: 'Dialer',    href: '/sales-ops/plot/dialer' },
  { id: 'calendar',  label: 'Calendar',  href: '/sales-ops/plot/calendar' },
  { id: 'my-day',    label: 'My day',    href: '/sales-ops/plot/my-day' },
  { id: 'deals',     label: 'Deals',     href: '/sales-ops/plot/deals' },
  { id: 'campaigns', label: 'Campaigns', href: '/sales-ops/plot/campaigns' },
  { id: 'team',      label: 'Admin',     href: '/sales-ops/plot/team' },
];
const DOCK: TabId[] = ['today', 'canvass', 'dialer', 'my-day'];

// 1.5px line pictograms, one per section.
function Glyph({ id, size = 18 }: { id: TabId | 'more'; size?: number }) {
  const p = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.5 } as const;
  return (
    <svg viewBox="0 0 20 20" width={size} height={size} aria-hidden style={{ flexShrink: 0 }}>
      {id === 'today' && (<><circle cx={10} cy={10} r={6} {...p} /><path d="M10 6v4l3 2" {...p} /></>)}
      {id === 'canvass' && (<><path d="M3 10h14" {...p} /><rect x={4} y={4} width={4} height={4} {...p} /><rect x={12} y={4} width={4} height={4} {...p} /><rect x={4} y={12} width={4} height={4} {...p} /><rect x={12} y={12} width={4} height={4} fill="currentColor" /></>)}
      {id === 'dialer' && <path d="M4 4h4l1 4-2 1a8 8 0 0 0 4 4l1-2 4 1v4h-2A12 12 0 0 1 4 6z" {...p} />}
      {id === 'my-day' && <path d="M3 16h14M5 16V9M9 16V5M13 16v-5M17 16V8" {...p} />}
      {id === 'calendar' && <path d="M3 5h14v12H3zM3 9h14M7 3v4M13 3v4" {...p} />}
      {id === 'deals' && <path d="M3 10h3M8 10h3M13 10h4M6 7v6M11 7v6" {...p} />}
      {id === 'campaigns' && <path d="M3 17V3M3 5h12l-3 4 3 4H3" {...p} />}
      {id === 'team' && (<><circle cx={7} cy={7} r={2.5} {...p} /><circle cx={14} cy={8} r={2} {...p} /><path d="M2 16c1-3 3-4 5-4s4 1 5 4M12 15c.5-2 1.5-3 3-3s2.5 1 3 3" {...p} /></>)}
      {id === 'more' && <path d="M4 6h12M4 10h12M4 14h12" {...p} />}
    </svg>
  );
}

function SyncBadge() {
  const { mode, health } = useField();
  const shared = mode === 'shared';
  const color = !shared ? FIELD.warn : health === 'error' ? FIELD.bad : health === 'saving' ? FIELD.inkSubtle : FIELD.good;
  const label = !shared ? 'This device only' : health === 'error' ? 'Not saved, retrying' : health === 'saving' ? 'Saving' : 'Shared, saved';
  const title = shared
    ? 'Everything here is shared with everyone who opens PLOT. Other people\'s changes show up within about 15 seconds.'
    : 'Shared saving is not set up yet, so entries stay in this browser only.';
  return (
    <span title={title} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: FIELD.inkMuted, whiteSpace: 'nowrap' }}>
      <span style={{ width: 6, height: 6, background: color }} />
      {label}
    </span>
  );
}

function ResetButton() {
  const { reset, mode } = useField();
  const [busy, setBusy] = useState(false);
  const msg = mode === 'shared'
    ? 'Reset PLOT for everyone? All knocks, homes, calls, visits and edits from every user are cleared and the demo data comes back.'
    : 'Reset PLOT to fresh demo data? Your knocks, calls and edits will be cleared.';
  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => { if (!window.confirm(msg)) return; setBusy(true); await reset(); setBusy(false); }}
      style={{ background: 'none', border: 0, padding: 0, color: FIELD.inkMuted, fontFamily: FIELD.fontSans, fontSize: 12, cursor: 'pointer', textDecoration: 'underline', textUnderlineOffset: 3, whiteSpace: 'nowrap' }}
    >
      {busy ? 'Resetting' : 'Reset demo'}
    </button>
  );
}

// Today's doors, sets and sold across the team, live from the store.
function LiveCounts() {
  const { state, today } = useField();
  const t = dayKey(today);
  const status = new Map(state.doorStatuses.map(s => [s.id, s]));
  const ks = state.knocks.filter(k => !k.undoneAt && dayKey(new Date(k.at)) === t);
  const sets = ks.filter(k => status.get(k.statusId)?.action === 'book').length;
  const talked = ks.filter(k => status.get(k.statusId)?.countsAsContact).length;
  const cell = (n: number, k: string) => (
    <>
      <span style={{ fontFamily: FIELD.fontMono, fontSize: 18, color: FIELD.accent, fontVariantNumeric: 'tabular-nums' }}>{n}</span>
      <span style={{ fontSize: 12, color: FIELD.inkMuted, marginRight: 14 }}>{k}</span>
    </>
  );
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, auto auto)', alignItems: 'baseline', columnGap: 6 }}>
      {cell(ks.length, 'doors')}{cell(talked, 'talked')}{cell(sets, 'sets')}
    </div>
  );
}

// Plot-wide CSS the inline styles can't do: quiet scrollbars, and a masthead
// that fits all eight sections on a laptop (counts drop first, then glyphs).
const PLOT_CSS = `
.plot-root { scrollbar-color: ${FIELD.lineHi} transparent; scrollbar-width: thin; }
.plot-root *::-webkit-scrollbar { width: 6px; height: 6px; }
.plot-root *::-webkit-scrollbar-thumb { background: ${FIELD.lineHi}; border-radius: 3px; }
.plot-root *::-webkit-scrollbar-track { background: transparent; }
.plot-nav { scrollbar-width: none; }
.plot-nav::-webkit-scrollbar { display: none; }
@media (max-width: 1280px) { .plot-counts { display: none !important; } }
@media (max-width: 1100px) { .plot-glyph { display: none !important; } .plot-tab { padding: 0 9px !important; } }
`;

function Loading() {
  return <div style={{ padding: 40, textAlign: 'center', color: FIELD.inkSubtle, fontSize: 13 }}>Loading PLOT</div>;
}

export default function FieldLayoutShell({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? '';
  const narrow = useIsNarrow();
  const active = TABS.slice(1).find(t => pathname.startsWith(t.href))?.id ?? 'today';

  return (
    <FieldStoreProvider fallback={<Shell narrow={narrow} active={active} ready={false}><Loading /></Shell>}>
      <Shell narrow={narrow} active={active} ready>{children}</Shell>
    </FieldStoreProvider>
  );
}

function useDate() {
  const [d, setD] = useState('');
  useEffect(() => {
    setD(new Date().toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short' }));
  }, []);
  return d;
}

function Shell({ narrow, active, ready, children }: { narrow: boolean; active: TabId; ready: boolean; children: ReactNode }) {
  const date = useDate();
  const [more, setMore] = useState(false);
  const pathname = usePathname();
  useEffect(() => { setMore(false); }, [pathname]);
  // Lift the Sales Ops chat button above the phone dock.
  useEffect(() => {
    if (!narrow) return;
    const r = document.documentElement.style;
    r.setProperty('--chat-lift', 'calc(80px + env(safe-area-inset-bottom))');
    return () => { r.removeProperty('--chat-lift'); };
  }, [narrow]);

  const css = <style dangerouslySetInnerHTML={{ __html: PLOT_CSS }} />;
  const root = { background: FIELD.paper, color: FIELD.ink, fontFamily: FIELD.fontSans, minHeight: 'calc(100vh - 55px)', colorScheme: 'dark', accentColor: FIELD.accent } as const;
  const cellBorder = `1px solid ${FIELD.lineHi}`;

  if (!narrow) {
    return (
      <div className="plot-root" style={root}>
        {css}
        <header style={{ display: 'grid', gridTemplateColumns: 'auto auto minmax(0, 1fr) auto', borderBottom: cellBorder, position: 'sticky', top: 0, zIndex: 40, background: FIELD.paper }}>
          <div style={{ padding: '10px 24px', borderRight: cellBorder, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 1 }}>
            <span style={{ fontWeight: 700, fontSize: 20, letterSpacing: '0.06em', lineHeight: 1.1 }}>PLOT</span>
            <span style={{ fontSize: 12, color: FIELD.inkMuted, minHeight: 15, whiteSpace: 'nowrap' }}>{date}</span>
          </div>
          <div className="plot-counts" style={{ padding: '12px 20px', borderRight: cellBorder, display: 'flex', alignItems: 'center' }}>
            {ready ? <LiveCounts /> : null}
          </div>
          <nav className="plot-nav" style={{ display: 'flex', alignItems: 'stretch', paddingLeft: 8, overflowX: 'auto', minWidth: 0 }}>
            {TABS.map(t => {
              const on = t.id === active;
              return (
                <Link
                  key={t.id}
                  href={t.href}
                  aria-current={on ? 'page' : undefined}
                  className="plot-tab"
                  style={{
                    position: 'relative', display: 'flex', alignItems: 'center', gap: 6, padding: '0 11px',
                    color: on ? FIELD.ink : FIELD.inkBody, textDecoration: 'none', fontSize: 14, whiteSpace: 'nowrap',
                    boxShadow: on ? `inset 0 -2px 0 ${FIELD.accent}` : undefined,
                  }}
                >
                  <span className="plot-glyph" style={{ color: on ? FIELD.accent : FIELD.inkMuted, display: 'inline-flex' }}><Glyph id={t.id} /></span>
                  {t.label}
                </Link>
              );
            })}
          </nav>
          <div style={{ padding: '10px 18px', borderLeft: cellBorder, display: 'flex', flexDirection: 'column', alignItems: 'flex-end', justifyContent: 'center', gap: 4 }}>
            {ready && <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}><NoticesBell /><ActorPicker /></div>}
            {ready && <SyncBadge />}
            {ready && <ResetButton />}
          </div>
        </header>
        {ready && <AnnouncementBanner />}
        <div style={{ maxWidth: FIELD.contentMaxW, margin: '0 auto', padding: '24px 32px 64px' }}>
          {children}
        </div>
      </div>
    );
  }

  const tab = TABS.find(t => t.id === active)!;
  return (
    <div className="plot-root" style={root}>
      {css}
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, padding: '12px 16px 10px', borderBottom: cellBorder, whiteSpace: 'nowrap' }}>
        <span style={{ fontWeight: 700, fontSize: 16, letterSpacing: '0.06em' }}>PLOT</span>
        <span style={{ fontSize: 13, color: FIELD.inkMuted }}>{tab.label}</span>
        <span style={{ marginLeft: 'auto' }}>{ready && <SyncBadge />}</span>
        {ready && <span style={{ alignSelf: 'center' }}><NoticesBell /></span>}
      </div>
      {ready && <AnnouncementBanner />}
      <div style={{ padding: '16px 12px calc(96px + env(safe-area-inset-bottom))' }}>
        {children}
      </div>

      {more && (
        <div onClick={() => setMore(false)} style={{ position: 'fixed', inset: 0, zIndex: 150, background: 'rgba(5,7,18,0.6)' }}>
          <div onClick={e => e.stopPropagation()} style={{ position: 'absolute', left: 0, right: 0, bottom: 'calc(64px + env(safe-area-inset-bottom))', background: FIELD.surface, borderTop: cellBorder }}>
            {TABS.filter(t => !DOCK.includes(t.id)).map(t => (
              <Link
                key={t.id}
                href={t.href}
                aria-current={t.id === active ? 'page' : undefined}
                style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '16px 20px', borderBottom: `1px solid ${FIELD.line}`, color: t.id === active ? FIELD.accent : FIELD.ink, textDecoration: 'none', fontSize: 17 }}
              >
                <Glyph id={t.id} size={20} />{t.label}
              </Link>
            ))}
            {ready && <div style={{ padding: '14px 20px 0', display: 'flex', alignItems: 'center', gap: 10, fontSize: 14, color: FIELD.inkSubtle }}>You are <ActorPicker /></div>}
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '14px 20px' }}>
              {ready && <SyncBadge />}
              {ready && <ResetButton />}
            </div>
          </div>
        </div>
      )}
      <nav style={{ position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 160, background: FIELD.paper, borderTop: cellBorder, paddingBottom: 'env(safe-area-inset-bottom)', display: 'grid', gridTemplateColumns: `repeat(${DOCK.length + 1}, 1fr)` }}>
        {DOCK.map(id => {
          const t = TABS.find(x => x.id === id)!;
          const on = id === active;
          return (
            <Link key={id} href={t.href} aria-label={t.label} aria-current={on ? 'page' : undefined} style={dockStyle(on)}>
              <Glyph id={id} size={20} />
              <span style={{ fontSize: 11 }}>{t.label}</span>
            </Link>
          );
        })}
        <button type="button" aria-label="More sections" aria-expanded={more} onClick={() => setMore(m => !m)} style={{ ...dockStyle(more || !DOCK.includes(active)), background: 'none', border: 0, fontFamily: FIELD.fontSans, cursor: 'pointer' }}>
          <Glyph id="more" size={20} />
          <span style={{ fontSize: 11 }}>More</span>
        </button>
      </nav>
    </div>
  );
}

function dockStyle(on: boolean) {
  return {
    height: 64, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4,
    color: on ? FIELD.accent : FIELD.inkMuted, textDecoration: 'none',
    boxShadow: on ? `inset 0 2px 0 ${FIELD.accent}` : undefined,
  } as const;
}
