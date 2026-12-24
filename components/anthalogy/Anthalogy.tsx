'use client';
// Anthalogy: a one-customer pin shop. She has a budget, saves pins to her
// board, finds three golden pins (+$50 each) and sends her picks to Samuel.
//
// The phone's fold is part of it: closed shows the cover, opening the phone
// opens the shop. "Open it here instead" works on any phone. Picks, golden
// pins, notes and progress live in localStorage.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import type { Look, Pin, ShopData } from './types';
import s from './anthalogy.module.css';

const KEY = 'anthalogy_v1';
const FOLD_OPEN = '(min-width: 640px) and (min-height: 500px)';
const SPREAD = '(min-width: 900px) and (min-height: 420px)';
const REDUCED = '(prefers-reduced-motion: reduce)';
const QUACK_AFTER_MS = 20_000;

type Cell = { kind: 'pin'; pin: Pin; n: number } | { kind: 'golden'; id: GoldenId } | { kind: 'note'; id: string; text: string; sub: string };
// Masonry that reads left to right: each pin goes to the shortest column so far
// (height estimated from the photo's shape plus the caption).
function columns(cells: Cell[], n: number) {
  const cols: { c: Cell; i: number }[][] = Array.from({ length: n }, () => []);
  const h = Array(n).fill(0);
  cells.forEach((c, i) => {
    const est = c.kind === 'golden' ? 0.7 : c.kind === 'note' ? 0.55 : (c.pin.image ? c.pin.h / c.pin.w : 1.25) + 0.5;
    const k = h.indexOf(Math.min(...h));
    cols[k].push({ c, i });
    h[k] += est;
  });
  return cols;
}

type GoldenId = 'g-board' | 'g-story' | 'g-cover';
const GOLDEN: GoldenId[] = ['g-board', 'g-story', 'g-cover'];

interface Saved {
  saved: string[];
  found: GoldenId[];
  notes: string;
  visited: boolean; // has been inside the shop at least once
  started: boolean; // tapped Start pinning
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
// A steady little tilt per pin so the board looks pinned by hand, not random on every render.
const tilt = (i: number) => [-1.4, 0.8, -0.5, 1.2, -0.9, 0.4, 1.5, -1.1][i % 8];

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

  const [phase, setPhase] = useState<'cover' | 'opening' | 'shop'>('cover');
  const [manual, setManual] = useState(false); // used "Open it here instead"
  const [filter, setFilter] = useState<string>('All');
  const [openPin, setOpenPin] = useState<string | null>(null);
  const [drawer, setDrawer] = useState(false);
  const [sending, setSending] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [quack, setQuack] = useState(false);
  const [shake, setShake] = useState(false);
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

  // The opening moment: the fold starts matching (phone opened) -> open once.
  // Folding it closed again brings the cover back; nothing else is lost.
  const wasOpen = useRef(foldOpen);
  useEffect(() => {
    if (foldOpen && !wasOpen.current) open();
    if (!foldOpen && wasOpen.current && !manual) setPhase('cover');
    wasOpen.current = foldOpen;
  }, [foldOpen, manual, open]);
  // Already open when the page loads (or a laptop): give the cover a beat, then open.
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

  const findGolden = (g: GoldenId) => {
    if (st.found.includes(g)) return;
    const n = st.found.length + 1;
    update(p => ({ found: [...p.found, g] }));
    setToast(n >= data.hiddenPins ? "That's all three. Spend every bit of it." : 'You found a golden pin. $50 more to spend.');
  };
  const save = (p: Pin) => {
    if (st.saved.includes(p.id)) return;
    if (p.price > left) { setShake(true); window.setTimeout(() => setShake(false), 500); return; }
    update(prev => ({ saved: [...prev.saved, p.id], sent: false }));
  };
  const remove = (id: string) => update(prev => ({ saved: prev.saved.filter(x => x !== id), sent: false }));

  const shareText = () => [
    `My Anthalogy picks`,
    '',
    ...saved.map(p => `• ${p.name}, ${money(p.price)}\n  ${p.url}`),
    '',
    `Total: ${money(spent)} of ${money(budget)}`,
    ...(st.notes.trim() ? ['', `Notes: ${st.notes.trim()}`] : []),
  ].join('\n');

