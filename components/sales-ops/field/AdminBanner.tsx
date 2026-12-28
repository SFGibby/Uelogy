'use client';

// Plot / announcement banner and notices bell, shown in the Plot chrome
// (FieldLayoutShell). The banner is the newest live announcement for the
// current person's role that they have not closed; closing it adds them to
// seenBy. The bell lists the current person's notices with an unread count.

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { FIELD } from '../../../lib/sales-ops/reporting-design';
import { useField } from './FieldStore';
import { useActor } from './Actor';
import { CloseX } from './ui';
import { dayLabel, timeOf } from '../../../lib/sales-ops/field/labels';
import { isLive } from './AdminAnnouncements';

// Old links pointed at a page that is now the Admin tab.
const fixLink = (href: string) => href.replace(/^\/sales-ops\/plot\/admin\b/, '/sales-ops/plot/team');

export function AnnouncementBanner() {
  const { state, update, now } = useField();
  const [me] = useActor();
  const user = state.users.find(u => u.id === me);
  if (!user) return null;
  const a = state.announcements
    .filter(x => isLive(x, now) && (x.audience === 'everyone' || x.audience === user.role) && !x.seenBy.includes(me))
    .sort((x, y) => y.at.localeCompare(x.at))[0];
  if (!a) return null;
  const close = () => update(s => ({ ...s, announcements: s.announcements.map(x => x.id === a.id && !x.seenBy.includes(me) ? { ...x, seenBy: [...x.seenBy, me] } : x) }));
  return (
    <div role="status" style={{ display: 'flex', gap: 12, alignItems: 'flex-start', background: FIELD.accentBg, borderBottom: `1px solid ${FIELD.lineHi}`, borderLeft: `3px solid ${FIELD.accent}`, padding: '10px 12px 10px 16px' }}>
      <div style={{ flex: 1, minWidth: 0, fontSize: 14, lineHeight: 1.45 }}>
        <span style={{ fontWeight: 700, color: FIELD.accent, marginRight: 8 }}>{a.title}</span>
        <span style={{ color: FIELD.inkBody }}>{a.body}</span>
      </div>
      <CloseX onClick={close} />
    </div>
  );
}

export function NoticesBell() {
  const { state, update } = useField();
  const [me] = useActor();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const mine = state.notices.filter(n => n.userId === me).sort((a, b) => b.at.localeCompare(a.at));
  const unread = mine.filter(n => !n.read).length;

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  const markRead = (ids: string[]) => update(s => ({ ...s, notices: s.notices.map(n => ids.includes(n.id) && !n.read ? { ...n, read: true } : n) }));

  return (
    <div ref={box} style={{ position: 'relative' }}>
      <button type="button" aria-label={unread ? `Notices, ${unread} unread` : 'Notices'} aria-expanded={open} onClick={() => setOpen(o => !o)}
        style={{ position: 'relative', width: 34, height: 34, display: 'grid', placeItems: 'center', background: 'none', border: `1px solid ${open ? FIELD.accent : FIELD.lineHi}`, color: unread ? FIELD.accent : FIELD.inkMuted, cursor: 'pointer' }}>
        <svg viewBox="0 0 20 20" width={18} height={18} aria-hidden><path d="M5 14V9a5 5 0 0 1 10 0v5l1.5 2h-13zM8.5 17.5a1.6 1.6 0 0 0 3 0" fill="none" stroke="currentColor" strokeWidth={1.5} /></svg>
        {unread > 0 && (
          <span style={{ position: 'absolute', top: -6, right: -6, minWidth: 17, height: 17, padding: '0 4px', background: FIELD.accent, color: FIELD.accentInk, fontFamily: FIELD.fontMono, fontSize: 11, fontWeight: 700, display: 'grid', placeItems: 'center', boxSizing: 'border-box' }}>{unread}</span>
        )}
      </button>
      {open && (
        <div style={{ position: 'absolute', right: 0, top: 40, width: 'min(340px, calc(100vw - 24px))', maxHeight: 420, overflowY: 'auto', background: FIELD.surface, border: `1px solid ${FIELD.lineHi}`, boxShadow: FIELD.shadowDrawer, zIndex: 220 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', borderBottom: `1px solid ${FIELD.line}` }}>
            <span style={{ fontWeight: 600, fontSize: 14 }}>Notices</span>
            {unread > 0 && <button type="button" onClick={() => markRead(mine.map(n => n.id))} style={{ background: 'none', border: 0, color: FIELD.accent, fontFamily: FIELD.fontSans, fontSize: 12, cursor: 'pointer' }}>Mark all read</button>}
          </div>
          {mine.length === 0 ? <div style={{ padding: 16, fontSize: 13, color: FIELD.inkSubtle }}>Nothing for you right now.</div> : mine.map(n => (
            <div key={n.id} style={{ display: 'flex', gap: 10, padding: '10px 14px', borderBottom: `1px solid ${FIELD.lineLight}`, background: n.read ? 'transparent' : FIELD.surfaceSub }}>
              <span aria-hidden style={{ width: 6, height: 6, marginTop: 7, flexShrink: 0, background: n.read ? 'transparent' : FIELD.accent }} />
              <div style={{ flex: 1, minWidth: 0 }}>
                {n.link ? (
                  <Link href={fixLink(n.link)} onClick={() => { markRead([n.id]); setOpen(false); }} style={{ color: FIELD.ink, fontSize: 13, textDecoration: 'none' }}>{n.text}</Link>
                ) : <span style={{ fontSize: 13 }}>{n.text}</span>}
                <div style={{ fontSize: 11, color: FIELD.inkMuted, marginTop: 2 }}>{dayLabel(n.at)} {timeOf(n.at)}</div>
              </div>
              {!n.read && <button type="button" onClick={() => markRead([n.id])} style={{ background: 'none', border: 0, color: FIELD.inkMuted, fontFamily: FIELD.fontSans, fontSize: 12, cursor: 'pointer', alignSelf: 'flex-start', whiteSpace: 'nowrap' }}>Mark read</button>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
