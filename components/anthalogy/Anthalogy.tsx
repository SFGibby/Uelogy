'use client';
// Anthalogy: a one-customer pin shop. She has a budget, saves pins to her
// board, finds three golden pins (+$50 each) and sends her picks to Samuel.
//
// Structure borrows from pinboard apps (photo-first tiles, a Save pill on each
// photo, pill filters, a search field, a full-screen pin closeup with "More
// like this", a board with a photo collage cover). The look is our own:
// folio (bookish, oxblood and gilt) or salon (gallery white, black and red).
//
// The phone's fold is part of it: closed shows the cover, opening the phone
// opens the shop. "Open it here instead" works on any phone. Picks, golden
// pins, notes and progress live in localStorage.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import type { Look, Pin, ShopData } from './types';
import s from './anthalogy.module.css';

const KEY = 'anthalogy_v1';
const FOLD_OPEN = '(min-width: 640px) and (min-height: 500px)';
const SPREAD = '(min-width: 900px) and (min-height: 420px)';
const REDUCED = '(prefers-reduced-motion: reduce)';
const QUACK_AFTER_MS = 20_000;

type GoldenId = 'g-board' | 'g-story' | 'g-cover';
const GOLDEN: GoldenId[] = ['g-board', 'g-story', 'g-cover'];
type Cell = { kind: 'pin'; pin: Pin } | { kind: 'golden'; id: GoldenId } | { kind: 'note'; id: string; text: string; sub: string };

// Masonry that reads left to right: each tile goes to the shortest column so far.
function columns<T>(items: T[], n: number, height: (t: T) => number) {
  const cols: { t: T; i: number }[][] = Array.from({ length: n }, () => []);
  const h = Array(n).fill(0);
  items.forEach((t, i) => {
    const k = h.indexOf(Math.min(...h));
    cols[k].push({ t, i });
    h[k] += height(t);
  });
  return cols;
}
const pinH = (p: Pin) => (p.image ? p.h / p.w : 1.25) + 0.28;
const cellH = (c: Cell) => (c.kind === 'pin' ? pinH(c.pin) : c.kind === 'golden' ? 1.05 : 0.95);

interface Saved {
  saved: string[];
  found: GoldenId[];
  notes: string;
  visited: boolean;
  started: boolean;
  quackSeen: boolean;
  sent: boolean;
}
const EMPTY: Saved = { saved: [], found: [], notes: '', visited: false, started: false, quackSeen: false, sent: false };
function load(): Saved {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return EMPTY;
    const v = JSON.parse(raw);
    return { ...EMPTY, ...v, found: (v.found ?? []).filter((g: string) => GOLDEN.includes(g as GoldenId)) };
  } catch {
    return EMPTY;
  }
}
function store(v: Saved) {
  try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* private mode: it just won't remember */ }
}

