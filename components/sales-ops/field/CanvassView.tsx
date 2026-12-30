'use client';

// Plot / Canvass
// Real street map. Pins are homes, colored by the last door result. Tap a pin
// to log a knock; tap any building or spot to add a home there (the address is
// looked up automatically). Filter pins by result or rep, find yourself, and
// outline campaign territories right on the map.
// Managers also hand out areas to reps or crews (CanvassAreas.tsx) and can
// replay a rep's day as a trail of doors (CanvassTrail.tsx). Door results can
// change pin color on repeat knocks, nest a second pick, show only on fresh
// homes or on leads, and stop after a set number of uses (CanvassRules.ts).
// Undone knocks stay in the history but never count anywhere on this screen.

import { useMemo, useRef, useState } from 'react';
import type { ReactNode, TouchEvent } from 'react';
import { FIELD } from '../../../lib/sales-ops/reporting-design';
import { FButton, FCard, FChip, FTable } from './primitives';
import { newId, useField } from './FieldStore';
import BookVisitForm from './BookVisitForm';
import MapView, { type CanvassMapArea, type TrailPoint } from './MapView';
import { useActor } from './Actor';
import { canHandOut, childrenOf, colorSlots, homeContext, isLive, isMine, offered, orderedStatuses, pinColor, topLevel } from './CanvassRules';
import { AREA_COLOR, AreaList, GiveAreaDrawer, MY_AREA_COLOR } from './CanvassAreas';
import { RepDayPanel, repDays, trailStops, type TrailPick } from './CanvassTrail';
import { AddressLink, CloseX, Drawer, Empty, Hint, Label, Muted, Mono, Segmented, Select, Toast, inputStyle, useToast } from './ui';
import { DOOR_COLORS, dayKey, firstName, nameOf } from '../../../lib/sales-ops/field/mock-data';
import { timeOf } from '../../../lib/sales-ops/field/labels';
import { bounds, inRing, meters, type LngLat } from '../../../lib/sales-ops/field/geo';
import { type Basemap, type MapFocus, type MapPin, type MapTap } from '../../../lib/sales-ops/field/map-provider';
import { DEMO_CENTER } from '../../../lib/sales-ops/field/demo-homes';
import { directionsUrl, homeAddress } from '../../../lib/sales-ops/field/directions';
import { callsForHome, finishCall, leadsForHome, normPhone, phonesForHome, startCall } from '../../../lib/sales-ops/field/calls';
import type { CallOutcome, Campaign, CanvassArea, DoorAction, DoorStatus, FieldState, Home, Knock, Lead } from '../../../lib/sales-ops/field/types';
import { CALL_OUTCOME } from '../../../lib/sales-ops/field/labels';
import { smsHref, telHref } from '../../../lib/sales-ops/field/dialer';
import { useIsPlotNarrow } from '../useBreakpoint';

const ACTION_LABEL: Record<DoorAction, string> = {
  none: 'Just log it',
  capture: 'Ask for name and phone',
  book: 'Book a visit',
  block: 'Never knock again',
};

const AREA_COLORS = ['#1a73e8', '#d93025', '#188038', '#e37400', '#9334e6', '#007b83'];
const UNTOUCHED = '__untouched';

// The territory a point falls in, if any.
function campaignAt(campaigns: Campaign[], p: LngLat): string {
  return campaigns.find(c => c.area && inRing(p, c.area))?.id ?? '';
}

// Undo a knock: it stays in the history, marked undone, and stops counting.
// A visit booked with it is taken off the calendar, and a home that was added
// with it (and has nothing else logged) goes away.
function undoKnock(s: FieldState, k: Knock): FieldState {
  const knocks = s.knocks.map(x => x.id === k.id ? { ...x, undoneAt: new Date().toISOString() } : x);
  const h = s.homes.find(x => x.id === k.homeId);
  const orphan = !!h && h.addedBy === k.repId && h.addedAt === k.at && !knocks.some(x => x.homeId === k.homeId && isLive(x));
  return {
    ...s,
    knocks,
    homes: orphan ? s.homes.filter(x => x.id !== k.homeId) : s.homes,
    appointments: k.apptId ? s.appointments.filter(a => a.id !== k.apptId) : s.appointments,
  };
}

type Draft = { lat: number; lng: number; number: string; street: string; city: string; zip: string; looking: boolean; note?: string };