  const send = async () => {
    const text = shareText();
    try {
      if (navigator.share) {
        await navigator.share({ title: 'My Anthalogy picks', text });
        update({ sent: true });
        return;
      }
    } catch (e) {
      if ((e as Error)?.name === 'AbortError') return; // she closed the share sheet
    }
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      update({ sent: true });
    } catch {
      setFallback(text); // no share sheet and no clipboard: show it to copy by hand
    }
  };

  // Board order: golden pins are tucked into the grid like any other pin.
  const cells: Cell[] = useMemo(() => {
    const list: Cell[] = data.pins.map((pin, k) => ({ kind: 'pin' as const, pin, n: k + 1 })).filter(c => filter === 'All' || c.pin.board === filter);
    // Editorial pauses between pins, like a catalogue (only on the full board).
    if (filter === 'All') {
      list.splice(Math.min(3, list.length), 0, { kind: 'note', id: 'n1', text: 'Everything here was picked for you.', sub: 'One big thing, or a few small ones.' });
      list.splice(Math.min(12, list.length), 0, { kind: 'note', id: 'n2', text: 'Look closely. Some of this shop is gold.', sub: 'Three pins, fifty dollars each.' });
    }
    if (filter === 'All' && !st.found.includes('g-board')) list.splice(Math.min(10, list.length), 0, { kind: 'golden', id: 'g-board' });
    if (filter === 'Storybook' && !st.found.includes('g-story')) list.push({ kind: 'golden', id: 'g-story' });
    return list;
  }, [data.pins, filter, st.found]);

  const layout = spread ? 'spread' : foldOpen ? 'upright' : 'narrow';
  const tiny = useMedia('(max-width: 359px)');
  const cols = layout === 'upright' ? 3 : tiny ? 1 : 2;
  const pin = openPin ? pinsById.get(openPin) ?? null : null;
  const half = layout === 'spread'; // overlays keep to the right page so nothing sits on the fold
  const hint = found === 2 && !st.found.includes('g-cover');

  const board = (
    <BoardPanel
      saved={saved} spent={spent} budget={budget} left={left} found={found} total={data.hiddenPins}
      notes={st.notes} onNotes={notes => update({ notes })} onRemove={remove} onOpen={setOpenPin}
      onSend={() => (half ? send() : setSending(true))} sent={st.sent} copied={copied} inline={half}
    />
  );

  return (
    <div className={s.root} data-look={look} data-layout={layout} data-phase={phase}>
      {/* ------------------------------------------------------------ shop */}
      <div className={s.shop} aria-hidden={phase !== 'shop'}>
        <div className={layout === 'spread' ? s.spread : s.single}>
          <section className={s.page}>
            <header className={s.head}>
              <div className={s.brand}>
                <Monogram className={s.monoSmall} />
                <span className={s.titleWrap}>
                  <span className={s.title}>{data.title}</span>
                  <span className={s.edition}>{look === 'salon' ? 'An exhibition for one' : 'Vol. I · Christmas MMXXVI'}</span>
                </span>
              </div>
              <div className={`${s.purse} ${shake ? s.shake : ''}`} aria-live="polite">
                <span className={s.purseLabel}>{look === 'salon' ? 'Acquisitions' : 'Left to spend'}</span>
                <span className={s.purseAmount}>{money(left)}</span>
              </div>
            </header>

            {!st.started ? (
              <div className={s.intro}>
                <p className={s.introLine}>A little shop with only one customer.</p>
                <p className={s.introSub}>Everything here was picked for you.</p>
                <p className={s.introRules}>
                  You have {money(data.startingBudget)} to spend. Three golden pins are hidden in here, each worth $50 more.
                </p>
                <button className={s.primary} onClick={() => update({ started: true })}>Start pinning</button>
              </div>
            ) : (
              <>
                <nav className={s.filters} aria-label="Boards">
                  {['All', ...data.boards].map(b => (
                    <button key={b} className={`${s.chip} ${filter === b ? s.chipOn : ''}`} onClick={() => setFilter(b)}>{b}</button>
                  ))}
                </nav>
                <div className={s.masonry}>
                  {columns(cells, cols).map((col, ci) => (
                    <div key={ci} className={s.col}>
                      {col.map(({ c, i }) => c.kind === 'note' ? (
                    <div key={c.id} className={s.note}>
                      <span className={s.noteOrn} aria-hidden>{look === 'salon' ? '—' : '⁂'}</span>
                      <p className={s.noteText}>{c.text}</p>
                      <p className={s.noteSub}>{c.sub}</p>
                    </div>
                  ) : c.kind === 'golden' ? (
                    <button key={c.id} className={s.golden} style={{ '--tilt': `${tilt(i)}deg` } as CSSProperties} onClick={() => findGolden(c.id)} aria-label="A golden pin">
                      <span className={s.goldenPin} aria-hidden />
                      <span className={s.goldenFace}>
                        <span className={s.goldenMark}>A</span>
                      </span>
                    </button>
                  ) : (
                    <PinCard key={c.pin.id} pin={c.pin} i={i} n={c.n} look={look} saved={st.saved.includes(c.pin.id)} onOpen={() => setOpenPin(c.pin.id)} />
                  ))}
                    </div>
                  ))}
                </div>
                <p className={s.foot}>
                  Golden pins found: {found} of {data.hiddenPins}
                  {hint && <> · <em>One is hiding where you started.</em></>}
                </p>
                <button className={s.closeBook} onClick={() => setPhase('cover')}>Close the book</button>
              </>
            )}
          </section>

          {layout === 'spread' && (
            <>
              <div className={s.gutter} aria-hidden />
              <section className={`${s.page} ${s.right}`}>{board}</section>
            </>
          )}
        </div>

        {layout !== 'spread' && st.started && (
          <>
            <button className={s.drawerBar} onClick={() => setDrawer(true)}>
              <span>My board · {saved.length}</span>
              <span>{money(spent)} of {money(budget)}</span>
            </button>
            {drawer && (
              <div className={s.sheetWrap} onClick={() => setDrawer(false)}>
                <div className={s.sheet} onClick={e => e.stopPropagation()}>
                  <button className={s.x} onClick={() => setDrawer(false)} aria-label="Close">×</button>
                  {board}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* ------------------------------------------------------- pin detail */}
      {pin && phase === 'shop' && (
        <div className={`${s.modalWrap} ${half ? s.halfRight : ''}`} onClick={() => setOpenPin(null)}>
          <div className={s.modal} onClick={e => e.stopPropagation()} role="dialog" aria-label={pin.name}>
            <button className={s.x} onClick={() => setOpenPin(null)} aria-label="Close">×</button>
            <Photo pin={pin} big />
            <div className={s.modalBody}>
              <span className={s.boardTag}>{pin.maker} · {pin.board}</span>
              <h2 className={s.modalName}>{pin.item}</h2>
              <p className={s.modalCaption}>{pin.caption}</p>
              <div className={s.modalRow}>
                <span className={s.price}>{money(pin.price)}</span>
                <a className={s.link} href={pin.url} target="_blank" rel="noopener noreferrer">See it in the shop ↗</a>
              </div>
              {st.saved.includes(pin.id) ? (
                <button className={s.secondary} onClick={() => remove(pin.id)}>Remove</button>
              ) : pin.price <= left ? (
                <button className={s.primary} onClick={() => { save(pin); setOpenPin(null); }}>Save to my board</button>
              ) : (
                <>
                  <button className={`${s.primary} ${s.disabled} ${shake ? s.shake : ''}`} onClick={() => save(pin)}>Save to my board</button>
                  <p className={s.need}>You need {money(pin.price - left)} more. Find a golden pin or remove something.</p>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------- send (phone) */}
      {sending && phase === 'shop' && !half && (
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
        <div className={`${s.modalWrap} ${half ? s.halfRight : ''}`} onClick={() => setFallback(null)}>
          <div className={s.modal} onClick={e => e.stopPropagation()}>
            <button className={s.x} onClick={() => setFallback(null)} aria-label="Close">×</button>
            <div className={s.modalBody}>
              <h2 className={s.slipTitle}>Copy this to Samuel</h2>
              <textarea className={s.notes} readOnly rows={10} value={fallback} onFocus={e => e.currentTarget.select()} />
            </div>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------- toast */}
      {toast && <div className={`${s.toast} ${half ? s.toastLeft : ''}`} role="status">{toast}</div>}

      {/* ------------------------------------------------------- the car wash */}
      {quack && phase === 'shop' && (
        <div className={`${s.modalWrap} ${half ? s.halfRight : ''}`}>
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

      {/* ------------------------------------------------------------ cover */}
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

const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX'];

function PinCard({ pin, i, n, look, saved, onOpen }: { pin: Pin; i: number; n: number; look: Look; saved: boolean; onOpen: () => void }) {
  return (
    <button className={`${s.pin} ${saved ? s.pinSaved : ''}`} style={{ '--tilt': `${tilt(i)}deg`, '--d': `${Math.min(i, 10) * 60}ms` } as CSSProperties} onClick={onOpen}>
      <span className={s.tack} aria-hidden />
      <span className={s.plate}>{look === 'salon' ? String(n).padStart(2, '0') : `Plate ${ROMAN[n] ?? n}`}</span>
      <span className={s.frame}><Photo pin={pin} /></span>
      <span className={s.pinBody}>
        <span className={s.maker}>{pin.maker}</span>
        <span className={s.pinName}>{pin.item}</span>
        <span className={s.material}>{pin.material}</span>
        <span className={s.pinFoot}>
          <span className={s.tag}>{money(pin.price)}</span>
          {saved && <span className={s.kept}>{look === 'salon' ? 'Reserved' : 'Kept'}</span>}
        </span>
      </span>
    </button>
  );
}

function Photo({ pin, big }: { pin: Pin; big?: boolean }) {
  if (!pin.image) {
    return (
      <span className={`${s.photo} ${s.noPhoto} ${big ? s.photoBig : ''}`} style={{ aspectRatio: big ? '4 / 3' : '4 / 5' }}>
        <span className={s.noPhotoBoard}>{pin.board}</span>
        {!big && <span className={s.noPhotoName}>{pin.name.replace(/^(Overland|All-Clad) /, '')}</span>}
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

function BoardPanel(p: {
  saved: Pin[]; spent: number; budget: number; left: number; found: number; total: number; notes: string; sent: boolean; copied: boolean; inline: boolean;
  onNotes: (v: string) => void; onRemove: (id: string) => void; onOpen: (id: string) => void; onSend: () => void;
}) {
  return (
    <div className={s.boardPanel}>
      <h2 className={s.boardTitle}>My board</h2>
      <p className={s.boardSub}>{money(p.spent)} of {money(p.budget)} · {money(p.left)} left · golden pins {p.found} of {p.total}</p>
      {p.saved.length ? (
        <ul className={s.kept_list}>
          {p.saved.map(x => (
            <li key={x.id} className={s.keptRow}>
              <button className={s.keptThumb} onClick={() => p.onOpen(x.id)} aria-label={`Open ${x.name}`}>
                {x.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={x.image} alt="" />
                ) : <span className={s.keptThumbBlank}>{x.board[0]}</span>}
              </button>
              <span className={s.keptName}>{x.name}</span>
              <span className={s.keptPrice}>{money(x.price)}</span>
              <button className={s.keptRemove} onClick={() => p.onRemove(x.id)}>Remove</button>
            </li>
          ))}
        </ul>
      ) : <p className={s.empty}>Nothing kept yet. Tap a pin you love.</p>}
      {p.inline ? (
        <SendSlip saved={p.saved} spent={p.spent} budget={p.budget} notes={p.notes} onNotes={p.onNotes} onSend={p.onSend} sent={p.sent} copied={p.copied} compact />
      ) : (
        p.saved.length > 0 && <button className={s.primary} onClick={p.onSend}>Send my picks to Samuel</button>
      )}
    </div>
  );
}

function SendSlip(p: { saved: Pin[]; spent: number; budget: number; notes: string; sent: boolean; copied: boolean; compact?: boolean; onNotes: (v: string) => void; onSend: () => void }) {
  return (
    <div className={s.slip}>
      {!p.compact && (
        <>
          <h2 className={s.slipTitle}>Your order slip</h2>
          <ul className={s.slipList}>
            {p.saved.map(x => <li key={x.id}><span>{x.name}</span><span>{money(x.price)}</span></li>)}
            <li className={s.slipTotal}><span>Total</span><span>{money(p.spent)} of {money(p.budget)}</span></li>
          </ul>
        </>
      )}
      <label className={s.notesLabel}>
        Notes for Samuel <span>(colors, requests, anything)</span>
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
      <g fill="#bfe7ff">
        <circle cx="16" cy="30" r="5" /><circle cx="26" cy="18" r="3.2" /><circle cx="10" cy="44" r="2.6" />
      </g>
    </svg>
  );
}
