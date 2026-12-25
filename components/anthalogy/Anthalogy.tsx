'use client';
// Anthalogy: a one-customer pin shop. She spends tokens (never dollars), saves
// pins to her board, finds three golden pins (+5 tokens each) and sends her
// picks to Samuel. Whatever she doesn't spend goes to the London fund.
//
// Some pins have options (a bag color, a massage length, a facial and its
// add-ons) that she sets right here; the maker's site is one tap away.
//
// The phone's fold is part of it: closed shows the cover, opening the phone
// opens the shop. "Open it here instead" works on any phone. Picks, options,
// golden pins, notes and progress live in localStorage.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import CoverBook from './CoverBook';
import type { Choice, Look, OptionGroup, Pin, ShopData } from './types';
import s from './anthalogy.module.css';

const KEY = 'anthalogy_v1';
const FOLD_OPEN = '(min-width: 640px) and (min-height: 500px)';
const SPREAD = '(min-width: 900px) and (min-height: 420px)';
const REDUCED = '(prefers-reduced-motion: reduce)';
const QUACK_AFTER_MS = 20_000;
const LOCK_WARNING = "Once you lock in, you're locked in. No changing it later unless you come to me or find the secret password, which I will not give out without a good reason and probably a blowjob.";
const KISS = 'Exactly zero. You owe me a kiss.';
const DONE_WARNING = 'You calling it? Final answer? Speak now or forever hold my penis. Love you bum, hope you enjoyed your choices.';
// Samuel's letter, in his words.
const LETTER = [
  "I was trying to think of how to spoil you this Christmas without doing an early Christmas, opening crazy gifts in front of your family, and also telling you to say fuck it to the budget. So don't really tell your family what this is.",
  'Now I know what you might be thinking: "Was Sam just too indecisive and didn\'t plan ahead enough to get me one of these things, and is now making me make the decision?" And to that I\'ll say, no? Kind\'ve? No, not really. I was a bit indecisive and wasn\'t sure where we were gonna land on budget with a few things. So ignore the budget and go hard as hell, ok?',
  'Maybe you\'re also thinking, "Did he pull this out of his ass completely last minute?" And to that I\'ll say, no? Kind\'ve? No, not really. I am a bit of a procrastinator, like you, my darling. But I was mostly letting my brain percolate instead of cook and trying to find out what everyone was getting you.',
  "The nicest thing about this is you can do this stuff after you know everything you got. At least for Christmas, this link expires at the end of the day, at which time, if you haven't used any of your tokens, everything will be spent on either Magic or Tennis cards.",
];

type GoldenId = 'g-board' | 'g-story' | 'g-cover';
const GOLDEN: GoldenId[] = ['g-board', 'g-story', 'g-cover'];
// The board's golden pin is a tiny coin tucked into one pin's photo, not a tile.
const TUCKED_IN = 'mailbox';
type Cell = { kind: 'pin'; pin: Pin } | { kind: 'golden'; id: GoldenId } | { kind: 'note'; id: string; text: string; sub: string };

// ------------------------------------------------------------ options + tokens

interface Config { sel: Record<string, string[]>; qty: number }

function defaults(p: Pin): Config {
  const sel: Record<string, string[]> = {};
  for (const g of p.options ?? []) sel[g.id] = g.kind === 'one' ? [g.default ?? g.choices[0].id] : [];
  return { sel, qty: 1 };
}
// Add-ons that only go with some treatments hide when another treatment is picked.
function offered(g: OptionGroup, c: Config): Choice[] {
  if (!g.requiresGroup) return g.choices;
  const picked = c.sel[g.requiresGroup] ?? [];
  return g.choices.filter(x => !x.requires || x.requires.some(r => picked.includes(r)));
}
function picks(p: Pin, c: Config): Choice[] {
  return (p.options ?? []).flatMap(g => offered(g, c).filter(x => (c.sel[g.id] ?? []).includes(x.id)));
}
// Every amount is a whole number of tokens (nearest), and a line is the sum of its parts.
const tk = (dollars: number, per: number) => Math.round(dollars / per);
const cost = (p: Pin, c: Config, per: number) => (tk(p.price, per) + picks(p, c).reduce((n, x) => n + tk(x.price, per), 0)) * c.qty;
const fromCost = (p: Pin, per: number) => tk(p.price, per) + (p.options ?? []).filter(g => g.kind === 'one').reduce((n, g) => n + Math.min(...g.choices.map(x => tk(x.price, per))), 0);
// The most specific pick wins (a color beats the style it belongs to).
const imageOf = (p: Pin, c: Config) => [...picks(p, c)].reverse().find(x => x.image)?.image ?? p.image;
// Every picture for what she's looking at: the current pick's photo first, then the rest of its set.
const photosOf = (p: Pin, c: Config) => {
  // The room's photos, then its castle's: every pick with photos adds its own, most specific first.
  const mine = [...picks(p, c)].reverse().flatMap(x => x.photos ?? []);
  const own = mine.length ? mine : p.photos ?? [];
  return [...new Set([imageOf(p, c), ...own].filter(Boolean))];
};
const urlOf = (p: Pin, c: Config) => picks(p, c).find(x => x.url)?.url ?? p.url;
const describe = (p: Pin, c: Config) => [...picks(p, c).map(x => x.label), ...(c.qty > 1 ? [`× ${c.qty}`] : [])].join(', ');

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
const pinH = (p: Pin) => (p.image ? p.h / p.w : 1.25) + 0.4;
const cellH = (c: Cell) => (c.kind === 'pin' ? pinH(c.pin) : c.kind === 'golden' ? 1.15 : 0.95);