export default function CanvassView() {
  const { state, update, today } = useField();
  const [actor] = useActor();
  const manager = canHandOut(state, actor);
  const narrow = useIsPlotNarrow();
  // Anyone on the team can knock (closers work their own doors too). Door setters
  // first; default to whoever picked their name in the header.
  const fieldReps = useMemo(() => [...state.users].sort((a, b) => Number(b.role === 'door_setter') - Number(a.role === 'door_setter')), [state.users]);
  const setters = fieldReps.filter(u => u.status === 'active');
  const [pickedRep, setRep] = useState('');
  const rep = pickedRep || (setters.some(u => u.id === actor) ? actor : setters[0]?.id ?? '');
  const [homeId, setHomeId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [editing, setEditing] = useState(false);
  const [toast, showToast] = useToast();
  const [basemap, setBasemap] = useState<Basemap>('satellite');
  const [resultFilter, setResultFilter] = useState<Set<string>>(new Set());
  const [repFilter, setRepFilter] = useState('');
  const [me, setMe] = useState<{ lng: number; lat: number; accuracy: number } | null>(null);
  const [watchId, setWatchId] = useState<number | null>(null);
  const [focus, setFocus] = useState<MapFocus | null>(null);
  const [drawing, setDrawing] = useState<LngLat[] | null>(null);
  const [savingArea, setSavingArea] = useState(false);
  const [streetName, setStreetName] = useState<string | null>(null);
  const [pickedPhoneView, setPhoneView] = useState<'street' | 'map' | null>(null);
  const [givingArea, setGivingArea] = useState<CanvassArea | null>(null);
  const [trail, setTrail] = useState<TrailPick | null>(null);
  const swipeX = useRef<number | null>(null);

  const homes = state.homes;
  const repChoices = fieldReps.filter(u => u.status !== 'paused').map(u => ({ id: u.id, label: u.name }));
  const statusById = useMemo(() => new Map(state.doorStatuses.map(s => [s.id, s])), [state.doorStatuses]);
  const liveKnocks = useMemo(() => state.knocks.filter(isLive), [state.knocks]);

  // Latest knock per home, how many knocks, and who knocked it.
  const byHome = useMemo(() => {
    const last = new Map<string, Knock>();
    const n = new Map<string, number>();
    const reps = new Map<string, Set<string>>();
    for (const k of [...liveKnocks].sort((a, b) => a.at.localeCompare(b.at))) {
      last.set(k.homeId, k);
      n.set(k.homeId, (n.get(k.homeId) ?? 0) + 1);
      if (!reps.has(k.homeId)) reps.set(k.homeId, new Set());
      reps.get(k.homeId)!.add(k.repId);
    }
    return { last, n, reps };
  }, [liveKnocks]);

  const visibleHomes = homes.filter(h => {
    const k = byHome.last.get(h.id);
    if (resultFilter.size && !resultFilter.has(k ? k.statusId : UNTOUCHED)) return false;
    if (repFilter && !byHome.reps.get(h.id)?.has(repFilter)) return false;
    return true;
  });

  const pins: MapPin[] = visibleHomes.map(h => {
    const k = byHome.last.get(h.id);
    return {
      id: h.id, lng: h.lng, lat: h.lat,
      color: k ? pinColor(statusById.get(k.statusId), byHome.n.get(h.id) ?? 1) ?? '#8B91B5' : null,
      count: byHome.n.get(h.id) ?? 0,
      selected: h.id === homeId,
    };
  });
  if (draft) pins.push({ id: '__draft', lng: draft.lng, lat: draft.lat, color: null, count: 0, selected: true });

  // Campaign territories, then handed-out areas: the rep's own in yellow and
  // heavier, everyone else's only for managers.
  const areas: CanvassMapArea[] = [
    ...state.campaigns.filter(c => c.area && c.area.length >= 3).map((c, i) => ({ id: c.id, label: c.name, ring: c.area!, color: AREA_COLORS[i % AREA_COLORS.length] })),
    ...(state.areas ?? []).filter(a => !a.archived && a.ring.length >= 3).flatMap(a => {
      const mine = isMine(state, a, rep);
      return mine || manager ? [{ id: a.id, label: a.name, ring: a.ring, color: mine ? MY_AREA_COLOR : AREA_COLOR, mine }] : [];
    }),
  ];

  // A manager replaying one rep's day.
  const stops = trail ? trailStops(state, trail) : [];
  const trailPts: TrailPoint[] | null = trail ? stops.map(s => ({ lng: s.h.lng, lat: s.h.lat, color: statusById.get(s.k.statusId)?.color ?? '#8B91B5' })) : null;
  function openTrail(p: TrailPick) {
    setTrail(p);
    setHomeId(null);
    setDraft(null);
    if (narrow) setPhoneView('map');
    const b = bounds(trailStops(state, p).map(s => [s.h.lng, s.h.lat] as LngLat));
    if (b) setFocus({ key: Date.now(), lng: 0, lat: 0, bounds: b });
  }

  const tKey = dayKey(today);
  const todayKnocks = liveKnocks.filter(k => dayKey(new Date(k.at)) === tKey);
  const perRep = fieldReps.map(u => {
    const ks = todayKnocks.filter(k => k.repId === u.id);
    return {
      u,
      doors: ks.length,
      contacts: ks.filter(k => statusById.get(k.statusId)?.countsAsContact).length,
      booked: ks.filter(k => statusById.get(k.statusId)?.action === 'book').length,
    };
  }).filter(r => r.doors > 0 || r.u.status === 'active').sort((a, b) => b.doors - a.doors);

  const myLast = liveKnocks.filter(k => k.repId === rep && k.id.startsWith('kn-')).sort((a, b) => b.at.localeCompare(a.at))[0];

  function undo(k: Knock | undefined = myLast) {
    if (!k) return;
    const h = homes.find(x => x.id === k.homeId);
    update(s => undoKnock(s, k));
    showToast(`Undid ${statusById.get(k.statusId)?.label ?? 'knock'} at ${h ? homeAddress(h) : 'that home'}`);
  }

  const onPinTap = (id: string) => {
    if (id === '__draft') return;
    setDraft(null);
    setHomeId(id);
  };

  const onMapTap = (t: MapTap) => {
    if (drawing) {
      setDrawing(d => [...(d ?? []), [t.lng, t.lat]]);
      return;
    }
    const at: LngLat = t.building ? [t.building.lng, t.building.lat] : [t.lng, t.lat];
    // A tap right on top of a known home opens it instead of adding a twin.
    const near = homes.find(h => meters([h.lng, h.lat], at) < 10);
    if (near) { setDraft(null); setHomeId(near.id); return; }
    setHomeId(null);
    setDraft({ lng: at[0], lat: at[1], number: '', street: '', city: '', zip: '', looking: true });
    fetch(`/api/sales-ops/field/geocode?lat=${at[1].toFixed(6)}&lng=${at[0].toFixed(6)}`)
      .then(r => r.ok ? r.json() : r.json().then(j => Promise.reject(new Error(j.error ?? 'lookup failed'))))
      .then((a: { number: string; street: string; city: string; zip: string }) => {
        setDraft(d => d && d.lng === at[0] && d.lat === at[1] ? { ...d, number: a.number, street: a.street, city: a.city, zip: a.zip, looking: false } : d);
      })
      .catch((e: Error) => {
        setDraft(d => d && d.lng === at[0] && d.lat === at[1] ? { ...d, looking: false, note: `${e.message}. Type the address in.` } : d);
      });
  };

  function locate() {
    if (!('geolocation' in navigator)) { showToast('This browser cannot share location.'); return; }
    if (watchId != null) {
      if (me) setFocus({ key: Date.now(), lng: me.lng, lat: me.lat, zoom: 18 });
      return;
    }
    let first = true;
    const id = navigator.geolocation.watchPosition(
      p => {
        const pos = { lng: p.coords.longitude, lat: p.coords.latitude, accuracy: p.coords.accuracy };
        setMe(pos);
        if (first) { first = false; setFocus({ key: Date.now(), lng: pos.lng, lat: pos.lat, zoom: 18 }); }
      },
      err => {
        showToast(err.code === err.PERMISSION_DENIED ? 'Location is blocked for this site. Allow it in your browser settings.' : 'Could not find your location.');
        navigator.geolocation.clearWatch(id);
        setWatchId(null);
      },
      { enableHighAccuracy: true, maximumAge: 10_000, timeout: 20_000 },
    );
    setWatchId(id);
  }

  function toggleResult(id: string) {
    setResultFilter(f => {
      const n = new Set(f);
      if (n.has(id)) n.delete(id); else n.add(id);
      return n;
    });
  }

  const knocked = homes.filter(h => byHome.last.has(h.id)).length;
  const home = homeId ? homes.find(h => h.id === homeId) ?? null : null;
  const allPoints: LngLat[] = homes.map(h => [h.lng, h.lat]);
  const lastStatus = (h: Home) => { const k = byHome.last.get(h.id); return k ? statusById.get(k.statusId) : undefined; };

  // Streets in walking order: odd side and even side by house number.
  const streets = useMemo(() => {
    const m = new Map<string, Home[]>();
    for (const h of homes) {
      const k = h.street.trim() || 'No street';
      if (!m.has(k)) m.set(k, []);
      m.get(k)!.push(h);
    }
    return [...m.entries()]
      .map(([name, hs]) => ({ name, homes: [...hs].sort((a, b) => houseNum(a) - houseNum(b)), done: hs.filter(h => byHome.last.has(h.id)).length }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [homes, byHome]);
  // Phones open on the street list when homes cluster on streets, and on the map
  // when they're scattered (one or two per street, like an imported customer list).
  const phoneView: 'street' | 'map' = pickedPhoneView ?? (streets.length > 0 && homes.length / streets.length < 2 ? 'map' : 'street');
  const shortName = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of streets) counts.set(shortStreet(s.name), (counts.get(shortStreet(s.name)) ?? 0) + 1);
    return (name: string) => (counts.get(shortStreet(name)) ?? 0) > 1 ? name.replace(/^(North|South|East|West|N|S|E|W)\.?\s+/i, '') : shortStreet(name);
  }, [streets]);
  const street = streets.find(s => s.name === streetName) ?? streets.find(s => s.done < s.homes.length) ?? streets[0];
  const nextHome = street?.homes.find(h => !byHome.last.has(h.id));

  const openHome = (h: Home, fly = true) => {
    setDraft(null);
    setHomeId(h.id);
    setStreetName(h.street.trim() || 'No street');
    if (fly) setFocus({ key: Date.now(), lng: h.lng, lat: h.lat, zoom: 18 });
  };

  const repToday = perRep.find(r => r.u.id === rep);
  const legendItems = [
    { id: UNTOUCHED, label: 'Not knocked', color: null as string | null, n: homes.length - knocked },
    ...state.doorStatuses.filter(s => s.visible).map(s => ({ id: s.id, label: s.label, color: s.color as string | null, n: homes.filter(h => byHome.last.get(h.id)?.statusId === s.id).length })),
  ];

  const toolbar = (
    <div style={{ display: 'flex', gap: 14, alignItems: 'center', padding: '8px 14px', borderBottom: `1px solid ${FIELD.lineHi}`, overflowX: 'auto', WebkitOverflowScrolling: 'touch', whiteSpace: 'nowrap' }}>
      <ToolBtn onClick={locate} on={watchId != null}>{watchId != null ? 'Center on me' : 'Locate me'}</ToolBtn>
      <Segmented<Basemap> options={[{ id: 'map', label: 'Map' }, { id: 'satellite', label: 'Satellite' }]} value={basemap} onChange={setBasemap} style={{ flexShrink: 0, overflow: 'visible' }} />
      <Select
        ariaLabel="Show homes knocked by"
        value={repFilter}
        onChange={setRepFilter}
        options={[{ id: '', label: 'All reps' }, ...fieldReps.map(u => ({ id: u.id, label: u.name }))]}
        style={{ fontSize: 13, padding: '5px 8px', flexShrink: 0 }}
      />
      <ToolBtn onClick={() => setFocus({ key: Date.now(), lng: DEMO_CENTER[0], lat: DEMO_CENTER[1], bounds: bounds(allPoints) ?? undefined })}>Fit all homes</ToolBtn>
      <ToolBtn onClick={() => { setDrawing([]); setHomeId(null); setDraft(null); setTrail(null); }} disabled={!!drawing}>{manager ? 'Draw area' : 'Draw territory'}</ToolBtn>
      {manager && (
        <ToolBtn on={!!trail} onClick={() => {
          if (trail) { setTrail(null); return; }
          const r = repChoices[0]?.id ?? rep;
          openTrail({ repId: rep || r, day: repDays(state, rep || r)[0] ?? tKey });
        }}>Rep&apos;s day</ToolBtn>
      )}
    </div>
  );

  const map = (height: string) => (
    <div style={{ position: 'relative' }}>
      <MapView
        initialCenter={DEMO_CENTER}
        initialZoom={16.3}
        initialBounds={bounds(allPoints)}
        basemap={basemap}
        pins={pins}
        areas={areas}
        trail={trailPts}
        draft={drawing}
        onDraftDrag={drawing ? setDrawing : undefined}
        me={me}
        focus={focus}
        onPinTap={onPinTap}
        onMapTap={onMapTap}
        height={height}
      />
      {drawing && (
        <div style={{ position: 'absolute', left: 10, right: 10, top: 10, background: FIELD.surface, borderLeft: `2px solid ${FIELD.accent}`, padding: '10px 12px', display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', boxShadow: FIELD.shadowDrawer }}>
          <span style={{ fontSize: 13, flex: 1, minWidth: 160 }}>
            Tap the map to outline the {manager ? 'area' : 'territory'}. <Mono>{drawing.length}</Mono> points.
          </span>
          <FButton small variant="ghost" onClick={() => setDrawing(d => (d ?? []).slice(0, -1))} disabled={drawing.length === 0}>Undo point</FButton>
          <FButton small variant="ghost" onClick={() => setDrawing(null)}>Cancel</FButton>
          <FButton small onClick={() => setSavingArea(true)} disabled={drawing.length < 3}>Finish</FButton>
        </div>
      )}
      <div style={{ position: 'absolute', left: 10, top: 10, fontSize: 11, color: FIELD.inkBody, background: 'rgba(13,16,35,0.72)', padding: '3px 7px', pointerEvents: 'none' }}>
        <Mono>{visibleHomes.length}</Mono> of <Mono>{homes.length}</Mono> shown
      </div>
    </div>
  );

  const trailPanel = trail ? (
    <RepDayPanel
      state={state}
      pick={trail}
      onPick={openTrail}
      statusById={statusById}
      reps={repChoices}
      onStop={st => setFocus({ key: Date.now(), lng: st.h.lng, lat: st.h.lat, zoom: 18 })}
      onClose={() => setTrail(null)}
    />
  ) : null;

  const legend = (
    <Legend items={legendItems} filter={resultFilter} onToggle={toggleResult} onClear={() => setResultFilter(new Set())} />
  );

  const knockingAs = (
    <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
      <span style={{ fontSize: 12, color: FIELD.inkMuted }}>Knocking as</span>
      <Select ariaLabel="Knocking as" value={rep} onChange={setRep} options={setters.map(u => ({ id: u.id, label: u.name }))} style={{ fontSize: 13, padding: '5px 8px' }} />
      <ToolBtn onClick={() => undo()} disabled={!myLast}>Undo last knock</ToolBtn>
    </div>
  );

  const sideCards = (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <FCard title="Knocks today" titleRight={<Mono style={{ fontSize: 13 }}>{todayKnocks.length}</Mono>} noPad>
        <FTable
          compact
          headers={[{ label: 'Rep', align: 'left' }, { label: 'Doors', mono: true }, { label: 'Talked', mono: true }, { label: 'Booked', mono: true }]}
          rows={perRep.map(r => ({
            cells: [
              <span key="n" style={{ fontWeight: r.u.id === rep ? 600 : 400, color: r.u.id === rep ? FIELD.accent : undefined }}>{r.u.name}</span>,
              r.doors, r.contacts, r.booked,
            ],
          }))}
        />
      </FCard>
      <AreaList
        me={actor}
        rep={rep}
        manager={manager}
        statusById={statusById}
        onShow={a => { const b = bounds(a.ring); if (b) setFocus({ key: Date.now(), lng: 0, lat: 0, bounds: b }); if (narrow) setPhoneView('map'); }}
        onGive={setGivingArea}
      />
      <TerritoryList state={state} onShow={c => { const b = bounds(c.area ?? []); if (b) setFocus({ key: Date.now(), lng: 0, lat: 0, bounds: b }); }} />
      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
        <ToolBtn onClick={() => setEditing(true)}>Edit door results</ToolBtn>
        <Hint>The buttons a rep sees at the door: name, pin color and what each one does. Changes reach every phone within a few seconds.</Hint>
      </div>
    </div>
  );

  const drawerFor = (inline: boolean) => (home || draft) ? (
    <HomeDrawer
      key={home?.id ?? `draft-${draft!.lng}-${draft!.lat}`}
      inline={inline}
      home={home}
      draft={home ? null : draft}
      setDraft={setDraft}
      rep={rep}
      onUndo={k => undo(k)}
      knocks={home ? state.knocks.filter(k => k.homeId === home.id).sort((a, b) => b.at.localeCompare(a.at)) : []}
      statuses={state.doorStatuses}
      onClose={() => { setHomeId(null); setDraft(null); }}
      onLogged={msg => { showToast(msg); setHomeId(null); setDraft(null); }}
    />
  ) : null;

  const overlays = (
    <>
      {savingArea && drawing && (
        <SaveAreaDrawer
          me={actor}
          manager={manager}
          ring={drawing}
          onClose={() => setSavingArea(false)}
          onSaved={msg => { setSavingArea(false); setDrawing(null); showToast(msg); }}
        />
      )}
      {givingArea && <GiveAreaDrawer me={actor} area={givingArea} onClose={() => setGivingArea(null)} onSaved={msg => { setGivingArea(null); showToast(msg); }} />}
      {editing && <StatusEditor onClose={() => setEditing(false)} />}
      <Toast text={toast} />
    </>
  );

  // ---------------- Phone: Block Book, one street at a time ----------------
  if (narrow) {
    const odd = street ? street.homes.filter(h => houseNum(h) % 2 === 1) : [];
    const even = street ? street.homes.filter(h => houseNum(h) % 2 === 0) : [];
    const rows = Math.max(odd.length, even.length);
    const idx = street ? streets.indexOf(street) : 0;
    const swipe = {
      onTouchStart: (e: TouchEvent) => { swipeX.current = e.touches[0].clientX; },
      onTouchEnd: (e: TouchEvent) => {
        const x0 = swipeX.current;
        swipeX.current = null;
        if (x0 == null || streets.length < 2) return;
        const dx = e.changedTouches[0].clientX - x0;
        if (Math.abs(dx) > 60) setStreetName(streets[(idx + (dx < 0 ? 1 : streets.length - 1)) % streets.length].name);
      },
    };
    const cell = (h: Home | undefined, side: 'l' | 'r') => h ? (
      <HouseCell key={h.id} h={h} side={side} st={lastStatus(h)} n={byHome.n.get(h.id) ?? 0} next={h.id === nextHome?.id} sel={h.id === homeId} onTap={() => openHome(h)} />
    ) : <span style={{ borderBottom: `1px solid ${FIELD.lineHi}` }} />;

    return (
      <div style={{ margin: '-16px -12px 0' }}>
        <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12, padding: '18px 20px 8px' }}>
          <h2 style={{ margin: 0, fontSize: street && shortName(street.name).length > 11 ? 30 : 40, lineHeight: 1, fontWeight: 700, letterSpacing: '-0.035em', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 }}>
            {street ? shortName(street.name) : 'Canvass'}{' '}
            {street && <span style={{ fontWeight: 400, color: FIELD.inkMuted, letterSpacing: '-0.02em' }}>{street.done}/{street.homes.length}</span>}
          </h2>
          <button
            type="button"
            onClick={() => setPhoneView(phoneView === 'map' ? 'street' : 'map')}
            aria-pressed={phoneView === 'map'}
            aria-label={phoneView === 'map' ? 'Show street' : 'Show map'}
            style={{ width: 40, height: 40, display: 'grid', placeItems: 'center', background: 'none', border: `1px solid ${FIELD.lineHi}`, color: FIELD.ink, cursor: 'pointer', flexShrink: 0 }}
          >
            {phoneView === 'map'
              ? <svg viewBox="0 0 20 20" width={20} height={20} aria-hidden><path d="M3 4h5v12H3zM12 4h5v12h-5z" fill="none" stroke="currentColor" strokeWidth={1.5} /></svg>
              : <svg viewBox="0 0 20 20" width={20} height={20} aria-hidden><path d="M2 5l5-2 6 2 5-2v12l-5 2-6-2-5 2z M7 3v12 M13 5v12" fill="none" stroke="currentColor" strokeWidth={1.5} /></svg>}
          </button>
        </div>
        <div style={{ display: 'flex', gap: 18, padding: '6px 20px 12px', overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
          {streets.map(s => {
            const on = s.name === street?.name;
            return (
              <button key={s.name} type="button" onClick={() => setStreetName(s.name)} aria-pressed={on}
                style={{ background: 'none', border: 0, padding: '0 0 4px', borderBottom: `2px solid ${on ? FIELD.ink : 'transparent'}`, color: on ? FIELD.ink : FIELD.inkMuted, fontFamily: FIELD.fontSans, fontSize: 13, whiteSpace: 'nowrap', cursor: 'pointer' }}>
                {shortName(s.name)} <Mono style={{ fontSize: 11, color: FIELD.inkMuted }}>{s.done}/{s.homes.length}</Mono>
              </button>
            );
          })}
        </div>

        {phoneView === 'street' ? (
          <div {...swipe} style={{ touchAction: 'pan-y' }}>
            <div style={{ borderTop: `1px solid ${FIELD.lineHi}` }}>
              {Array.from({ length: rows }, (_, i) => (
                <div key={i} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 36px minmax(0, 1fr)' }}>
                  {cell(odd[i], 'l')}
                  <span aria-hidden style={{ background: FIELD.surface, backgroundImage: 'linear-gradient(rgba(255,255,255,0.18) 50%, transparent 50%)', backgroundSize: '1px 8px', backgroundRepeat: 'repeat-y', backgroundPosition: 'center' }} />
                  {cell(even[i], 'r')}
                </div>
              ))}
            </div>
            <div style={{ padding: '10px 20px 0', fontSize: 12, color: FIELD.inkMuted }}>
              Swipe sideways for the next street. Tap the map icon to add a home that is not listed.
            </div>
          </div>
        ) : (
          <div style={{ borderTop: `1px solid ${FIELD.lineHi}` }}>
            {toolbar}
            {map('calc(100svh - 360px)')}
            <div style={{ padding: '10px 16px 0' }}>{legend}</div>
            {trailPanel && <div style={{ padding: '12px 12px 0' }}>{trailPanel}</div>}
          </div>
        )}

        <div style={{ padding: '18px 12px 0', display: 'flex', flexDirection: 'column', gap: 16 }}>
          {knockingAs}
          {sideCards}
        </div>
        {drawerFor(false)}
        {overlays}
      </div>
    );
  }

  // ---------------- Desktop: Theodolite instrument ----------------
  const mapH = 'max(440px, calc(100vh - 390px))';
  return (
    <div style={{ border: `1px solid ${FIELD.lineHi}`, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 380px', gridTemplateRows: 'auto auto 1fr auto' }}>
      {/* Readout strip, the only header the screen has. */}
      <div style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'baseline', gap: 18, padding: '10px 20px', borderBottom: `1px solid ${FIELD.lineHi}`, whiteSpace: 'nowrap', flexWrap: 'wrap', rowGap: 8 }}>
        <Read k={street ? shortName(street.name) : 'Street'} v={street ? `${street.done}/${street.homes.length}` : '0'} />
        <Read k="Knocked" v={`${knocked}/${homes.length}`} />
        <Read k="Your doors" v={repToday?.doors ?? 0} />
        <Read k="Talked" v={repToday?.contacts ?? 0} />
        <Read k="Booked" v={repToday?.booked ?? 0} />
        <span style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          {knockingAs}
          <Hint>Tap a pin or a house in the list to log a knock. Tap any building or spot on the map to add a home there; the address fills in by itself. Hollow pins are not knocked yet. Tap a result under the map to show only those homes.</Hint>
        </span>
      </div>
      <div style={{ gridColumn: 1, gridRow: 2 }}>{toolbar}</div>
      <div style={{ gridColumn: 1, gridRow: 3, minHeight: 0 }}>{map(mapH)}</div>
      <div style={{ gridColumn: 1, gridRow: 4, padding: '12px 20px 10px', borderTop: `1px solid ${FIELD.lineHi}` }}>
        {street && <Scrubber homes={street.homes} last={byHome.last} statusById={statusById} sel={homeId} onPick={h => openHome(h)} />}
        {legend}
      </div>
      <aside style={{ gridColumn: 2, gridRow: '2 / span 3', borderLeft: `1px solid ${FIELD.lineHi}`, minWidth: 0, maxHeight: `calc(${mapH} + 150px)`, overflowY: 'auto' }}>
        {home || draft ? drawerFor(true) : (
          <div style={{ padding: '18px 0 20px' }}>
            {trailPanel && <div style={{ padding: '0 12px 16px' }}>{trailPanel}</div>}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, padding: '0 20px 10px' }}>
              <Select ariaLabel="Street" value={street?.name ?? ''} onChange={setStreetName} options={streets.map(s => ({ id: s.name, label: `${s.name}  ${s.done}/${s.homes.length}` }))} style={{ fontSize: 13, padding: '5px 8px', minWidth: 0, maxWidth: '100%' }} />
            </div>
            {street?.homes.map(h => {
              const st = lastStatus(h);
              const next = h.id === nextHome?.id;
              return (
                <button key={h.id} type="button" onClick={() => openHome(h)}
                  style={{
                    width: '100%', display: 'grid', gridTemplateColumns: '52px minmax(0, 1fr) auto', gap: 10, alignItems: 'baseline',
                    padding: '9px 20px 9px 16px', background: 'none', border: 0, borderLeft: `4px solid ${next ? FIELD.accent : 'transparent'}`,
                    borderBottom: `1px solid ${FIELD.line}`, color: FIELD.ink, fontFamily: FIELD.fontSans, fontSize: 14, textAlign: 'left', cursor: 'pointer',
                  }}>
                  <Mono style={{ color: FIELD.inkBody }}>{h.number}</Mono>
                  <span style={{ color: FIELD.inkMuted, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{h.ownerName || (next ? 'Next door' : '')}</span>
                  <span style={{ fontSize: 12, color: st?.color ?? FIELD.inkMuted, whiteSpace: 'nowrap' }}>{st ? st.label : ''}</span>
                </button>
              );
            })}
            <div style={{ padding: '20px 20px 0' }}>{sideCards}</div>
          </div>
        )}
      </aside>
      {overlays}
    </div>
  );
}

function houseNum(h: Pick<Home, 'number'>): number {
  return parseInt(h.number, 10) || 0;
}

// "East Hummingbird Way" reads as "Hummingbird" in the title.
function shortStreet(name: string): string {
  const parts = name.replace(/^(North|South|East|West|N|S|E|W)\.?\s+/i, '').split(' ');
  return parts.length > 1 ? parts.slice(0, -1).join(' ') : parts[0];
}

function Read({ k, v }: { k: string; v: string | number }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'baseline', gap: 6 }}>
      <span style={{ fontSize: 12, color: FIELD.inkMuted }}>{k}</span>
      <Mono style={{ fontSize: 16, color: FIELD.accent }}>{v}</Mono>
    </span>
  );
}