function useMedia(q: string) {
  const [m, setM] = useState(() => window.matchMedia(q).matches);
  useEffect(() => {
    const mq = window.matchMedia(q);
    const on = () => setM(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [q]);
  return m;
}

const money = (n: number) => `$${n.toLocaleString('en-US')}`;

export default function Anthalogy({ data, look }: { data: ShopData; look: Look }) {
  const [st, setSt] = useState<Saved>(load);
  const update = useCallback((patch: Partial<Saved> | ((p: Saved) => Partial<Saved>)) => {
    setSt(prev => {
      const next = { ...prev, ...(typeof patch === 'function' ? patch(prev) : patch) };
      store(next);
      return next;
    });
  }, []);

  const foldOpen = useMedia(FOLD_OPEN);
  const spread = useMedia(SPREAD);
  const reduced = useMedia(REDUCED);
  const tiny = useMedia('(max-width: 330px)');

  const [phase, setPhase] = useState<'cover' | 'opening' | 'shop'>('cover');
  const [manual, setManual] = useState(false);
  const [filter, setFilter] = useState<string>('All');
  const [query, setQuery] = useState('');
  const [openPin, setOpenPin] = useState<string | null>(null);
  const [view, setView] = useState<'shop' | 'board'>('shop'); // phone: which tab is showing
  const [sending, setSending] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [quack, setQuack] = useState(false);
  const [shake, setShake] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [fallback, setFallback] = useState<string | null>(null);

  const open = useCallback(() => {
    setPhase(p => {
      if (p !== 'cover') return p;
      if (reduced) return 'shop';
      window.setTimeout(() => setPhase('shop'), 1150);
      return 'opening';
    });
  }, [reduced]);

  // Opening the phone opens the shop (once per opening); closing it brings back the cover.
  const wasOpen = useRef(foldOpen);
  useEffect(() => {
    if (foldOpen && !wasOpen.current) open();
    if (!foldOpen && wasOpen.current && !manual) setPhase('cover');
    wasOpen.current = foldOpen;
  }, [foldOpen, manual, open]);
  useEffect(() => {
    if (!foldOpen) return;
    const t = window.setTimeout(open, reduced ? 0 : 1400);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { if (phase === 'shop' && !st.visited) update({ visited: true }); }, [phase, st.visited, update]);

  // The car wash "ad", 20 seconds into her first time in the shop.
  useEffect(() => {
    if (phase !== 'shop' || st.quackSeen) return;
    const t = window.setTimeout(() => setQuack(true), QUACK_AFTER_MS);
    return () => window.clearTimeout(t);
  }, [phase, st.quackSeen]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3600);
    return () => window.clearTimeout(t);
  }, [toast]);

  const pinsById = useMemo(() => new Map(data.pins.map(p => [p.id, p])), [data.pins]);
  const saved = st.saved.map(id => pinsById.get(id)).filter((p): p is Pin => !!p);
  const budget = data.startingBudget + st.found.length * data.hiddenPinBonus;
  const spent = saved.reduce((n, p) => n + p.price, 0);
  const left = budget - spent;
  const found = st.found.length;
  const isSaved = (id: string) => st.saved.includes(id);

  const findGolden = (g: GoldenId) => {
    if (st.found.includes(g)) return;
    const n = st.found.length + 1;
    update(p => ({ found: [...p.found, g] }));
    setToast(n >= data.hiddenPins ? "That's all three. Spend every bit of it." : 'You found a golden pin. $50 more to spend.');
  };
  // Save from a tile or the closeup. Too expensive: shake and open the pin so she sees why.
  const toggle = (p: Pin) => {
    if (isSaved(p.id)) { update(prev => ({ saved: prev.saved.filter(x => x !== p.id), sent: false })); return; }
    if (p.price > left) {
      setShake(p.id); window.setTimeout(() => setShake(null), 500);
      setOpenPin(p.id);
      return;
    }
    update(prev => ({ saved: [...prev.saved, p.id], sent: false }));
  };
  const remove = (id: string) => update(prev => ({ saved: prev.saved.filter(x => x !== id), sent: false }));

  const shareText = () => [
    'My Anthalogy picks', '',
    ...saved.map(p => `• ${p.name}, ${money(p.price)}\n  ${p.url}`),
    '', `Total: ${money(spent)} of ${money(budget)}`,
    ...(st.notes.trim() ? ['', `Notes: ${st.notes.trim()}`] : []),
  ].join('\n');
  const send = async () => {
    const text = shareText();
    try {
      if (navigator.share) { await navigator.share({ title: 'My Anthalogy picks', text }); update({ sent: true }); return; }
    } catch (e) {
      if ((e as Error)?.name === 'AbortError') return;
    }
    try { await navigator.clipboard.writeText(text); setCopied(true); update({ sent: true }); }
    catch { setFallback(text); }
  };

  const q = query.trim().toLowerCase();
  const cells: Cell[] = useMemo(() => {
    const match = (p: Pin) => (filter === 'All' || p.board === filter)
      && (!q || `${p.name} ${p.maker} ${p.board} ${p.caption} ${p.material}`.toLowerCase().includes(q));
    const list: Cell[] = data.pins.filter(match).map(pin => ({ kind: 'pin', pin }));
    if (filter === 'All' && !q) {
      list.splice(Math.min(3, list.length), 0, { kind: 'note', id: 'n1', text: 'Everything here was picked for you.', sub: 'One big thing, or a few small ones.' });
      list.splice(Math.min(12, list.length), 0, { kind: 'note', id: 'n2', text: 'Look closely. Some of this shop is gold.', sub: 'Three hidden pins, $50 each' });
      if (!st.found.includes('g-board')) list.splice(Math.min(9, list.length), 0, { kind: 'golden', id: 'g-board' });
    }
    if (filter === 'Storybook' && !q && !st.found.includes('g-story')) list.push({ kind: 'golden', id: 'g-story' });
    return list;
  }, [data.pins, filter, q, st.found]);

  const layout = spread ? 'spread' : foldOpen ? 'upright' : 'narrow';
  const cols = layout === 'upright' ? 3 : tiny ? 1 : 2;
  const pin = openPin ? pinsById.get(openPin) ?? null : null;
  const hint = found === 2 && !st.found.includes('g-cover');
  const more = pin ? data.pins.filter(p => p.board === pin.board && p.id !== pin.id).concat(data.pins.filter(p => p.board !== pin.board && p.id !== pin.id)).slice(0, 6) : [];

  const tile = (p: Pin, i: number) => (
    <PinTile key={p.id} pin={p} i={i} look={look} saved={isSaved(p.id)} shake={shake === p.id} onOpen={() => setOpenPin(p.id)} onSave={() => toggle(p)} />
  );

  const closeup = pin && (
    <Closeup
      pin={pin} look={look} saved={isSaved(pin.id)} left={left} shake={shake === pin.id}
      onClose={() => setOpenPin(null)} onSave={() => toggle(pin)}
      more={more} renderMore={(p, i) => tile(p, i)}
    />
  );

  const boardView = (
    <BoardView
      saved={saved} spent={spent} budget={budget} found={found} total={data.hiddenPins}
      notes={st.notes} onNotes={notes => update({ notes })} onRemove={remove} onOpen={setOpenPin}
      onSend={send} sent={st.sent} copied={copied} sending={sending || layout === 'spread'} onStartSend={() => setSending(true)}
    />
  );

  const shop = !st.started ? (
    <div className={s.intro}>
      <Monogram className={s.monoIntro} />
      <p className={s.introLine}>A little shop with only one customer.</p>
      <p className={s.introSub}>Everything here was picked for you.</p>
      <p className={s.introRules}>You have {money(data.startingBudget)} to spend. Three golden pins are hidden in here, each worth $50 more.</p>
      <button className={s.primary} onClick={() => update({ started: true })}>Start pinning</button>
    </div>
  ) : (
    <>
      <nav className={s.filters} aria-label="Boards">
        {['All', ...data.boards].map(b => (
          <button key={b} className={`${s.chip} ${filter === b ? s.chipOn : ''}`} onClick={() => setFilter(b)}>{b}</button>
        ))}
      </nav>
      {cells.length ? (
        <div className={s.masonry}>
          {columns(cells, cols, cellH).map((col, ci) => (
            <div key={ci} className={s.col}>
              {col.map(({ t: c, i }) => c.kind === 'note' ? (
                <div key={c.id} className={s.note} style={{ '--d': `${Math.min(i, 10) * 50}ms` } as CSSProperties}>
                  <Monogram className={s.noteMono} />
                  <p className={s.noteText}>{c.text}</p>
                  <p className={s.noteSub}>{c.sub}</p>
                </div>
              ) : c.kind === 'golden' ? (
                <button key={c.id} className={s.golden} onClick={() => findGolden(c.id)} aria-label="A golden pin" style={{ '--d': `${Math.min(i, 10) * 50}ms` } as CSSProperties}>
                  <span className={s.goldenFace}><span className={s.goldenMark}>A</span></span>
                </button>
              ) : tile(c.pin, i))}
            </div>
          ))}
        </div>
      ) : <p className={s.none}>Nothing here by that name. Try another word.</p>}
      <p className={s.foot}>
        Golden pins found: {found} of {data.hiddenPins}
        {hint && <><br /><em>One is hiding where you started.</em></>}
      </p>
      <button className={s.closeBook} onClick={() => setPhase('cover')}>{look === 'salon' ? 'Back to the poster' : 'Close the book'}</button>
    </>
  );

  return (
    <div className={s.root} data-look={look} data-layout={layout} data-phase={phase}>
      <div className={s.shop} aria-hidden={phase !== 'shop'}>
        <div className={layout === 'spread' ? s.spread : s.single}>
          <section className={s.page}>
            <header className={s.head}>
              <Monogram className={s.monoSmall} />
              {st.started ? (
                <label className={s.search}>
                  <SearchIcon />
                  <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search the shop" aria-label="Search the shop" enterKeyHint="search" />
                  {query && <button className={s.clear} onClick={() => setQuery('')} aria-label="Clear">×</button>}
                </label>
              ) : <span className={s.title}>{data.title}</span>}
              <div className={`${s.purse} ${shake ? s.shakeIt : ''}`} aria-live="polite">
                <span className={s.purseAmount}>{money(left)}</span>
                <span className={s.purseLabel}>left</span>
              </div>
            </header>
            {layout !== 'spread' && view === 'board' ? <div className={s.boardPage}>{boardView}</div> : shop}
          </section>

          {layout === 'spread' && (
            <>
              <div className={s.gutter} aria-hidden />
              <section className={`${s.page} ${s.right}`}>{pin ? closeup : boardView}</section>
            </>
          )}
        </div>

        {layout !== 'spread' && st.started && (
          <nav className={s.dock} aria-label="Shop and board">
            <button className={`${s.dockBtn} ${view === 'shop' ? s.dockOn : ''}`} onClick={() => { setView('shop'); window.scrollTo({ top: 0 }); }} aria-label="Shop"><HomeIcon /></button>
            <button className={`${s.dockBtn} ${view === 'board' ? s.dockOn : ''}`} onClick={() => { setView('board'); window.scrollTo({ top: 0 }); }} aria-label="My board">
              <BoardIcon />
              {saved.length > 0 && <span className={s.badge}>{saved.length}</span>}
            </button>
            <span className={s.dockMeta}>{money(spent)} <span>of {money(budget)}</span></span>
          </nav>
        )}
      </div>

      {/* pin closeup: full screen on a phone, right page on the spread */}
      {pin && phase === 'shop' && layout !== 'spread' && <div className={s.closeupWrap}>{closeup}</div>}

      {sending && phase === 'shop' && layout !== 'spread' && (
        <div className={s.modalWrap} onClick={() => setSending(false)}>
          <div className={s.modal} onClick={e => e.stopPropagation()}>
            <button className={s.x} onClick={() => setSending(false)} aria-label="Close">×</button>
            <div className={s.modalBody}>
              <SendSlip saved={saved} spent={spent} budget={budget} notes={st.notes} onNotes={notes => update({ notes })} onSend={send} sent={st.sent} copied={copied} />
            </div>
          </div>
        </div>
      )}

      {fallback && (
        <div className={`${s.modalWrap} ${layout === 'spread' ? s.halfRight : ''}`} onClick={() => setFallback(null)}>
          <div className={s.modal} onClick={e => e.stopPropagation()}>
            <button className={s.x} onClick={() => setFallback(null)} aria-label="Close">×</button>
            <div className={s.modalBody}>
              <h2 className={s.slipTitle}>Copy this to Samuel</h2>
              <textarea className={s.notes} readOnly rows={10} value={fallback} onFocus={e => e.currentTarget.select()} />
            </div>
          </div>
        </div>
      )}

      {toast && <div className={`${s.toast} ${layout === 'spread' ? s.toastLeft : ''}`} role="status">{toast}</div>}

      {quack && phase === 'shop' && (
        <div className={`${s.modalWrap} ${layout === 'spread' ? s.halfRight : ''}`}>
          <div className={s.ad} role="dialog" aria-label="An ad">
            <span className={s.adTag}>Ad</span>
            <button className={s.x} onClick={() => { setQuack(false); update({ quackSeen: true }); }} aria-label="Close">×</button>
            <Duck />
            <p className={s.adKicker}>A word from our sponsor</p>
            <h3 className={s.adHead}>1 Free Month of Quick Quack Ceramic Wash</h3>
            <p className={s.adSub}>Already paid for. Shiny car through January 23.</p>
            <button className={s.adBtn} onClick={() => { setQuack(false); update({ quackSeen: true }); }}>Quack. Got it.</button>
          </div>
        </div>
      )}

      {phase !== 'shop' && (
        <div className={`${s.cover} ${phase === 'opening' ? s.opening : ''}`}>
          <div className={s.coverArt}>
            {look === 'salon' ? (
              <div className={s.coverBoard}>
                <div className={s.posterTop}><span>Anthalogy</span><span>No. 1 of 1</span></div>
                <div className={s.posterTitle}><span>Antha</span><span>logy</span></div>
                <div className={s.posterMeta}>
                  <span>An exhibition for one</span>
                  <span>Opens 25 December 2026</span>
                  <span>Admission by invitation</span>
                </div>
                <span className={s.posterDot} aria-hidden />
              </div>
            ) : (
              <div className={s.coverBoard}>
                <span className={s.coverFrame} aria-hidden />
                <span className={s.coverSmall}>Volume I</span>
                <Monogram className={s.monoBig} />
                <div className={s.coverTitle}>{data.title}</div>
                <div className={s.coverRule} aria-hidden />
                <div className={s.coverFrom}>a shop for one reader</div>
                <span className={s.coverSmall}>MMXXVI</span>
              </div>
            )}
            {st.visited && !st.found.includes('g-cover') && (
              <button className={s.coverGolden} onClick={() => findGolden('g-cover')} aria-label="A golden pin">
                <span className={s.goldenMark}>A</span>
              </button>
            )}
          </div>
          <p className={s.coverHint}>{foldOpen ? 'Opening…' : 'Open your phone to open the shop'}</p>
          <button className={s.coverHere} onClick={() => { setManual(true); open(); }}>Open it here instead</button>
          {toast && <div className={s.toast} role="status">{toast}</div>}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------

function PinTile({ pin, i, look, saved, shake, onOpen, onSave }: { pin: Pin; i: number; look: Look; saved: boolean; shake: boolean; onOpen: () => void; onSave: () => void }) {
  return (
    <div className={`${s.tile} ${saved ? s.tileSaved : ''}`} style={{ '--d': `${Math.min(i, 10) * 50}ms` } as CSSProperties}>
      <div className={s.tileImg}>
        <button className={s.tileOpen} onClick={onOpen} aria-label={`Open ${pin.name}`}><Photo pin={pin} /></button>
        <button className={`${s.save} ${saved ? s.saveOn : ''} ${shake ? s.shakeIt : ''}`} onClick={onSave}>{saved ? 'Saved' : 'Save'}</button>
        <span className={s.priceChip}>{money(pin.price)}</span>
        {saved && look === 'salon' && <span className={s.redDot} aria-hidden />}
      </div>
      <button className={s.tileMeta} onClick={onOpen} tabIndex={-1}>
        <span className={s.tileName}>{pin.item}</span>
        <span className={s.tileMaker}>{pin.maker}</span>
      </button>
    </div>
  );
}

function Closeup({ pin, look, saved, left, shake, onClose, onSave, more, renderMore }: {
  pin: Pin; look: Look; saved: boolean; left: number; shake: boolean; onClose: () => void; onSave: () => void;
  more: Pin[]; renderMore: (p: Pin, i: number) => ReactNode;
}) {
  const short = !saved && pin.price > left;
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { ref.current?.scrollTo({ top: 0 }); }, [pin.id]);
  return (
    <div className={s.closeup} ref={ref} role="dialog" aria-label={pin.name}>
      <div className={s.closeBar}>
        <button className={s.back} onClick={onClose} aria-label="Back"><BackIcon /></button>
        <button className={`${s.saveBig} ${saved ? s.saveOn : ''} ${short ? s.saveShort : ''} ${shake ? s.shakeIt : ''}`} onClick={onSave}>
          {saved ? 'Saved' : 'Save'}
        </button>
      </div>
      <div className={s.closeImg}><Photo pin={pin} big /></div>
      <div className={s.closeBody}>
        <div className={s.makerRow}>
          <span className={s.avatar}>{pin.maker.replace(/^The /, '')[0]}</span>
          <span className={s.makerText}><strong>{pin.maker}</strong><span>{pin.board}</span></span>
          <a className={s.visit} href={pin.url} target="_blank" rel="noopener noreferrer">Visit</a>
        </div>
        <h2 className={s.closeTitle}>{pin.item}</h2>
        <p className={s.closeCaption}>{pin.caption}</p>
        <div className={s.closeFacts}>
          <span className={s.closePrice}>{money(pin.price)}</span>
          <span className={s.closeMaterial}>{pin.material}</span>
        </div>
        {short && <p className={s.need}>You need {money(pin.price - left)} more. Find a golden pin or remove something.</p>}
        {saved && <p className={s.savedNote}>{look === 'salon' ? 'Reserved for you.' : 'Kept on your board.'}</p>}
      </div>
      {more.length > 0 && (
        <div className={s.more}>
          <h3 className={s.moreTitle}>More like this</h3>
          <div className={s.masonry}>
            {columns(more, 2, pinH).map((col, ci) => <div key={ci} className={s.col}>{col.map(({ t, i }) => renderMore(t, i))}</div>)}
          </div>
        </div>
      )}
    </div>
  );
}

function Photo({ pin, big }: { pin: Pin; big?: boolean }) {
  if (!pin.image) {
    return (
      <span className={`${s.photo} ${s.noPhoto}`} style={{ aspectRatio: big ? '1 / 1' : '4 / 5' }}>
        <Monogram className={s.noPhotoMono} />
        <span className={s.noPhotoName}>{pin.item}</span>
      </span>
    );
  }
  return (
    <span className={`${s.photo} ${big ? s.photoBig : ''}`} style={{ aspectRatio: `${pin.w} / ${pin.h}` }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={pin.image} alt={pin.name} loading="lazy" />
    </span>
  );
}

function BoardView(p: {
  saved: Pin[]; spent: number; budget: number; found: number; total: number; notes: string; sent: boolean; copied: boolean; sending: boolean;
  onNotes: (v: string) => void; onRemove: (id: string) => void; onOpen: (id: string) => void; onSend: () => void; onStartSend: () => void;
}) {
  const pics = p.saved.filter(x => x.image).slice(0, 3);
  return (
    <div className={s.board}>
      <div className={s.collage}>
        {[0, 1, 2].map(k => (
          <span key={k} className={s.collageCell}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {pics[k] && <img src={pics[k].image} alt="" />}
          </span>
        ))}
      </div>
      <h2 className={s.boardTitle}>My board</h2>
      <p className={s.boardSub}>{p.saved.length} {p.saved.length === 1 ? 'pin' : 'pins'} · {money(p.spent)} of {money(p.budget)} · golden pins {p.found} of {p.total}</p>
      {p.saved.length ? (
        <ul className={s.boardList}>
          {p.saved.map(x => (
            <li key={x.id} className={s.boardRow}>
              <button className={s.boardThumb} onClick={() => p.onOpen(x.id)} aria-label={`Open ${x.name}`}>
                {x.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={x.image} alt="" />
                ) : <Monogram className={s.noPhotoMono} />}
              </button>
              <span className={s.boardText}><strong>{x.item}</strong><span>{x.maker}</span></span>
              <span className={s.boardPrice}>{money(x.price)}</span>
              <button className={s.boardRemove} onClick={() => p.onRemove(x.id)} aria-label={`Remove ${x.name}`}>×</button>
            </li>
          ))}
        </ul>
      ) : <p className={s.empty}>Nothing saved yet. Tap Save on anything you love.</p>}
      {p.sending ? (
        <SendSlip saved={p.saved} spent={p.spent} budget={p.budget} notes={p.notes} onNotes={p.onNotes} onSend={p.onSend} sent={p.sent} copied={p.copied} compact />
      ) : p.saved.length > 0 && <button className={s.primary} onClick={p.onStartSend}>Send my picks to Samuel</button>}
    </div>
  );
}

function SendSlip(p: { saved: Pin[]; spent: number; budget: number; notes: string; sent: boolean; copied: boolean; compact?: boolean; onNotes: (v: string) => void; onSend: () => void }) {
  return (
    <div className={s.slip}>
      {!p.compact && (
        <>
          <h2 className={s.slipTitle}>Your picks</h2>
          <ul className={s.slipList}>
            {p.saved.map(x => <li key={x.id}><span>{x.name}</span><span>{money(x.price)}</span></li>)}
            <li className={s.slipTotal}><span>Total</span><span>{money(p.spent)} of {money(p.budget)}</span></li>
          </ul>
        </>
      )}
      <label className={s.notesLabel}>
        Notes for Samuel <span>colors, requests, anything</span>
        <textarea className={s.notes} value={p.notes} onChange={e => p.onNotes(e.target.value)} rows={3} placeholder="Optional" />
      </label>
      {p.sent ? (
        <p className={s.sent}>{p.copied ? 'Copied. Paste it to Samuel. ' : ''}Sent. I&apos;ll take it from here. Merry Christmas.</p>
      ) : (
        <button className={s.primary} onClick={p.onSend} disabled={!p.saved.length}>Send my picks to Samuel</button>
      )}
    </div>
  );
}

export function Monogram({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 64 64" aria-hidden>
      <circle cx="32" cy="32" r="30" className={s.sealOuter} />
      <circle cx="32" cy="32" r="25.5" className={s.sealRing} />
      <text x="32" y="43.5" textAnchor="middle" className={s.sealA}>A</text>
    </svg>
  );
}

const SearchIcon = () => (<svg className={s.icon} viewBox="0 0 24 24" aria-hidden><circle cx="10.5" cy="10.5" r="6.5" /><path d="M15.5 15.5 21 21" /></svg>);
const HomeIcon = () => (<svg className={s.icon} viewBox="0 0 24 24" aria-hidden><path d="M3.5 10.5 12 3.5l8.5 7V20a.5.5 0 0 1-.5.5h-5v-6h-6v6H4a.5.5 0 0 1-.5-.5z" /></svg>);
const BoardIcon = () => (<svg className={s.icon} viewBox="0 0 24 24" aria-hidden><rect x="3.5" y="3.5" width="7" height="10" rx="2" /><rect x="13.5" y="3.5" width="7" height="6" rx="2" /><rect x="3.5" y="16.5" width="7" height="4" rx="2" /><rect x="13.5" y="12.5" width="7" height="8" rx="2" /></svg>);
const BackIcon = () => (<svg className={s.icon} viewBox="0 0 24 24" aria-hidden><path d="M15 4.5 7.5 12l7.5 7.5" /></svg>);

// Our own little duck (not anyone's logo).
function Duck() {
  return (
    <svg className={s.duck} viewBox="0 0 120 90" aria-hidden>
      <ellipse cx="60" cy="80" rx="46" ry="6" fill="rgba(0,0,0,0.12)" />
      <path d="M22 54c0-14 14-22 30-22h10c4-10 13-17 24-17 12 0 21 9 21 20 0 7-3 12-8 16 4 8-2 23-25 23H46C32 74 22 66 22 54z" fill="#ffd23f" />
      <path d="M100 30c6-1 12 1 15 4-4 3-10 4-16 3z" fill="#ff8a1e" />
      <circle cx="90" cy="30" r="3.4" fill="#1d1d1b" />
      <circle cx="91.2" cy="28.8" r="1" fill="#fff" />
      <path d="M40 52c6 8 20 10 30 4" stroke="#e8b400" strokeWidth="4" fill="none" strokeLinecap="round" />
      <g fill="#bfe7ff"><circle cx="16" cy="30" r="5" /><circle cx="26" cy="18" r="3.2" /><circle cx="10" cy="44" r="2.6" /></g>
    </svg>
  );
}