interface Saved {
  saved: string[];
  config: Record<string, Config>;
  found: GoldenId[];
  notes: string;
  visited: boolean;
  started: boolean;
  quackSeen: boolean;
  sent: boolean;
  house: string | null; // the house choice she locked in
  locks?: string[]; // bonus pins she locked in (the castle night)
  letterAt?: number; // when Samuel's letter first showed
  letterRead?: boolean;
  ideas?: Record<string, string>; // what she wrote on the Other pin
  warned?: boolean; // saw the lock warning
  unlocked?: boolean; // used the secret password; the next lock locks everything again
  muted?: boolean; // turned the carols off
}
const EMPTY: Saved = { house: null, locks: [], saved: [], config: {}, found: [...GOLDEN], notes: '', visited: false, started: false, quackSeen: false, sent: false };
// Anything saved before the shop opens (Samuel testing) is wiped once it opens.
let OPENS_AT = 0;
const era = () => (Date.now() >= OPENS_AT ? 'open' : 'pre');
function load(): Saved {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return EMPTY;
    const v = JSON.parse(raw);
    // All three secrets are hers for good, whatever got saved or lost.
    return { ...EMPTY, ...v, config: v.config ?? {}, found: [...GOLDEN] };
  } catch {
    return EMPTY;
  }
}
function store(v: Saved) {
  try { localStorage.setItem(KEY, JSON.stringify({ ...v, era: era() })); } catch { /* private mode: it just won't remember */ }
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

const tokens = (n: number) => `${n} ${n === 1 ? 'token' : 'tokens'}`;

// A phone (or a fold-out phone in desktop mode), not a laptop. Desktop Safari reports no touch points.
function isPhoneLike() {
  const ua = navigator.userAgent;
  return /iPhone|Android/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

export default function Anthalogy({ data, look, preview, opensAt }: { data: ShopData; look: Look; preview: boolean; opensAt: number }) {
  OPENS_AT = opensAt;
  const per = data.tokenValue;
  const [st, setSt] = useState<Saved>(load);
  const update = useCallback((patch: Partial<Saved> | ((p: Saved) => Partial<Saved>)) => {
    setSt(prev => {
      const next = { ...prev, ...(typeof patch === 'function' ? patch(prev) : patch) };
      store(next);
      return next;
    });
  }, []);

  const foldWide = useMedia(FOLD_OPEN);
  const [phone] = useState(isPhoneLike);
  // On a phone the shop only opens unfolded; a laptop just opens it.
  const spreadWide = useMedia(SPREAD);
  // On her phone the shop opens whenever it's unfolded, sideways or upright; only the closed phone shows the cover.
  const foldOpen = preview || !phone || foldWide;
  const spread = spreadWide;
  const reduced = useMedia(REDUCED);
  const tiny = useMedia('(max-width: 330px)');

  const [phase, setPhase] = useState<'cover' | 'opening' | 'shop'>('cover');
  const [manual, setManual] = useState(false);
  const [filter, setFilter] = useState<string>('All');
  const query = '';
  const [openPin, setOpenPin] = useState<string | null>(null);
  // The left page jumps to the top for a closeup, and back to where she was in the shop after.
  const leftPage = useRef<HTMLElement>(null);
  const shopScroll = useRef(0);
  useEffect(() => {
    const el = leftPage.current; if (!el) return;
    if (openPin) { el.scrollTop = 0; } else { el.scrollTop = shopScroll.current; }
  }, [openPin]);
  const [view, setView] = useState<'shop' | 'board'>('shop');
  const [sending, setSending] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [thanks, setThanks] = useState<Pin | null>(null);
  // Samuel's bonus notes only show once she's actually locked the thing in.
  const [bonusNote, setBonusNote] = useState<{ pin: Pin; tokens: number; text: string } | null>(null);
  const [warnFor, setWarnFor] = useState<Pin | null>(null);
  const [fresh, setFresh] = useState<string | null>(null);
  const [askDone, setAskDone] = useState(false);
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
    if (!foldOpen && wasOpen.current && !manual) { setPhase('cover'); setOpenPin(null); }
    wasOpen.current = foldOpen;
  }, [foldOpen, manual, open]);
  useEffect(() => {
    if (!foldOpen) return;
    const t = window.setTimeout(open, reduced ? 0 : 1400);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { if (phase === 'shop' && !st.visited) update({ visited: true }); }, [phase, st.visited, update]);

  // Samuel's letter is the first page; the clock for the car wash "ad" starts when it shows.
  // Nothing scrolls behind the closed book.
  useEffect(() => { const h = document.documentElement; h.style.overflow = phase === 'shop' ? '' : 'hidden'; return () => { h.style.overflow = ''; }; }, [phase]);
  const showLetter = phase === 'shop' && !st.letterRead;
  useEffect(() => { if (showLetter && !st.letterAt) update({ letterAt: Date.now() }); }, [showLetter, st.letterAt, update]);
  // The car wash "ad": 20 seconds after the letter first appears.
  useEffect(() => {
    if (phase !== 'shop' || st.quackSeen || !st.letterAt) return;
    const t = window.setTimeout(() => setQuack(true), Math.max(0, st.letterAt + QUACK_AFTER_MS - Date.now()));
    return () => window.clearTimeout(t);
  }, [phase, st.quackSeen, st.letterAt]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3600);
    return () => window.clearTimeout(t);
  }, [toast]);

  // The donation lives behind its own button, not on the board.
  const listed = useMemo(() => data.pins.filter(p => !p.donation), [data.pins]);
  const donationPin = data.pins.find(p => p.donation);
  const rawById = useMemo(() => new Map(data.pins.map(p => [p.id, p])), [data.pins]);
  const isSaved = (id: string) => st.saved.includes(id);
  // Every choice is kept as she makes it (saved or not), so a reload or a later visit picks up where she was.
  // A saved pick that's no longer offered (a room that's gone) falls back to the first one that is.
  const cfg = (p: Pin): Config => {
    const c = st.config[p.id] ?? defaults(p);
    let sel = c.sel;
    for (const g of p.options ?? []) {
      if (g.kind !== 'one') continue;
      const fits = offered(g, { ...c, sel });
      if (fits.length && !fits.some(x => (sel[g.id] ?? []).includes(x.id))) sel = { ...sel, [g.id]: [fits[0].id] };
    }
    return sel === c.sel ? c : { ...c, sel };
  };
  const locks = st.locks ?? [];
  // Every pin she picks is locked in, unless she has the secret password.
  const isLocked = (id: string) => isSaved(id) && !st.unlocked;
  const lockBonus = locks.filter(isSaved).reduce((n, id) => n + (rawById.get(id)?.bonus?.tokens ?? 0), 0);
  const budget = data.startingTokens + st.found.length * data.goldenTokens + (st.house && isSaved(st.house) && rawById.get(st.house)?.house ? data.houseBonus : 0) + lockBonus;
  const priced = (p: Pin): Pin => p;
  const pinsById = new Map(data.pins.map(p => [p.id, priced(p)]));
  const saved = st.saved.map(id => pinsById.get(id)).filter((p): p is Pin => !!p);
  const spent = saved.reduce((n, p) => n + cost(p, cfg(p), per), 0);
  const left = budget - spent;
  const found = st.found.length;

  const nope = (id: string) => { setShake(id); window.setTimeout(() => setShake(null), 500); };
  const findGolden = (g: GoldenId) => {
    if (st.found.includes(g)) return;
    const n = st.found.length + 1;
    update(p => ({ found: [...p.found, g] }));
    setToast(n >= data.hiddenPins ? "That's all three. Spend it, or save it for London." : `You found a secret. ${data.goldenTokens} more tokens to spend.`);
  };
  // Lock from a tile or the closeup. The first time, Samuel's warning comes first.
  const lockIn = (p: Pin, confirmed = false) => {
    if (isSaved(p.id)) { if (!st.unlocked) nope(p.id); return; }
    const c = cfg(p);
    const surprise = p.house && !(st.house && isSaved(st.house)) ? data.houseBonus : p.bonus ? p.bonus.tokens : 0;
    if (cost(p, c, per) > left + surprise) { nope(p.id); setOpenPin(p.id); return; }
    if (!st.warned && !confirmed) { setWarnFor(p); return; }
    update(prev => ({
      saved: [...prev.saved, p.id], config: { ...prev.config, [p.id]: c }, sent: false, warned: true, unlocked: false,
      house: p.house && !(prev.house && prev.saved.includes(prev.house)) ? p.id : prev.house,
      locks: p.bonus ? [...(prev.locks ?? []).filter(x => x !== p.id), p.id] : prev.locks,
    }));
    const zero = left + surprise - cost(p, c, per) === 0;
    if (surprise) setBonusNote({ pin: p, tokens: surprise, text: `${(p.bonus ? p.bonus.said : data.houseSaid) ?? `${surprise} bonus tokens.`}${zero ? ` ${KISS}` : ''}` });
    else setToast(zero ? `Locked in. ${KISS}` : 'Locked in.');
    setFresh(p.id); window.setTimeout(() => setFresh(f => (f === p.id ? null : f)), 2400);
  };
  // Options can change until it's locked.
  const setCfg = (p: Pin, next: Config) => {
    if (isLocked(p.id)) return;
    if (!isSaved(p.id)) { update(prev => ({ config: { ...prev.config, [p.id]: next } })); return; }
    if (cost(p, next, per) - cost(p, cfg(p), per) > left) { nope(p.id); return; }
    update(prev => ({ config: { ...prev.config, [p.id]: next }, sent: false }));
  };
  const unlock = async (password: string) => {
    const res = await fetch('/api/anthalogy/unlock', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password }) }).then(r => r.json()).catch(() => ({ ok: false }));
    if (res.ok) { update({ unlocked: true }); setToast('Unlocked. Change what you like, then lock it back in.'); }
    return !!res.ok;
  };
  // A donation: the amount she types is the token count.
  const donate = (p: Pin, n: number) => {
    const amount = Math.floor(n);
    if (!(amount >= 1)) { nope(p.id); return; }
    const already = isSaved(p.id) ? cost(p, cfg(p), per) : 0;
    if (amount - already > left) { nope(p.id); return; }
    update(prev => ({ saved: prev.saved.includes(p.id) ? prev.saved : [...prev.saved, p.id], config: { ...prev.config, [p.id]: { sel: {}, qty: amount } }, sent: false }));
    setThanks(p);
  };
  const remove = (id: string) => isLocked(id) ? undefined : update(prev => ({ saved: prev.saved.filter(x => x !== id), sent: false }));

  const shareText = () => [
    'My Anthalogy picks', '',
    ...saved.map(p => {
      const c = cfg(p), d = describe(p, c);
      return `• ${p.name}${d ? ` (${d})` : ''}, ${tokens(cost(p, c, per))}${p.other && st.ideas?.[p.id]?.trim() ? `\n  Her idea: ${st.ideas[p.id].trim()}` : ''}${(p.ask ?? []).map(f => st.ideas?.[`${p.id}.${f.id}`]?.trim() ? `\n  ${f.label}: ${st.ideas[`${p.id}.${f.id}`].trim()}` : '').join('')}${urlOf(p, c) ? `\n  ${urlOf(p, c)}` : ''}`;
    }),
    '', `Spent: ${spent} of ${budget} tokens`, `London fund: ${tokens(left)}`,
    ...(left === 0 && saved.length ? ['She ended at exactly zero, so she owes you a kiss.'] : []),
    ...(st.notes.trim() ? ['', `Notes: ${st.notes.trim()}`] : []),
  ].join('\n');
  const send = async () => {
    const text = shareText();
    // Straight to Samuel's inbox; the share sheet is only the backup if that fails.
    try {
      const r = await fetch('/api/anthalogy/picks', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text }), keepalive: true });
      if (r.ok) { update({ sent: true }); setToast('Sent to Samuel. Merry Christmas, bum.'); return; }
    } catch { /* fall through to sharing */ }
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
    const words = (p: Pin) => `${p.name} ${p.maker} ${p.board} ${p.caption} ${p.material} ${(p.options ?? []).flatMap(g => g.choices.map(c => c.label)).join(' ')}`.toLowerCase();
    const match = (p: Pin) => (filter === 'All' || p.board === filter) && (!q || words(p).includes(q));
    const list: Cell[] = listed.filter(match).map(pin => ({ kind: 'pin', pin }));
    if (filter === 'All' && !q) {
      list.splice(Math.min(3, list.length), 0, { kind: 'note', id: 'n1', text: 'Everything here was picked for you.', sub: 'One big thing, or a few small ones.' });
    }
    if (filter === 'Storybook' && !q && !st.found.includes('g-story')) list.push({ kind: 'golden', id: 'g-story' });
    return list;
  }, [listed, filter, q, st.found]);

  const layout = spread ? 'spread' : foldWide ? 'upright' : 'narrow';
  const cols = layout === 'upright' ? 3 : tiny ? 1 : 2;
  const pin = openPin ? pinsById.get(openPin) ?? null : null;
  const more = pin ? listed.filter(p => p.board === pin.board && p.id !== pin.id).concat(listed.filter(p => p.board !== pin.board && p.id !== pin.id)).slice(0, 6) : [];

  const tile = (raw: Pin, i: number) => {
    const p = priced(raw);
    const on = isSaved(p.id);
    return (
      <PinTile
        key={p.id} pin={p} i={i} n={listed.indexOf(raw) + 1} look={look} saved={on} locked={isLocked(p.id)} shake={shake === p.id}
        image={p.bonus || (p.keepTile && !on) ? p.image : imageOf(p, cfg(p))} price={on ? cost(p, cfg(p), per) : fromCost(p, per)} from={!on && !!p.options?.length}
        onOpen={() => setOpenPin(p.id)} onSave={() => ((p.options?.length || p.donation || p.other) && !on ? setOpenPin(p.id) : lockIn(p))}
      />
    );
  };

  const closeupFor = (part?: 'media' | 'info') => pin && (
    <Closeup part={part}
      pin={pin} look={look} saved={isSaved(pin.id)} tucked={pin.id === TUCKED_IN && !st.found.includes('g-board') ? () => findGolden('g-board') : undefined} left={left} per={per} cfg={cfg(pin)} shake={shake === pin.id}
      onCfg={c => setCfg(pin, c)} onClose={() => setOpenPin(null)} onSave={() => lockIn(pin)} locked={isLocked(pin.id)} onDonate={n => donate(pin, n)} idea={st.ideas?.[pin.id] ?? ''} onIdea={t => update(prev => ({ ideas: { ...(prev.ideas ?? {}), [pin.id]: t }, sent: false }))} answers={Object.fromEntries((pin.ask ?? []).map(f => [f.id, st.ideas?.[`${pin.id}.${f.id}`] ?? '']))} onAnswer={(k, t) => update(prev => ({ ideas: { ...(prev.ideas ?? {}), [`${pin.id}.${k}`]: t }, sent: false }))}
      more={more} renderMore={(p, i) => tile(p, i)}
    />
  );
  const closeup = closeupFor();

  const boardView = (
    <BoardView
      saved={saved} isLocked={isLocked} cfg={cfg} per={per} spent={spent} budget={budget} left={left} found={found} total={data.hiddenPins}
      notes={st.notes} onNotes={notes => update({ notes })} onRemove={remove} onOpen={setOpenPin} onUnlock={unlock} unlocked={!!st.unlocked}
      onSend={() => setAskDone(true)} sent={st.sent} copied={copied} fresh={fresh}
    />
  );

  const shop = !st.letterRead ? (
    <div className={s.letter}>
      <p className={s.letterHi}>Well my love,</p>
      {LETTER.map((t, i) => <p key={i} className={s.letterP}>{t}</p>)}
      <button className={s.primary} onClick={() => update({ letterRead: true })}>Open the shop</button>
    </div>
  ) : !st.started ? (
    <div className={s.intro}>
      <p className={s.introLine}>A little shop with only one customer.</p>
      <p className={s.introSub}>Everything here was picked for you.</p>
      <p className={s.introRules}>
        You have <Tok n={data.startingTokens} /> tokens to spend. Three secrets are hidden in here.
        Whatever you don&apos;t spend goes to the London fund. Or, if you don&apos;t get anything, it all goes to me.
      </p>
      <button className={s.primary} onClick={() => update({ started: true })}>Start looking</button>
    </div>
  ) : (
    <>
      <nav className={s.filters} aria-label="Boards">
        {['All', ...data.boards.filter(b => listed.some(p => p.board === b))].map(b => (
          <button key={b} className={`${s.chip} ${filter === b ? s.chipOn : ''}`} onClick={() => setFilter(b)}>
            {b}<sup className={s.chipN}>{b === 'All' ? listed.length : listed.filter(p => p.board === b).length}</sup>
          </button>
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
                <button key={c.id} className={s.golden} onClick={() => findGolden(c.id)} aria-label="A secret" style={{ '--d': `${Math.min(i, 10) * 50}ms` } as CSSProperties}>
                  <span className={s.goldenFace}><span className={s.goldenMark}>A</span></span>
                </button>
              ) : tile(c.pin, i))}
            </div>
          ))}
        </div>
      ) : <p className={s.none}>Nothing here by that name. Try another word.</p>}
      <p className={s.foot}>
        Golden pins found: {found} of {data.hiddenPins}
      </p>
      <p className={s.colophon}>Funded by love, side hustles and tennis cards</p>
      <p className={s.credits}>Piano carols by Kevin MacLeod (CC BY) and Bernd Krueger (CC BY-SA), and public domain recordings, from Wikimedia Commons.</p>
      <button className={s.closeBook} onClick={() => setPhase('cover')}>{look === 'salon' ? 'Back to the poster' : 'Close the book'}</button>
    </>
  );

  return (
    <div className={s.root} data-look={look} data-layout={layout} data-phase={phase}>
      <div className={s.shop} aria-hidden={phase !== 'shop'} style={phase === 'cover' ? { display: 'none' } : undefined}>
        <div className={layout === 'spread' ? s.spread : s.single}>
          <section className={s.page} ref={leftPage} onScroll={e => { if (!openPin) shopScroll.current = e.currentTarget.scrollTop; }}>
            <header className={s.head}>
              <Monogram className={s.monoSmall} />
              <span className={s.title}>{data.title}</span>
              <Carols muted={!!st.muted} onToggle={() => update(prev => ({ muted: !prev.muted }))} />
              {donationPin && <button className={s.donateBtn} onClick={() => setOpenPin(donationPin.id)}><span>Donate</span></button>}
              <div className={`${s.purse} ${shake ? s.shakeIt : ''}`} aria-live="polite">
                <span className={s.purseAmount}><Coin />{left}</span>
                <span className={s.purseLabel}>tokens left</span>
              </div>
            </header>
            {layout === 'spread' ? (pin ? closeupFor('media') : shop) : view === 'board' ? <div className={s.boardPage}>{boardView}</div> : shop}
          </section>

          {layout === 'spread' && (
            <>
              <div className={s.gutter} aria-hidden />
              <section className={`${s.page} ${s.right}`} key={pin ? `pin-${pin.id}` : 'board'}>{pin ? closeupFor('info') : boardView}</section>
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
            <span className={s.dockMeta}><Coin />{spent} <span>of {budget}</span></span>
          </nav>
        )}
      </div>

      {pin && phase === 'shop' && layout !== 'spread' && <div className={s.closeupWrap}>{closeup}</div>}

      {sending && phase === 'shop' && layout !== 'spread' && (
        <div className={s.modalWrap} onClick={() => setSending(false)}>
          <div className={s.modal} onClick={e => e.stopPropagation()}>
            <button className={s.x} onClick={() => setSending(false)} aria-label="Close">×</button>
            <div className={s.modalBody}>
              <SendSlip saved={saved} cfg={cfg} per={per} spent={spent} budget={budget} left={left} notes={st.notes} onNotes={notes => update({ notes })} onSend={send} sent={st.sent} copied={copied} />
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

      {askDone && (
        <div className={s.modalWrap} onClick={() => setAskDone(false)}>
          <div className={`${s.modal} ${s.thanks}`} onClick={e => e.stopPropagation()} role="dialog" aria-label="All done?">
            <button className={s.x} onClick={() => setAskDone(false)} aria-label="Close">×</button>
            <p className={s.warnKicker}>All done?</p>
            <p className={s.thanksText}>{DONE_WARNING}</p>
            <button className={s.primary} onClick={() => { setAskDone(false); send(); }}>Final answer</button>
            <button className={s.closeBook} onClick={() => setAskDone(false)}>Not yet</button>
          </div>
        </div>
      )}

      {warnFor && (
        <div className={s.modalWrap} onClick={() => setWarnFor(null)}>
          <div className={`${s.modal} ${s.thanks}`} onClick={e => e.stopPropagation()} role="dialog" aria-label="Before you lock it in">
            <button className={s.x} onClick={() => setWarnFor(null)} aria-label="Close">×</button>
            <p className={s.warnKicker}>Before you lock it in</p>
            <p className={s.thanksText}>{LOCK_WARNING}</p>
            <button className={s.primary} onClick={() => { const p = warnFor; setWarnFor(null); lockIn(p, true); }}>Lock it in</button>
            <button className={s.closeBook} onClick={() => setWarnFor(null)}>Not yet</button>
          </div>
        </div>
      )}

      {bonusNote && (
        <div className={s.modalWrap} onClick={() => setBonusNote(null)}>
          <div className={`${s.modal} ${s.thanks}`} onClick={e => e.stopPropagation()} role="dialog" aria-label="Surprise">
            <button className={s.x} onClick={() => setBonusNote(null)} aria-label="Close">×</button>
            <p className={s.warnKicker}>Locked in. Surprise.</p>
            <p className={s.bonusBig}><Coin />+{bonusNote.tokens}</p>
            <p className={s.thanksText}>{bonusNote.text}</p>
            {bonusNote.pin.bonus && bonusNote.pin.fromSamuel && <p className={s.fromSam}><span>From Samuel</span>{bonusNote.pin.fromSamuel}</p>}
            <button className={s.primary} onClick={() => setBonusNote(null)}>Thanks, bum</button>
          </div>
        </div>
      )}

      {thanks?.donation && (
        <div className={s.modalWrap} onClick={() => setThanks(null)}>
          <div className={`${s.modal} ${s.thanks}`} onClick={e => e.stopPropagation()}>
            <button className={s.x} onClick={() => setThanks(null)} aria-label="Close">×</button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className={s.thanksPhoto} src={thanks.donation.photo} alt="Samuel" />
            <p className={s.thanksText}>{thanks.donation.thanks}</p>
            <button className={s.primary} onClick={() => setThanks(null)}>You&apos;re welcome</button>
          </div>
        </div>
      )}

      {quack && phase === 'shop' && (
        <div className={`${s.modalWrap} ${layout === 'spread' ? s.halfRight : ''}`}>
          <div className={s.ad} role="dialog" aria-label="An ad">
            <span className={s.adTag}>Ad</span>
            <button className={s.x} onClick={() => { setQuack(false); update({ quackSeen: true }); }} aria-label="Close">×</button>
            <span className={s.adLogo}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/anthalogy/quickquack.svg" alt="Quick Quack Car Wash" />
            </span>
            <p className={s.adKicker}>A word from our sponsor</p>
            <h3 className={s.adHead}>1 Free Month of Quick Quack Ceramic Wash</h3>
            <p className={s.adSub}>Already paid for. Shiny car through January 23.</p>
            <p className={s.adNote}><span>From Samuel</span>I know this barely counts, but normally I wouldn&apos;t pay for a membership. It was an intentional choice I thought you&apos;d appreciate, since it&apos;s going to be salty and snowy for at least a month.</p>
            <button className={s.adBtn} onClick={() => { setQuack(false); update({ quackSeen: true }); }}>Quack. Got it.</button>
          </div>
        </div>
      )}

      {phase !== 'shop' && (
        <div className={`${s.cover} ${phase === 'opening' ? s.opening : ''}`}>
          <div className={s.coverArt} onClick={() => { if (foldOpen) open(); }}>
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
              <CoverBook title={data.title} />
            )}
            {st.visited && !st.found.includes('g-cover') && (
              <button className={s.coverGolden} onClick={e => { e.stopPropagation(); findGolden('g-cover'); }} aria-label="A secret">
                <span className={s.goldenMark}>A</span>
              </button>
            )}
          </div>
          <p className={s.coverFund}>Funded by love, side hustles and tennis cards</p>
          <p className={s.coverHint}>{foldOpen ? (phase === 'opening' ? 'Opening…' : 'Tap the book to open it') : (foldWide ? 'Turn it sideways to open the shop' : 'Open your phone to open the shop')}</p>
          {preview && <button className={s.coverHere} onClick={() => { setManual(true); open(); }}>Open it here instead</button>}
          {toast && <div className={s.toast} role="status">{toast}</div>}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------

function PinTile({ pin, i, n, look, saved, locked, shake, image, price, from, onOpen, onSave }: {
  pin: Pin; i: number; n: number; look: Look; saved: boolean; locked: boolean; shake: boolean; image: string; price: number; from: boolean; onOpen: () => void; onSave: () => void;
}) {
  return (
    <div className={`${s.tile} ${saved ? s.tileSaved : ''}`} style={{ '--d': `${Math.min(i, 10) * 50}ms` } as CSSProperties}>
      <div className={s.tileImg}>
        <button className={s.tileOpen} onClick={onOpen} aria-label={`Open ${pin.name}`}><Photo pin={pin} image={image} /></button>
        <button className={`${s.save} ${saved ? s.saveOn : ''} ${shake ? s.shakeIt : ''}`} onClick={onSave}>{saved ? (locked ? 'Locked' : 'Unlocked') : 'Lock'}</button>
        <span className={s.priceChip}><Coin />{price}</span>
        {saved && look === 'salon' && <span className={s.redDot} aria-hidden />}
      </div>
      <button className={s.tileMeta} onClick={onOpen} tabIndex={-1}>
        <span className={s.tileTop}>
          <span className={s.tileNo}>No. {String(n).padStart(2, '0')}</span>
          <span className={s.tilePrice}>{from && <em>from </em>}<Coin />{price}</span>
        </span>
        <span className={s.tileName}>{pin.item}</span>
        <span className={s.tileMaker}>{pin.maker}</span>
      </button>
    </div>
  );
}

function DonateBox({ saved, left, onDonate }: { saved: number; left: number; onDonate: (n: number) => void }) {
  const [v, setV] = useState(saved ? String(saved) : '');
  const n = Number(v);
  return (
    <form className={s.donate} onSubmit={e => { e.preventDefault(); onDonate(n); }}>
      <label className={s.optLabel} htmlFor="donate-amount">How many tokens?</label>
      <div className={s.donateRow}>
        <span className={s.donateCoin}><Coin /></span>
        <input id="donate-amount" className={s.donateInput} inputMode="numeric" pattern="[0-9]*" placeholder="0" value={v} onChange={e => setV(e.target.value.replace(/[^0-9]/g, '').slice(0, 3))} />
        <button className={s.primary} type="submit" disabled={!(n >= 1) || n - saved > left}>{saved ? 'Update' : 'Donate'}</button>
      </div>
      {n - saved > left && <p className={s.need}>You only have {left + saved} to give.</p>}
    </form>
  );
}

function Closeup({ part, pin, tucked, locked, answers, onAnswer, saved, left, per, cfg, shake, onCfg, onClose, onSave, onDonate, idea, onIdea, more, renderMore }: {
  part?: 'media' | 'info'; pin: Pin; look: Look; saved: boolean; left: number; per: number; cfg: Config; shake: boolean;
  onCfg: (c: Config) => void; onClose: () => void; onSave: () => void; onDonate: (n: number) => void; idea: string; onIdea: (t: string) => void; tucked?: () => void; locked: boolean; answers: Record<string, string>; onAnswer: (k: string, t: string) => void;
  more: Pin[]; renderMore: (p: Pin, i: number) => ReactNode;
}) {
  const total = cost(pin, cfg, per);
  const short = !saved && total > left;
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { ref.current?.scrollTo({ top: 0 }); }, [pin.id]);
  const pick = (g: OptionGroup, id: string) => {
    const cur = cfg.sel[g.id] ?? [];
    const next = g.kind === 'one' ? [id] : cur.includes(id) ? cur.filter(x => x !== id) : [...cur, id];
    const c: Config = { ...cfg, sel: { ...cfg.sel, [g.id]: next } };
    // A one-of-a-kind group that hangs off this one (the rooms of a castle) moves to a choice that still fits.
    for (const d of pin.options ?? []) {
      if (d.requiresGroup !== g.id || d.kind !== 'one') continue;
      const fits = offered(d, c);
      if (!fits.some(x => (c.sel[d.id] ?? []).includes(x.id)) && fits.length) c.sel[d.id] = [fits[0].id];
    }
    onCfg(c);
  };
  const max = pin.maxQty ?? 1;
  const media = part !== 'info', info = part !== 'media';
  const lockBtn = !pin.donation && (
    <button className={`${s.saveBig} ${saved ? s.saveOn : ''} ${short ? s.saveShort : ''} ${shake ? s.shakeIt : ''}`} onClick={onSave}>
      {saved ? (locked ? 'Locked' : 'Unlocked') : 'Lock'}
    </button>
  );
  // A note tied to bonus tokens waits until it's locked in.
  const note = pin.fromSamuel && (!pin.bonus || saved) ? pin.fromSamuel : null;
  return (
    <div className={`${s.closeup} ${part === 'info' ? s.closeInfo : ''}`} ref={ref} role="dialog" aria-label={pin.name}>
      {media && <>
      <div className={s.closeBar}>
        <button className={s.back} onClick={onClose} aria-label="Back"><BackIcon /></button>
        {!part && lockBtn}
      </div>
      <div className={s.closeImg}>
        <Gallery key={photosOf(pin, cfg).join('|')} pin={pin} photos={photosOf(pin, cfg)} />
        {tucked && <button className={s.tucked} onClick={tucked} aria-label="A secret" />}
      </div>
      </>}
      {info && <div className={s.closeBody}>
        <div className={s.makerRow}>
          <span className={s.avatar}>{pin.maker.replace(/^The /, '')[0]}</span>
          <span className={s.makerText}><strong>{pin.maker}</strong><span>{pin.board}</span></span>
        </div>
        <h2 className={s.closeTitle}>{pin.item}</h2>
        <p className={s.closeCaption}>{pin.caption}</p>
        {note && <p className={s.fromSam}><span>From Samuel</span>{note}</p>}
        {saved && pin.bonus?.said && <p className={s.fromSam}><span>Bonus</span>{pin.bonus.said}</p>}
        {pin.gallery?.length ? (
          <div className={s.gallery}>
            {pin.galleryTitle && <p className={s.galleryHead}>{pin.galleryTitle}</p>}
            <div className={s.galleryGrid}>
              {pin.gallery.map(g => (
                <div key={g.url} className={s.galleryItem}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={g.image} alt="" loading="lazy" />
                  <span>{g.title}</span>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {(pin.options ?? []).map(g => {
          const list = offered(g, cfg);
          if (!list.length) return null;
          const swatches = list.every(c => c.image);
          let section = '';
          return (
            <fieldset key={g.id} className={s.optGroup}>
              <legend className={s.optLabel}>{g.label}{g.kind === 'many' && <span> pick any</span>}</legend>
              {swatches ? (
                <div className={`${s.swatches} ${list.length === 4 ? s.swatches2 : ''}`}>
                  {list.map(c => {
                    const on = (cfg.sel[g.id] ?? []).includes(c.id);
                    return (
                      <button key={c.id} className={`${s.swatch} ${on ? s.optOn : ''}`} onClick={() => pick(g, c.id)} aria-pressed={on}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={c.image} alt="" />
                        <span>{c.label}</span>
                        {c.note && <em className={s.swatchNote}>{c.note}</em>}
                      </button>
                    );
                  })}
                </div>
              ) : list.map(c => {
                const on = (cfg.sel[g.id] ?? []).includes(c.id);
                const head = c.section && c.section !== section ? (section = c.section) : null;
                const t = tk(c.price, per);
                return (
                  <div key={c.id}>
                    {head && <p className={s.optSection}>{head}</p>}
                    <button className={`${s.opt} ${on ? s.optOn : ''}`} onClick={() => pick(g, c.id)} aria-pressed={on}>
                      <span className={g.kind === 'one' ? s.radio : s.check} aria-hidden />
                      <span className={s.optText}><strong>{c.label}</strong>{c.note && <span>{c.note}</span>}</span>
                      <span className={s.optPrice}>{g.kind === 'many' ? '+' : ''}<Coin />{t}</span>
                    </button>
                  </div>
                );
              })}
              {list.filter(c => c.about && (cfg.sel[g.id] ?? []).includes(c.id)).map(c => <p key={c.id} className={s.optAbout}>{c.about}</p>)}
              {list.filter(c => c.near?.length && (cfg.sel[g.id] ?? []).includes(c.id)).map(c => (
                <div key={`${c.id}-near`} className={s.near}>
                  <p className={s.nearHead}>Around it</p>
                  <ul>{c.near!.map(n => <li key={n}>{n}</li>)}</ul>
                </div>
              ))}
            </fieldset>
          );
        })}

        {pin.ask?.map(f => (
          <label key={f.id} className={s.idea}>
            <span className={s.optLabel}>{f.label}</span>
            <input className={s.secretInput} value={answers[f.id] ?? ''} onChange={e => onAnswer(f.id, e.target.value)} placeholder={f.placeholder} disabled={locked} />
          </label>
        ))}
        {pin.other && (
          <label className={s.idea}>
            <span className={s.optLabel}>{pin.other.prompt}</span>
            <textarea className={s.notes} rows={4} value={idea} onChange={e => onIdea(e.target.value)} placeholder="Tell him what it is, and where to find it." />
          </label>
        )}
        {pin.donation && (
          <DonateBox key={pin.id} saved={saved ? cfg.qty : 0} left={left} onDonate={onDonate} />
        )}
        {max > 1 && !pin.donation && (
          <div className={s.qty}>
            <span className={s.optLabel}>How many</span>
            <button onClick={() => onCfg({ ...cfg, qty: Math.max(1, cfg.qty - 1) })} disabled={cfg.qty <= 1} aria-label="One fewer">−</button>
            <strong>{cfg.qty}</strong>
            <button onClick={() => onCfg({ ...cfg, qty: Math.min(max, cfg.qty + 1) })} disabled={cfg.qty >= max} aria-label="One more">+</button>
          </div>
        )}

        {!pin.donation && (
        <div className={s.closeFacts}>
          <span className={s.closePrice}><Coin />{total}</span>
          <span className={s.closeMaterial}>{pin.options?.length ? describe(pin, cfg) : pin.material}</span>
          {part === 'info' && lockBtn}
        </div>
        )}
        {short && <p className={s.need}>You need {total - left} more {total - left === 1 ? 'token' : 'tokens'}.</p>}
        {saved && <p className={s.savedNote}>{locked ? 'Locked in. It\'s on your board.' : 'Unlocked for now. Change anything above.'}</p>}
        {part === 'info' && <button className={s.closeBook} onClick={onClose}>Back to my locks</button>}
      </div>}
      {media && more.length > 0 && (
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

// Swipe through every photo of it, right here.
function Gallery({ pin, photos }: { pin: Pin; photos: string[] }) {
  const [at, setAt] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  if (photos.length < 2) return <Photo pin={pin} image={photos[0]} big />;
  const go = (i: number) => { const el = ref.current; if (el) el.scrollTo({ left: i * el.clientWidth, behavior: 'smooth' }); };
  return (
    <div className={s.gallerySwipe}>
      <div className={s.galleryTrack} ref={ref} onScroll={e => { const el = e.currentTarget; setAt(Math.round(el.scrollLeft / Math.max(1, el.clientWidth))); }}>
        {photos.map((src, i) => (
          <span key={src} className={`${s.photo} ${s.photoBig} ${s.gallerySlide}`} style={{ aspectRatio: pin.galleryAspect ?? `${pin.w} / ${pin.h}` }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt={`${pin.name}, photo ${i + 1}`} loading={i ? 'lazy' : 'eager'} />
          </span>
        ))}
      </div>
      {at > 0 && <button className={`${s.galleryArrow} ${s.galleryPrev}`} onClick={() => go(at - 1)} aria-label="Previous photo">‹</button>}
      {at < photos.length - 1 && <button className={`${s.galleryArrow} ${s.galleryNext}`} onClick={() => go(at + 1)} aria-label="Next photo">›</button>}
      <div className={s.galleryDots} aria-hidden>{photos.map((src, i) => <span key={src} className={i === at ? s.dotOn : ''} />)}</div>
    </div>
  );
}

function Photo({ pin, image, big }: { pin: Pin; image?: string; big?: boolean }) {
  const src = image ?? pin.image;
  if (!src) {
    return (
      <span className={`${s.photo} ${s.noPhoto}`} style={{ aspectRatio: big ? '1 / 1' : '4 / 5' }}>
        <Monogram className={s.noPhotoMono} />
        <span className={s.noPhotoName}>{pin.item}</span>
        <span className={s.noPhotoMaker}>{pin.maker}</span>
      </span>
    );
  }
  return (
    <span className={`${s.photo} ${big ? s.photoBig : ''}`} style={{ aspectRatio: `${pin.w} / ${pin.h}` }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={pin.name} loading="lazy" />
    </span>
  );
}

function SecretPassword({ onUnlock }: { onUnlock: (pw: string) => Promise<boolean> }) {
  const [open, setOpen] = useState(false);
  const [v, setV] = useState('');
  const [bad, setBad] = useState(false);
  if (!open) return <button className={s.closeBook} onClick={() => setOpen(true)}>Know the secret password?</button>;
  return (
    <form className={s.secret} onSubmit={async e => { e.preventDefault(); setBad(!(await onUnlock(v))); }}>
      <input className={s.secretInput} value={v} onChange={e => { setV(e.target.value); setBad(false); }} placeholder="Secret password" autoCapitalize="none" autoCorrect="off" aria-label="Secret password" />
      <button className={s.primary} type="submit" disabled={!v.trim()}>Unlock</button>
      {bad && <p className={s.need}>Nope. Go ask Samuel.</p>}
    </form>
  );
}

function BoardView(p: {
  saved: Pin[]; isLocked: (id: string) => boolean; cfg: (x: Pin) => Config; per: number; spent: number; budget: number; left: number; found: number; total: number; notes: string; sent: boolean; copied: boolean;
  onNotes: (v: string) => void; onRemove: (id: string) => void; onOpen: (id: string) => void; onSend: () => void;
  onUnlock: (pw: string) => Promise<boolean>; unlocked: boolean; fresh: string | null;
}) {
  const pics = p.saved.map(x => imageOf(x, p.cfg(x))).filter(Boolean).slice(0, 3);
  return (
    <div className={s.board}>
      {pics.length > 0 && <div className={s.collage}>
        {[0, 1, 2].map(k => (
          <span key={k} className={s.collageCell}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {pics[k] && <img src={pics[k]} alt="" />}
          </span>
        ))}
      </div>}
      <h2 className={s.boardTitle}>My locks</h2>
      <p className={s.boardSub}>{p.saved.length} {p.saved.length === 1 ? 'lock' : 'locks'} · {p.spent} of {p.budget} tokens · secrets {p.found} of {p.total}</p>
      <p className={s.boardNote}>Here are the things you like so far, ticaboo.</p>
      {p.saved.length ? (
        <ul className={s.boardList}>
          {p.saved.map(x => {
            const c = p.cfg(x), img = imageOf(x, c), d = describe(x, c);
            return (
              <li key={x.id} className={`${s.boardRow} ${p.fresh === x.id ? s.boardRowNew : ''}`}>
                <button className={s.boardThumb} onClick={() => p.onOpen(x.id)} aria-label={`Open ${x.name}`}>
                  {img ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={img} alt="" />
                  ) : <Monogram className={s.noPhotoMono} />}
                </button>
                <span className={s.boardText}><strong>{x.item}</strong><span>{d || x.maker}</span></span>
                <span className={s.boardPrice}><Coin />{cost(x, c, p.per)}</span>
                {p.isLocked(x.id) ? <span className={s.boardLock}>Locked</span> : <button className={s.boardRemove} onClick={() => p.onRemove(x.id)} aria-label={`Remove ${x.name}`}>×</button>}
              </li>
            );
          })}
        </ul>
      ) : null}
      {p.saved.length > 0 && !p.unlocked && <SecretPassword onUnlock={p.onUnlock} />}
      <div className={s.london}>
        <span className={s.londonLabel}>London fund</span>
        <span className={s.londonAmount}><Coin />{p.left}</span>
        <span className={s.londonNote}>{p.left === 0 && p.saved.length ? KISS : <>Whatever you don&apos;t spend goes here.</>}</span>
      </div>
      {p.saved.length > 0 && (
        <SendSlip saved={p.saved} cfg={p.cfg} per={p.per} spent={p.spent} budget={p.budget} left={p.left} notes={p.notes} onNotes={p.onNotes} onSend={p.onSend} sent={p.sent} copied={p.copied} compact />
      )}
    </div>
  );
}

function SendSlip(p: { saved: Pin[]; cfg: (x: Pin) => Config; per: number; spent: number; budget: number; left: number; notes: string; sent: boolean; copied: boolean; compact?: boolean; onNotes: (v: string) => void; onSend: () => void }) {
  return (
    <div className={s.slip}>
      {!p.compact && (
        <>
          <h2 className={s.slipTitle}>Your picks</h2>
          <ul className={s.slipList}>
            {p.saved.map(x => <li key={x.id}><span>{x.name}</span><span><Coin />{cost(x, p.cfg(x), p.per)}</span></li>)}
            <li className={s.slipTotal}><span>Spent</span><span><Coin />{p.spent} of {p.budget}</span></li>
            <li><span>London fund</span><span><Coin />{p.left}</span></li>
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
        <button className={s.primary} onClick={p.onSend} disabled={!p.saved.length}>I&apos;m Done Bum</button>
      )}
    </div>
  );
}

// Piano carols, quietly, on a loop. Phones only allow sound after a tap, so the first tap anywhere starts them.
const CAROLS = ['angels', 'silent', 'tree', 'joy'].map(n => `/anthalogy/music/${n}.m4a`);
function Carols({ muted, onToggle }: { muted: boolean; onToggle: () => void }) {
  const audio = useRef<HTMLAudioElement>(null);
  const track = useRef(0);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    const a = audio.current; if (!a) return;
    a.volume = 0.45;
    if (muted) { a.pause(); return; }
    const start = () => { a.play().catch(() => {}); };
    start(); // works if she's already tapped once
    window.addEventListener('pointerdown', start, { once: true, capture: true });
    const away = () => { if (document.hidden) a.pause(); else start(); };
    document.addEventListener('visibilitychange', away);
    return () => { window.removeEventListener('pointerdown', start, { capture: true }); document.removeEventListener('visibilitychange', away); };
  }, [muted]);
  const next = () => {
    const a = audio.current; if (!a) return;
    track.current = (track.current + 1) % CAROLS.length;
    a.src = CAROLS[track.current];
    a.play().catch(() => {});
  };
  const on = !muted && playing;
  return (
    <>
      <audio ref={audio} src={CAROLS[0]} preload="none" onEnded={next} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} />
      <button className={`${s.carols} ${on ? s.carolsOn : ''}`} onClick={e => { e.stopPropagation(); onToggle(); }} aria-label={muted ? 'Play the carols' : 'Mute the carols'} aria-pressed={!muted}>
        <svg viewBox="0 0 24 24" aria-hidden>
          <path d="M9 17.5V5.5l10-2v12" />
          <circle cx="6.5" cy="17.5" r="2.5" />
          <circle cx="16.5" cy="15.5" r="2.5" />
          {muted && <path d="M3.5 3.5l17 17" />}
        </svg>
      </button>
    </>
  );
}

// A token: a small gilt coin with the A on it.
function Coin() {
  return (
    <svg className={s.coin} viewBox="0 0 20 20" aria-hidden>
      <circle cx="10" cy="10" r="9" className={s.coinFace} />
      <circle cx="10" cy="10" r="6.8" className={s.coinRing} />
      <path d={A_PATH} transform="translate(10 10) scale(0.2) translate(-32 -32.1)" className={s.coinA} />
    </svg>
  );
}
function Tok({ n }: { n: number }) {
  return <span className={s.tokInline}><Coin />{n}</span>;
}

// One A, drawn to sit dead center in every seal and coin.
const A_PATH = "M32 14.6 L45 48 H48 V49.6 H37.5 V48 H40.3 L37.2 39.8 H26.8 L23.7 48 H26.5 V49.6 H16 V48 H19 Z M28.3 36.2 H35.7 L32 26.2 Z";

export function Monogram({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 64 64" aria-hidden>
      <circle cx="32" cy="32" r="30" className={s.sealOuter} />
      <circle cx="32" cy="32" r="25.5" className={s.sealRing} />
      <path d={A_PATH} className={s.sealA} />
    </svg>
  );
}

const HomeIcon = () => (<svg className={s.icon} viewBox="0 0 24 24" aria-hidden><path d="M3.5 10.5 12 3.5l8.5 7V20a.5.5 0 0 1-.5.5h-5v-6h-6v6H4a.5.5 0 0 1-.5-.5z" /></svg>);
const BoardIcon = () => (<svg className={s.icon} viewBox="0 0 24 24" aria-hidden><rect x="3.5" y="3.5" width="7" height="10" rx="2" /><rect x="13.5" y="3.5" width="7" height="6" rx="2" /><rect x="3.5" y="16.5" width="7" height="4" rx="2" /><rect x="13.5" y="12.5" width="7" height="8" rx="2" /></svg>);
const BackIcon = () => (<svg className={s.icon} viewBox="0 0 24 24" aria-hidden><path d="M15 4.5 7.5 12l7.5 7.5" /></svg>);