function ToolBtn({ children, onClick, disabled, on }: { children: ReactNode; onClick: () => void; disabled?: boolean; on?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled}
      style={{ background: 'none', border: 0, padding: '4px 0', color: on ? FIELD.accent : disabled ? FIELD.inkMuted : FIELD.inkBody, fontFamily: FIELD.fontSans, fontSize: 13, cursor: disabled ? 'not-allowed' : 'pointer', textDecoration: 'underline', textDecorationColor: FIELD.lineHi, textUnderlineOffset: 4, whiteSpace: 'nowrap', opacity: disabled ? 0.6 : 1 }}>
      {children}
    </button>
  );
}

// One cell per result: count, a color rule, the name. Tap to show only those.
function Legend({ items, filter, onToggle, onClear }: { items: { id: string; label: string; color: string | null; n: number }[]; filter: Set<string>; onToggle: (id: string) => void; onClear: () => void }) {
  return (
    <div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(78px, 1fr))', columnGap: 10 }}>
        {items.map(it => {
          const lit = filter.size === 0 || filter.has(it.id);
          return (
            <button key={it.id} type="button" onClick={() => onToggle(it.id)} aria-pressed={filter.has(it.id)} title={it.label}
              style={{ display: 'grid', gridTemplateRows: 'auto 4px auto', gap: 4, padding: '4px 0 6px', background: 'none', border: 0, textAlign: 'left', cursor: 'pointer', color: FIELD.ink, fontFamily: FIELD.fontSans, minWidth: 0 }}>
              <Mono style={{ fontSize: 20, color: lit ? FIELD.ink : FIELD.surfaceHi }}>{it.n}</Mono>
              <span style={{ height: 4, background: it.color ?? 'transparent', border: it.color ? 'none' : `1px solid ${FIELD.inkMuted}`, opacity: lit ? 1 : 0.2 }} />
              <span style={{ fontSize: 11, color: lit ? FIELD.inkMuted : FIELD.surfaceHi, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{it.label}</span>
            </button>
          );
        })}
      </div>
      {filter.size > 0 && <ToolBtn onClick={onClear}>Show all results</ToolBtn>}
    </div>
  );
}

// One tick per home on the street, in walking order. Tall ticks are knocked.
function Scrubber({ homes, last, statusById, sel, onPick }: { homes: Home[]; last: Map<string, Knock>; statusById: Map<string, DoorStatus>; sel: string | null; onPick: (h: Home) => void }) {
  return (
    <div aria-label="Homes on this street" style={{ display: 'flex', gap: 2, height: 22, alignItems: 'flex-end', marginBottom: 10 }}>
      {homes.map(h => {
        const k = last.get(h.id);
        const c = k ? statusById.get(k.statusId)?.color : undefined;
        return (
          <button key={h.id} type="button" onClick={() => onPick(h)} aria-label={`${h.number} ${h.street}`}
            style={{ flex: 1, height: k ? 18 : 12, padding: 0, border: 0, background: c ?? FIELD.surfaceHi, outline: sel === h.id ? `2px solid ${FIELD.accent}` : 'none', outlineOffset: 1, cursor: 'pointer' }} />
        );
      })}
    </div>
  );
}

// A house on the phone street view: big number, owner under it, result mark.
function HouseCell({ h, side, st, n, next, sel, onTap }: { h: Home; side: 'l' | 'r'; st?: DoorStatus; n: number; next: boolean; sel: boolean; onTap: () => void }) {
  return (
    <button type="button" onClick={onTap} data-home={h.id}
      style={{
        position: 'relative', height: 68, display: 'flex', flexDirection: side === 'l' ? 'row' : 'row-reverse', alignItems: 'flex-start', justifyContent: 'space-between',
        padding: side === 'l' ? '10px 14px 0 18px' : '10px 18px 0 14px', background: sel ? FIELD.surface : 'none', border: 0, borderBottom: `1px solid ${FIELD.lineHi}`,
        boxShadow: next ? `inset ${side === 'l' ? 4 : -4}px 0 0 ${FIELD.accent}` : undefined,
        color: FIELD.ink, fontFamily: FIELD.fontSans, cursor: 'pointer', minWidth: 0, textAlign: side === 'l' ? 'left' : 'right',
      }}>
      <span style={{ display: 'flex', flexDirection: 'column', alignItems: side === 'l' ? 'flex-start' : 'flex-end', minWidth: 0 }}>
        <span style={{ fontSize: 30, fontWeight: 600, lineHeight: 1, letterSpacing: '-0.03em' }}>{h.number}</span>
        <span style={{ fontSize: 12, color: FIELD.inkMuted, marginTop: 3, maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{h.ownerName || (next ? 'Next' : '')}</span>
      </span>
      <span style={{ marginTop: 6, display: 'inline-flex', alignItems: 'center', gap: 4, flexDirection: side === 'l' ? 'row' : 'row-reverse' }}>
        <span aria-label={st?.label ?? 'Not knocked'} style={{ width: 18, height: 18, background: st?.color ?? 'transparent', border: st ? 'none' : `1.5px solid ${FIELD.inkMuted}` }} />
        {n > 1 && <Mono style={{ fontSize: 11, color: FIELD.inkMuted }}>{n}</Mono>}
      </span>
    </button>
  );
}

function TerritoryList({ state, onShow }: { state: FieldState; onShow: (c: Campaign) => void }) {
  const withArea = state.campaigns.filter(c => c.area && c.area.length >= 3);
  const knockedIds = new Set(state.knocks.filter(isLive).map(k => k.homeId));
  return (
    <FCard title="Territories" titleRight={<Mono style={{ fontSize: 13 }}>{withArea.length}</Mono>} noPad>
      {withArea.length === 0 ? <div style={{ padding: 12 }}><Muted>None yet<Hint>Use Draw territory above the map, tap the corners, then Finish.</Hint></Muted></div> : withArea.map((c, i) => {
        const inside = state.homes.filter(h => inRing([h.lng, h.lat], c.area!));
        const done = inside.filter(h => knockedIds.has(h.id)).length;
        return (
          <div key={c.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 12px', borderBottom: `1px solid ${FIELD.line}` }}>
            <span style={{ width: 10, height: 10, borderRadius: 2, background: AREA_COLORS[i % AREA_COLORS.length], flexShrink: 0 }} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 14, fontWeight: 600 }}>{c.name}</div>
              <Muted>{inside.length} homes inside, {done} knocked</Muted>
            </div>
            <FButton small variant="ghost" onClick={() => onShow(c)}>Show</FButton>
          </div>
        );
      })}
    </FCard>
  );
}

function SaveAreaDrawer({ me, manager, ring, onClose, onSaved }: { me: string; manager: boolean; ring: LngLat[]; onClose: () => void; onSaved: (msg: string) => void }) {
  const { state, update } = useField();
  const [use, setUse] = useState<'area' | 'campaign'>(manager ? 'area' : 'campaign');
  const [target, setTarget] = useState<string>('__new');
  const pickUse = manager ? (
    <Segmented<'area' | 'campaign'>
      options={[{ id: 'area', label: 'Give to a rep or crew' }, { id: 'campaign', label: 'Campaign territory' }]}
      value={use}
      onChange={setUse}
      style={{ marginBottom: 14 }}
    />
  ) : null;
  const [name, setName] = useState('');
  if (use === 'area') return <GiveAreaDrawer me={me} ring={ring} onClose={onClose} onSaved={onSaved} top={pickUse} />;
  const inside = state.homes.filter(h => inRing([h.lng, h.lat], ring)).length;
  const ok = target !== '__new' || name.trim().length > 0;

  function save() {
    if (target === '__new') {
      const c: Campaign = {
        id: newId('cp'), name: name.trim(), territory: '', zips: [], homes: 0, addedByHand: 0, overlap: 0,
        inventory: { untouched: 0, backInPool: 0, working: 0, paused: 0, visitBooked: 0, exhausted: 0, blocked: 0, won: 0 },
        teamIds: [], spend: 0, appts: 0, closes: 0, leads: 0, hourlyCap: 4, refreshedDaysAgo: 0, notes: '', shape: [], area: ring,
      };
      update(s => ({ ...s, campaigns: [...s.campaigns, c] }));
      onSaved(`${c.name} saved with ${inside} homes inside`);
    } else {
      update(s => ({ ...s, campaigns: s.campaigns.map(c => c.id === target ? { ...c, area: ring } : c) }));
      onSaved(`Territory updated, ${inside} homes inside`);
    }
  }

  return (
    <Drawer title="Save territory" sub={`${ring.length} points, ${inside} homes inside`} onClose={onClose} footer={<><FButton variant="ghost" onClick={onClose}>Back</FButton><FButton disabled={!ok} onClick={save}>Save</FButton></>}>
      {pickUse}
      <Label>Use it for</Label>
      <Select
        ariaLabel="Campaign"
        value={target}
        onChange={setTarget}
        options={[{ id: '__new', label: 'A new campaign' }, ...state.campaigns.map(c => ({ id: c.id, label: `${c.name}${c.area ? ' (replace its territory)' : ''}` }))]}
        style={{ width: '100%', marginBottom: 12 }}
      />
      {target === '__new' && (
        <div><Label>Campaign name</Label><input value={name} onChange={e => setName(e.target.value)} style={inputStyle} placeholder="Gilbert north blitz" maxLength={80} /></div>
      )}
    </Drawer>
  );
}

// Desktop shows the home in the right column (inline); phones get a sheet.
function Frame({ inline, title, sub, onClose, children }: { inline: boolean; title: ReactNode; sub: ReactNode; onClose: () => void; children: ReactNode }) {
  if (!inline) return <Drawer title={title} sub={sub} onClose={onClose}>{children}</Drawer>;
  return (
    <section aria-label="Home" style={{ position: 'relative', padding: '22px 22px 28px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
        <div style={{ fontSize: 26, fontWeight: 600, letterSpacing: '-0.01em', lineHeight: 1.15, minWidth: 0 }}>{title}</div>
        <CloseX onClick={onClose} />
      </div>
      <div style={{ fontSize: 13, color: FIELD.inkMuted, margin: '6px 0 16px' }}>{sub}</div>
      {children}
    </section>
  );
}

function HomeDrawer({
  inline = false, home, draft, setDraft, rep, knocks: allKnocks, statuses, onClose, onLogged, onUndo,
}: {
  inline?: boolean;
  home: Home | null;
  draft: Draft | null;
  setDraft: (fn: (d: Draft | null) => Draft | null) => void;
  rep: string;
  knocks: Knock[];
  statuses: DoorStatus[];
  onClose: () => void;
  onLogged: (msg: string) => void;
  onUndo: (k: Knock) => void;
}) {
  const { update, state } = useField();
  const [pending, setPending] = useState<DoorStatus | null>(null);
  const [parent, setParent] = useState<DoorStatus | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [note, setNote] = useState('');
  const statusById = new Map(statuses.map(s => [s.id, s]));
  // Undone knocks stay in the history below but count for nothing.
  const knocks = allKnocks.filter(isLive);
  const myLastHere = knocks.find(k => k.repId === rep);
  const blocked = knocks.some(k => statusById.get(k.statusId)?.action === 'block');
  const captured = knocks.find(k => k.contactName);
  const owner = home?.ownerName ?? '';
  const homeCalls = home ? callsForHome(state, home, knocks) : [];

  // Make sure the home exists before anything is logged against it.
  function ensureHome(s: FieldState, at: string): { s: FieldState; h: Home } {
    if (home) return { s, h: home };
    const d = draft!;
    const h: Home = {
      id: newId('hm'), lat: d.lat, lng: d.lng, number: d.number.trim(), street: d.street.trim(), city: d.city.trim(), zip: d.zip.trim(),
      campaignId: campaignAt(s.campaigns, [d.lng, d.lat]), ownerName: '', hasSolar: false, addedBy: rep, addedAt: at,
    };
    return { s: { ...s, homes: [...s.homes, h] }, h };
  }

  function log(st: DoorStatus, extra: Partial<Knock> = {}, more?: (s: FieldState, h: Home) => FieldState) {
    const at = new Date().toISOString();
    let label = '';
    update(s0 => {
      const { s, h } = ensureHome(s0, at);
      label = homeAddress(h);
      const knock: Knock = { id: newId('kn'), homeId: h.id, statusId: st.id, repId: rep, at, ...(note.trim() ? { note: note.trim() } : {}), ...extra };
      const s1 = { ...s, knocks: [...s.knocks, knock] };
      return more ? more(s1, h) : s1;
    });
    onLogged(`${st.label} logged at ${label}`);
  }

  function tap(st: DoorStatus) {
    if (st.action === 'none') log(st);
    else setPending(st);
  }

  // Which results this home gets: fresh or already a lead, and per-result caps.
  const ctx = homeContext(knocks, statusById, home ? leadsForHome(state, home, knocks).length > 0 : false);
  const offer = (st: DoorStatus) => offered(st, ctx);
  const followUps = (st: DoorStatus) => childrenOf(statuses, st.id).filter(offer);
  const firstPick = topLevel(statuses).filter(offer);
  function pickTop(st: DoorStatus) {
    if (followUps(st).length) setParent(st);
    else tap(st);
  }
  const resultBtn = (s: DoorStatus, onClick: () => void, label: ReactNode = s.label) => (
    <button
      key={s.id}
      type="button"
      disabled={blocked || !addrOk}
      onClick={onClick}
      style={{
        display: 'grid', alignContent: 'center', justifyItems: 'center', gap: 8, minHeight: inline ? 78 : 68, padding: '8px 4px',
        border: 0, boxShadow: `inset -1px -1px 0 ${FIELD.line}`, background: 'transparent', color: FIELD.ink, fontFamily: FIELD.fontSans, fontSize: 13, fontWeight: 500,
        textAlign: 'center', cursor: blocked || !addrOk ? 'not-allowed' : 'pointer', opacity: blocked || !addrOk ? 0.45 : 1,
      }}
    >
      <span aria-hidden style={{ width: 16, height: 16, background: pinColor(s, knocks.length + 1) ?? s.color }} />
      {label}
    </button>
  );
  const grid = { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(96px, 1fr))', borderTop: `1px solid ${FIELD.line}`, borderLeft: `1px solid ${FIELD.line}`, marginBottom: 20 } as const;

  const addrOk = !!home || (!!draft && !draft.looking && draft.street.trim().length > 0);
  const title = home ? homeAddress(home) : draft?.looking ? 'Finding address' : draft?.street ? homeAddress(draft) : 'New home';
  const city = home ?? draft;

  return (
    <Frame
      inline={inline}
      title={home ? <AddressLink href={directionsUrl({ lat: home.lat, lng: home.lng })}>{homeAddress(home)}</AddressLink> : title}
      sub={home
        ? <>{home.city ? `${home.city}, ` : ''}<Mono>{knocks.length}</Mono> knock{knocks.length === 1 ? '' : 's'}, <Mono>{homeCalls.length}</Mono> call{homeCalls.length === 1 ? '' : 's'}</>
        : 'New home, saved when you log a result'}
      onClose={onClose}
    >
      {draft && !home && (
        <div style={{ marginBottom: 14 }}>
          {draft.note && <div style={{ fontSize: 13, color: FIELD.warn, marginBottom: 8 }}>{draft.note}</div>}
          <div style={{ display: 'grid', gridTemplateColumns: '90px 1fr', gap: 8 }}>
            <div><Label>Number</Label><input aria-label="Number" value={draft.number} onChange={e => { const v = e.target.value; setDraft(d => d && { ...d, number: v }); }} style={inputStyle} inputMode="numeric" maxLength={12} disabled={draft.looking} /></div>
            <div><Label>Street</Label><input aria-label="Street" value={draft.street} onChange={e => { const v = e.target.value; setDraft(d => d && { ...d, street: v }); }} style={inputStyle} maxLength={80} disabled={draft.looking} placeholder={draft.looking ? 'Looking it up' : 'Street name'} /></div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 110px', gap: 8, marginTop: 8 }}>
            <div><Label>City</Label><input aria-label="City" value={draft.city} onChange={e => { const v = e.target.value; setDraft(d => d && { ...d, city: v }); }} style={inputStyle} maxLength={60} disabled={draft.looking} /></div>
            <div><Label>ZIP</Label><input aria-label="ZIP" value={draft.zip} onChange={e => { const v = e.target.value; setDraft(d => d && { ...d, zip: v }); }} style={inputStyle} inputMode="numeric" maxLength={10} disabled={draft.looking} /></div>
          </div>
        </div>
      )}
      {blocked && (
        <div style={{ background: FIELD.chipBg.bad, color: FIELD.chipText.bad, padding: '8px 12px', borderRadius: FIELD.radius, fontSize: 13, marginBottom: 12 }}>
          This home is marked do not knock. Leave it alone.
        </div>
      )}
      {home?.hasSolar && <div style={{ marginBottom: 10 }}><FChip variant="warn">Panels seen on roof</FChip></div>}
      {home && !pending && <HomePhone home={home} rep={rep} knocks={knocks} onLogged={onLogged} />}

      {!pending && (
        <div style={{ marginBottom: 12 }}>
          <Label optional>Note</Label>
          <input aria-label="Knock note" value={note} onChange={e => setNote(e.target.value)} style={inputStyle} placeholder="Dog in the yard, come back after 5" maxLength={140} />
        </div>
      )}

      {!pending && !parent && (
        <>
          <Label>What happened at the door</Label>
          {/* Result row: hairline cells, a swatch over the name. */}
          {firstPick.length === 0
            ? <div style={{ marginBottom: 20 }}><Muted>No results fit this home right now. A manager can change that in Edit door results.</Muted></div>
            : <div style={grid}>{firstPick.map(s => resultBtn(s, () => pickTop(s)))}</div>}
        </>
      )}

      {!pending && parent && (
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
            <Label>{parent.label}: pick one more</Label>
            <ToolBtn onClick={() => setParent(null)}>Back</ToolBtn>
          </div>
          <div style={grid}>
            {followUps(parent).map(s => resultBtn(s, () => tap(s)))}
            {offer(parent) && resultBtn(parent, () => tap(parent), <>Just {parent.label.toLowerCase()}</>)}
          </div>
        </>
      )}

      {pending?.action === 'capture' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 18 }}>
          <div style={{ fontWeight: 700 }}>{pending.label}</div>
          <div><Label>Name</Label><input value={name} onChange={e => setName(e.target.value)} style={inputStyle} placeholder="Homeowner name" maxLength={80} /></div>
          <div><Label>Phone</Label><input value={phone} onChange={e => setPhone(e.target.value)} style={inputStyle} inputMode="tel" placeholder="(480) 555-0100" maxLength={20} /></div>
          <Muted>Adds them to the call list.</Muted>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            <FButton variant="ghost" onClick={() => { setPending(null); setParent(null); }}>Back</FButton>
            <FButton disabled={!name.trim()} onClick={() => log(pending, { contactName: name.trim(), contactPhone: phone.trim() }, (s, h) => {
              if (!phone.trim()) return { ...s, homes: s.homes.map(x => x.id === h.id ? { ...x, ownerName: name.trim() } : x) };
              const lead: Lead = {
                id: newId('ld'), name: name.trim(), phone: phone.trim(), address: homeAddress(h), city: h.city, zone: 'east',
                campaignId: h.campaignId || s.campaigns[0]?.id || '', attempts: 0, monthlyBill: 0, utility: '',
              };
              return { ...s, leads: [...s.leads, lead], homes: s.homes.map(x => x.id === h.id ? { ...x, ownerName: name.trim() } : x) };
            })}>Save</FButton>
          </div>
        </div>
      )}

      {pending?.action === 'block' && (
        <div style={{ marginBottom: 18 }}>
          <div style={{ fontSize: 14, marginBottom: 12 }}>Mark this home so nobody on any team knocks it again?</div>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            <FButton variant="ghost" onClick={() => { setPending(null); setParent(null); }}>Back</FButton>
            <FButton variant="destructive" onClick={() => log(pending)}>Mark do not knock</FButton>
          </div>
        </div>
      )}

      {pending?.action === 'book' && (
        <div style={{ marginBottom: 18 }}>
          <div style={{ fontWeight: 700, marginBottom: 4 }}>Book a visit from the door</div>
          <Muted>Door set for {nameOf(rep)}. Goes on the Calendar.</Muted>
          <div style={{ height: 10 }} />
          <div><Label>Homeowner</Label><input aria-label="Homeowner" value={name || captured?.contactName || owner} onChange={e => setName(e.target.value)} style={inputStyle} maxLength={80} /></div>
          <div style={{ height: 10 }} />
          <div><Label optional>Phone</Label><input aria-label="Phone" value={phone || captured?.contactPhone || ''} onChange={e => setPhone(e.target.value)} style={inputStyle} inputMode="tel" maxLength={20} /></div>
          <div style={{ height: 10 }} />
          <BookVisitForm
            campaignId={home?.campaignId || campaignAt(state.campaigns, [city!.lng, city!.lat]) || state.campaigns[0]?.id || ''}
            onCancel={() => { setPending(null); setParent(null); }}
            onBook={({ start, notes, closerId, qualification, history }) => {
              const apptId = newId('apn');
              log(pending, { apptId }, (s, h) => ({
                ...s,
                appointments: [...s.appointments, {
                  id: apptId,
                  homeowner: (name || captured?.contactName || owner || 'Homeowner').trim(),
                  phone: (phone || captured?.contactPhone || '').trim(),
                  address: homeAddress(h),
                  city: h.city,
                  zone: 'east',
                  campaignId: h.campaignId || s.campaigns[0]?.id || '',
                  setterId: rep,
                  source: 'door',
                  closerId,
                  start,
                  createdAt: new Date().toISOString(),
                  state: closerId ? 'booked' : 'open',
                  utility: '',
                  monthlyBill: 0,
                  hasBattery: false,
                  notes,
                  bookingMethod: 'door',
                  qualification,
                  history,
                }],
              }));
            }}
          />
        </div>
      )}

      {home && (
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
            <Label>History at this home</Label>
            {myLastHere && !pending && <ToolBtn onClick={() => onUndo(myLastHere)}>Undo my last knock here</ToolBtn>}
          </div>
          {allKnocks.length === 0 && homeCalls.length === 0 ? <Empty>No one has knocked or called here yet.</Empty> : (
            <div style={{ border: `1px solid ${FIELD.line}`, borderRadius: FIELD.radius }}>
              {[
                ...allKnocks.map(k => ({ at: k.at, key: k.id, kind: 'knock' as const, k })),
                ...homeCalls.map(c => ({ at: c.at, key: c.id, kind: 'call' as const, c })),
              ].sort((x, y) => y.at.localeCompare(x.at)).map(row => {
                const st = row.kind === 'knock' ? statusById.get(row.k.statusId) : null;
                const who = row.kind === 'knock' ? row.k.repId : row.c.dialerId;
                const undone = row.kind === 'knock' && !!row.k.undoneAt;
                const kNote = row.kind === 'knock' ? row.k.note : undefined;
                return (
                  <div key={row.key} style={{ padding: '8px 10px', borderBottom: `1px solid ${FIELD.lineLight}`, fontSize: 13, opacity: undone ? 0.5 : 1 }}>
                  <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                    {row.kind === 'knock'
                      ? <span style={{ width: 10, height: 10, background: st?.color ?? FIELD.inkMuted, flexShrink: 0 }} />
                      : <span aria-hidden style={{ width: 10, height: 10, borderRadius: 2, border: `2px solid ${FIELD.inkSubtle}`, flexShrink: 0 }} />}
                    <span style={{ fontWeight: 600, textDecoration: undone ? 'line-through' : undefined }}>{row.kind === 'knock' ? (st?.label ?? 'Removed result') : `Call: ${CALL_OUTCOME[row.c.outcome].label}`}</span>
                    {undone && <Muted>undone</Muted>}
                    {row.kind === 'knock' && row.k.contactName && <Muted>{row.k.contactName}</Muted>}
                    <span style={{ marginLeft: 'auto', color: FIELD.inkMuted, whiteSpace: 'nowrap', fontFamily: FIELD.fontMono, fontSize: 12 }}>{firstName(who)}, {new Date(row.at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} {timeOf(row.at)}</span>
                  </div>
                  {kNote && <div style={{ marginTop: 4, paddingLeft: 20, color: FIELD.inkBody, fontSize: 12, overflowWrap: 'anywhere' }}>{kNote}</div>}
                  </div>
                );
              })}
            </div>
          )}
          {owner && <div style={{ marginTop: 14, fontSize: 12, color: FIELD.inkSubtle }}>Owner on record: {owner}.</div>}
        </>
      )}
    </Frame>
  );
}

// ---------------------------------------------------------------------------
// Phone on a pin: tap to call from your own phone (iPhone, or a Mac through
// the iPhone). The tap is logged as a call right away, so the pin's call count
// is right even if nobody picks a result; picking one updates that same row.

const PIN_RESULTS: CallOutcome[] = ['connected', 'no_answer', 'voicemail', 'not_interested', 'bad_number', 'do_not_contact'];

function HomePhone({ home, rep, knocks, onLogged }: { home: Home; rep: string; knocks: Knock[]; onLogged: (msg: string) => void }) {
  const { state, update } = useField();
  const phones = phonesForHome(state, home, knocks);
  const calls = callsForHome(state, home, knocks).sort((a, b) => b.at.localeCompare(a.at));
  const leads = leadsForHome(state, home, knocks);
  const lead = leads[0];
  const dnc = leads.some(l => !!l.dnc);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [val, setVal] = useState('');
  const phone = phones[0];

  function dialed(p: string) {
    const id = newId('call');
    // The lead with this number if there is one, else the household's first lead.
    const leadId = (leads.find(l => normPhone(l.phone) === normPhone(p)) ?? lead)?.id;
    setPendingId(id);
    update(s => startCall(s, { id, phone: p, rep, provider: 'manual', leadId, homeId: home.id }).state);
  }
  function result(o: CallOutcome) {
    const id = pendingId;
    if (!id) return;
    setPendingId(null);
    update(s => finishCall(s, id, rep, o));
    onLogged(`${CALL_OUTCOME[o].label} logged at ${homeAddress(home)}`);
  }
  function savePhone() {
    const p = val.trim();
    if (!p) return;
    update(s => ({ ...s, homes: s.homes.map(h => h.id === home.id ? { ...h, phone: p } : h) }));
    setEditing(false);
    setVal('');
  }

  const last = calls[0];
  const linkBtn = { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minHeight: 44, padding: '0 18px', borderRadius: FIELD.radius, fontSize: 15, fontWeight: 700, textDecoration: 'none' } as const;

  return (
    <div style={{ marginBottom: 16 }}>
      {leads.filter(l => l.history).map(l => (
        <div key={l.id} style={{ marginBottom: 12, padding: '8px 12px', borderLeft: `3px solid ${FIELD.accent}`, background: FIELD.surface, fontSize: 14, color: FIELD.ink }}>
          <Muted style={{ fontSize: 11, letterSpacing: '0.08em', textTransform: 'uppercase', display: 'block' }}>History{leads.length > 1 ? ` · ${l.name}` : ''}</Muted>
          {l.history}
        </div>
      ))}
      <Label>Phone</Label>
      {phone && !editing ? (
        <>
          {dnc ? (
            <div style={{ background: FIELD.chipBg.bad, color: FIELD.chipText.bad, padding: '8px 12px', borderRadius: FIELD.radius, fontSize: 13 }}>Do not call. Calling and texting are off for this household.</div>
          ) : (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <a href={telHref(phone)} onClick={() => dialed(phone)} style={{ ...linkBtn, background: FIELD.accent, color: FIELD.accentInk }}>Call {phone}</a>
              <a href={smsHref(phone, '')} style={{ ...linkBtn, border: `1px solid ${FIELD.lineHi}`, color: FIELD.ink, fontWeight: 600 }}>Text</a>
              <button type="button" onClick={() => { setVal(phone); setEditing(true); }} style={{ background: 'none', border: 'none', color: FIELD.inkSubtle, fontSize: 13, cursor: 'pointer', textDecoration: 'underline' }}>Change</button>
            </div>
          )}
          {phones.length > 1 && <Muted>Other numbers seen here: {phones.slice(1).join(', ')}</Muted>}
          <div style={{ marginTop: 8, fontSize: 13, color: FIELD.inkBody }}>
            {calls.length === 0 ? 'Not called yet.' : `Called ${calls.length} time${calls.length === 1 ? '' : 's'}. Last: ${new Date(last.at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}, ${CALL_OUTCOME[last.outcome].label.toLowerCase()}, by ${firstName(last.dialerId)}.`}
          </div>
          {pendingId && (
            <div style={{ marginTop: 10, padding: 10, border: `1px solid ${FIELD.lineHi}`, borderRadius: FIELD.radius }}>
              <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>How did the call go?</div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {PIN_RESULTS.map(o => <FButton key={o} small variant={o === 'do_not_contact' ? 'destructive' : 'ghost'} onClick={() => result(o)}>{CALL_OUTCOME[o].label}</FButton>)}
              </div>
              <Muted>The call is already counted. Pick a result or close this.</Muted>
            </div>
          )}
        </>
      ) : (
        <div style={{ display: 'flex', gap: 8 }}>
          <input aria-label="Phone number" value={val} onChange={e => setVal(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') savePhone(); }} style={inputStyle} inputMode="tel" placeholder="(480) 555-0100" maxLength={20} />
          <FButton disabled={!val.trim()} onClick={savePhone}>Save</FButton>
          {editing && <FButton variant="ghost" onClick={() => setEditing(false)}>Cancel</FButton>}
        </div>
      )}
    </div>
  );
}

// Door results editor. Order (drag a card, or Up and Down), name, pin colors
// per repeat knock, what it does, whether it nests under another result,
// where it is offered and how many times it can be used on one home.
const ORDINAL = ['1st', '2nd', '3rd', '4th', '5th', '6th'];

function StatusEditor({ onClose }: { onClose: () => void }) {
  const { state, update } = useField();
  const list = orderedStatuses(state.doorStatuses);
  const [open, setOpen] = useState<string | null>(null);
  const [slot, setSlot] = useState(0);
  const [dragId, setDragId] = useState<string | null>(null);
  const [grip, setGrip] = useState<string | null>(null); // only the handle starts a drag, so typing in the name still selects text

  function patch(id: string, p: Partial<DoorStatus>) {
    update(s => ({ ...s, doorStatuses: s.doorStatuses.map(d => d.id === id ? { ...d, ...p } : d) }));
  }
  // Saves the new order as both list order and `sort`, so any reader agrees.
  function reorder(ids: string[]) {
    update(s => {
      const byId = new Map(s.doorStatuses.map(d => [d.id, d]));
      const next = ids.map((id, i) => { const d = byId.get(id)!; return d.sort === i ? d : { ...d, sort: i }; });
      return { ...s, doorStatuses: next };
    });
  }
  function move(i: number, dir: -1 | 1) {
    const j = i + dir;
    if (j < 0 || j >= list.length) return;
    const ids = list.map(d => d.id);
    [ids[i], ids[j]] = [ids[j], ids[i]];
    reorder(ids);
  }
  function dropOn(targetId: string) {
    if (!dragId || dragId === targetId) return;
    const ids = list.map(d => d.id).filter(id => id !== dragId);
    ids.splice(ids.indexOf(targetId), 0, dragId);
    reorder(ids);
    setDragId(null);
  }
  function add() {
    const id = newId('ds');
    update(s => ({ ...s, doorStatuses: [...s.doorStatuses, { id, label: 'New result', color: '#2DD4BF', action: 'none', countsAsContact: true, visible: true, sort: s.doorStatuses.length }] }));
    setOpen(id);
    setSlot(0);
  }
  function setSlotColor(d: DoorStatus, i: number, c: string) {
    const slots = colorSlots(d);
    const next = [...slots];
    next[i] = c;
    // The first slot is the main color, so older screens keep showing it.
    patch(d.id, { colors: next.length > 1 ? next : undefined, color: next[0] });
  }
  function addSlot(d: DoorStatus) {
    const slots = colorSlots(d);
    if (slots.length >= ORDINAL.length) return;
    patch(d.id, { colors: [...slots, slots[slots.length - 1]] });
    setSlot(slots.length);
    setOpen(d.id);
  }
  function dropSlot(d: DoorStatus) {
    const slots = colorSlots(d).slice(0, -1);
    patch(d.id, { colors: slots.length > 1 ? slots : undefined, color: slots[0] });
    setSlot(i => Math.min(i, slots.length - 1));
  }

  const hasKids = (id: string) => list.some(x => x.parentId === id && x.id !== id);

  return (
    <Drawer title="Door results" sub="Order here is the order reps see. Drag a card or use Up and Down." onClose={onClose} footer={<FButton onClick={add}>Add a result</FButton>}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {list.map((d, i) => {
          const slots = colorSlots(d);
          const isOpen = open === d.id;
          const parent = d.parentId ? list.find(x => x.id === d.parentId) : undefined;
          const s = Math.min(slot, slots.length - 1);
          return (
            <div
              key={d.id}
              draggable={grip === d.id}
              onDragStart={e => { setDragId(d.id); e.dataTransfer.effectAllowed = 'move'; }}
              onDragOver={e => { if (dragId) e.preventDefault(); }}
              onDrop={e => { e.preventDefault(); dropOn(d.id); }}
              onDragEnd={() => { setDragId(null); setGrip(null); }}
              style={{
                border: `1px solid ${dragId && dragId !== d.id ? FIELD.accent : FIELD.lineHi}`, borderLeft: `5px solid ${d.color}`, borderRadius: FIELD.radius, padding: 10,
                marginLeft: parent ? 18 : 0, opacity: dragId === d.id ? 0.4 : d.visible ? 1 : 0.6,
              }}
            >
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <span aria-hidden title="Drag to reorder" onMouseDown={() => setGrip(d.id)} onMouseUp={() => setGrip(null)} style={{ cursor: 'grab', color: FIELD.inkMuted, fontSize: 14, userSelect: 'none', lineHeight: 1 }}>::</span>
                <input aria-label="Name" value={d.label} onChange={e => patch(d.id, { label: e.target.value })} style={{ ...inputStyle, fontSize: 14, padding: '6px 8px' }} maxLength={40} />
                <FButton small variant="ghost" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up">Up</FButton>
                <FButton small variant="ghost" onClick={() => move(i, 1)} disabled={i === list.length - 1} aria-label="Move down">Down</FButton>
              </div>
              {parent && <div style={{ fontSize: 12, color: FIELD.inkMuted, marginTop: 6 }}>Second pick after {parent.label}</div>}

              <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', margin: '10px 0 6px' }}>
                <span style={{ fontSize: 12, color: FIELD.inkMuted }}>Pin color</span>
                {slots.map((c, j) => (
                  <button key={j} type="button" onClick={() => { setOpen(d.id); setSlot(j); }} aria-label={`${ORDINAL[j]} knock color`}
                    aria-pressed={isOpen && s === j}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '2px 6px 2px 2px', background: 'none', border: `1px solid ${isOpen && s === j ? FIELD.ink : FIELD.lineHi}`, color: FIELD.inkBody, fontSize: 11, cursor: 'pointer', fontFamily: FIELD.fontSans }}>
                    <span style={{ width: 16, height: 16, background: c }} />
                    {slots.length > 1 ? ORDINAL[j] : 'Every knock'}
                  </button>
                ))}
                {slots.length < ORDINAL.length && <ToolBtn onClick={() => addSlot(d)}>Change on repeat knocks</ToolBtn>}
                {slots.length > 1 && <ToolBtn onClick={() => dropSlot(d)}>Remove last</ToolBtn>}
              </div>
              {(isOpen || slots.length === 1) && (
                <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', margin: '0 0 8px' }}>
                  {DOOR_COLORS.map(c => {
                    const cur = slots[isOpen ? s : 0];
                    return (
                      <button key={c} type="button" aria-label={`Color ${c}`} onClick={() => setSlotColor(d, isOpen ? s : 0, c)}
                        style={{ width: 22, height: 22, borderRadius: 999, background: c, border: cur === c ? `2px solid ${FIELD.ink}` : '2px solid transparent', outline: cur === c ? `2px solid ${FIELD.paper}` : 'none', outlineOffset: -4, cursor: 'pointer' }} />
                    );
                  })}
                </div>
              )}
              {slots.length > 1 && <div style={{ fontSize: 11, color: FIELD.inkMuted, marginBottom: 8 }}>The pin takes the color for how many times the home has been knocked. Past the last one it stays on the last.</div>}

              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', fontSize: 13 }}>
                <Select ariaLabel="What it does" value={d.action} onChange={v => patch(d.id, { action: v })} options={(Object.keys(ACTION_LABEL) as DoorAction[]).map(a => ({ id: a, label: ACTION_LABEL[a] }))} style={{ fontSize: 13, padding: '4px 8px' }} />
                <Select
                  ariaLabel="Shows as"
                  value={d.parentId ?? ''}
                  onChange={v => patch(d.id, { parentId: v || null })}
                  options={[
                    { id: '', label: 'First pick' },
                    ...(hasKids(d.id) ? [] : list.filter(x => x.id !== d.id && !x.parentId).map(x => ({ id: x.id, label: `After ${x.label}` }))),
                  ]}
                  style={{ fontSize: 13, padding: '4px 8px', maxWidth: 190 }}
                />
                <label style={{ display: 'inline-flex', gap: 5, alignItems: 'center' }}>
                  <input type="checkbox" checked={d.countsAsContact} onChange={e => patch(d.id, { countsAsContact: e.target.checked })} /> Counts as talked
                </label>
                <label style={{ display: 'inline-flex', gap: 5, alignItems: 'center' }}>
                  <input type="checkbox" checked={d.visible} onChange={e => patch(d.id, { visible: e.target.checked })} /> Show to reps
                </label>
              </div>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', fontSize: 13, marginTop: 8 }}>
                <label style={{ display: 'inline-flex', gap: 5, alignItems: 'center' }}>
                  <input type="checkbox" checked={d.offeredOnFresh !== false} onChange={e => patch(d.id, { offeredOnFresh: e.target.checked })} /> On homes not knocked yet
                </label>
                <label style={{ display: 'inline-flex', gap: 5, alignItems: 'center' }}>
                  <input type="checkbox" checked={d.offeredOnLead !== false} onChange={e => patch(d.id, { offeredOnLead: e.target.checked })} /> On homes that are leads
                </label>
                <label style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                  Up to
                  <input
                    aria-label="Most uses per home"
                    type="number" min={0} max={20} inputMode="numeric"
                    value={d.maxMarks ?? 0}
                    onChange={e => { const n = Math.max(0, Math.min(20, Math.floor(Number(e.target.value) || 0))); patch(d.id, { maxMarks: n }); }}
                    style={{ ...inputStyle, width: 56, fontSize: 13, padding: '4px 6px' }}
                  />
                  times a home
                  <Hint>0 means no limit. Once a home has this result that many times, reps stop seeing it there.</Hint>
                </label>
              </div>
            </div>
          );
        })}
      </div>
    </Drawer>
  );
}
